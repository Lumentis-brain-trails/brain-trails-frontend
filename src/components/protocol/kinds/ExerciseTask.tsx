"use client";

/**
 * An exercise block (plan V5 B2, backend V5-0003): a published exercise package, pinned
 * to `slug@version`, mounted in a sandboxed iframe on its own origin.
 *
 * The iframe gets `sandbox="allow-scripts"` and nothing else: no same-origin, so it
 * cannot read the app's cookie or storage, no forms, no popups, no top navigation. It
 * talks to the host only by `postMessage`, through `ExerciseSession`, which stamps its
 * events on the runner's clock. The level the round ends on is kept for the person
 * (`PUT /me/exercise-levels/{slug}`) unless the block fixes one; so, for a threshold
 * game, are its rounds (`round_result` markers, `POST /me/exercise-rounds/{slug}`), which
 * it is handed back at `init` (`history`) to draw its stamps, records and charts.
 *
 * A prototype (`src/prototypes`: a stand-in for a game still to be made) is mounted the
 * same way from a page of this site's own, and counts nowhere: its version is not asked
 * of the catalogue, and neither its rounds nor its level are read or kept.
 *
 * Without `allow-same-origin` the browser gives the frame's document an opaque origin,
 * whatever URL it was loaded from: its messages arrive with `origin === "null"`, and a
 * message for it is delivered only when addressed to `"*"`. So a message is the
 * exercise's when its `source` is the frame's own window and its origin is the
 * sandbox's; and what the host sends (the round's settings, pause, resume) holds
 * nothing another page could not be told.
 *
 * Where the person plays on their own (`pausable`, the training app) the block gives
 * them a way to stop: a pause control in the corner the exercise keeps empty for Frank
 * (the manifest's `frank_area`), a pause of its own when the page is hidden, and from
 * the pause a way out. While held, the exercise is told to pause (it hides the task and
 * marks the trial under way invalid) and the host's own deadlines stand still.
 *
 * Going back in the browser holds the game too, where the person plays on their own: it
 * is never lost to a hand that brushed the edge (`lib/heldBack.ts`).
 *
 * A measurement round (`singleRound`) is one round: the block ends with its first result.
 *
 * What the host waits for, and for how long. Before the round, the teaching: a length
 * of time (`TEACH_S`). During a round, the exercise's silence, not the round's length:
 * the round has its seconds and `GRACE_S` from `round_start`, and every message from
 * the exercise leaves it at least `QUIET_S` more, so a person who goes slowly is never
 * cut in the middle of a question and a frame that stopped answering is still left
 * behind. A wait that runs out ends the block with `timed_out` and no result.
 */

import { useLocale, useTranslations } from "next-intl";
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui";
import { GAME_TEXT_SCALE } from "@/components/glass/tokens";
import { api } from "@/lib/api";
import { type ExerciseDetail, ExerciseSession } from "@/lib/exercises/host";
import { keepLevel, keepRound } from "@/lib/exercises/keep";
import { type HostToExercise, envelope } from "@/lib/exercises/protocol";
import {
  type HistoryEntry,
  fetchRounds,
  historyOf,
  roundFromMarker,
} from "@/lib/exercises/rounds";
import { PASS_STARS } from "@/lib/exercises/trail";
import { useHeldBack } from "@/lib/heldBack";
import { useTextSize } from "@/lib/look";
import {
  type ExerciseConfig,
  exerciseConfigSchema,
  exerciseRef,
} from "@/lib/protocol/blocks";
import type { TaskContext, TaskKind } from "@/lib/protocol/types";
import { isPrototype, prototypeGame } from "@/prototypes";
import { Stage, useFinish, useLatest } from "./shared";

/**
 * Local development only: mount the exercise in an `<object>` instead of the sandboxed
 * `<iframe>`, for a browser that blocks every embedded frame but loads objects (the
 * browser inside Claude). An object cannot be sandboxed: the exercise keeps its own
 * origin and loses the sandbox's other limits, so this is refused anywhere but a local
 * build (`NEXT_PUBLIC_APP_ENV` absent or `local`). Set `NEXT_PUBLIC_EXERCISE_MOUNT=object`
 * in `.env.local` to use it.
 */
export function mountsAsObject(
  mount: string | undefined = process.env.NEXT_PUBLIC_EXERCISE_MOUNT,
  appEnv: string | undefined = process.env.NEXT_PUBLIC_APP_ENV
): boolean {
  return mount === "object" && (appEnv === undefined || appEnv === "local");
}

/** The origin every message of a frame sandboxed without `allow-same-origin` carries. */
const SANDBOX_ORIGIN = "null";

/** How long after its result an exercise may take to say its round is over. */
const RESULT_MS = 1500;

/**
 * Past the round's length by this much with no word from the exercise, the host stops
 * waiting: the least a round is given, counted from its `round_start`.
 */
const GRACE_S = 30;
/**
 * How long an exercise may say nothing during a round before the host gives up. The
 * round's deadline counts the game's silence, not the round's length: a game still
 * being played is never closed in the middle of a question, however slowly the person
 * goes (24 questions in a 180 s slot took one of them longer than that). Every message
 * from the exercise leaves it at least this long; it never brings the deadline nearer.
 * The phone app's host has the same rule and the same number.
 */
export const QUIET_S = 120;
/**
 * Before the round starts the person is taught (instruction, demonstration, practice)
 * at their own pace; the host waits this long for `round_start` before it gives up.
 */
const TEACH_S = 600;

type Phase = "loading" | "running" | "unavailable" | "incompatible" | "failed";

/**
 * Where the host's pause control stands: in the corner of the frame that Frank's area
 * touches, which the exercise keeps clear of its own scene and words. Without an area
 * (an exercise that reserves none) it is the top right corner.
 */
export function controlCorner(
  area: ExerciseDetail["manifest"]["frank_area"]
): CSSProperties {
  const a = area ?? { x: 1, y: 0, w: 0, h: 0 };
  const edge = (fraction: number) =>
    `max(12px, ${Math.round(Math.min(1, Math.max(0, fraction)) * 1000) / 10}%)`;
  const onRight = a.x + a.w / 2 >= 0.5;
  const below = a.y + a.h / 2 >= 0.5;
  return {
    ...(onRight ? { right: edge(1 - (a.x + a.w)) } : { left: edge(a.x) }),
    ...(below ? { bottom: edge(1 - (a.y + a.h)) } : { top: edge(a.y) }),
  };
}

function ExerciseRenderer(ctx: TaskContext<ExerciseConfig>) {
  const t = useTranslations("kinds.exercise");
  const locale = useLocale();
  const { exercise, round_s, level: fixedLevel } = ctx.config;
  const warm = ctx.warm === true;
  const { slug, version } = exerciseRef(exercise);
  const finish = useFinish(ctx, "exercise");
  const emit = useLatest(ctx.emit);
  // the sandboxed iframe, or, in a local build that asks for it, an object (see above)
  const frame = useRef<HTMLIFrameElement & HTMLObjectElement>(null);
  const asObject = mountsAsObject();
  const [detail, setDetail] = useState<ExerciseDetail | null>(null);
  const [history, setHistory] = useState<HistoryEntry[] | undefined>();
  const [phase, setPhase] = useState<Phase>("loading");
  // the person's pause (only where `pausable`): what the frame is told
  const [held, setHeld] = useState(false);
  const hold = useRef<((on: boolean) => void) | null>(null);
  const heldNow = useLatest(held);
  // The game's own pages (its start, between rounds) have their own buttons where a round
  // keeps a corner free: the pause stands in that corner only in play.
  const [playing, setPlaying] = useState(false);
  const leave = useRef<(() => void) | null>(null);
  const text = useTextSize();
  // The person left, or the host gave up: whatever the frame says afterwards is ignored.
  const over = useRef(false);
  // What the frame is told once, at `init`. Read from a ref, so a change while the game
  // runs (the system turning dark, reduced motion, a new seed) never restarts the
  // channel under a frame that will not say `ready` a second time.
  const settings = useLatest({
    round_s,
    fixedLevel,
    seed: ctx.seed,
    locale,
    reducedMotion: ctx.reducedMotion,
    appearance: ctx.appearance,
    // their own choice of text size, where they play on their own: a protocol's run is the
    // same for whoever is measured
    textScale: ctx.pausable ? GAME_TEXT_SCALE[text] : undefined,
    next: ctx.nextLabel,
    singleRound: ctx.singleRound === true,
    warm,
  });

  useEffect(() => {
    let cancelled = false;
    // a prototype is the site's own page: nothing of it is asked for or kept
    const own = prototypeGame(slug);
    // the person's own rounds go with their own level and with a program's training
    // game (`warm`): none where a carer's protocol fixes the level or where a round
    // measures, and a round runs without them when they cannot be read
    const rounds =
      !own && (fixedLevel === undefined || warm)
        ? fetchRounds(slug)
            .then((kept) => (Array.isArray(kept) ? historyOf(kept) : undefined))
            .catch(() => undefined)
        : Promise.resolve(undefined);
    Promise.all([
      own
        ? Promise.resolve(own)
        : api.get<ExerciseDetail>(`exercises/${slug}/${version}`),
      rounds,
    ])
      .then(([d, kept]) => {
        if (cancelled) return;
        setDetail(d);
        setHistory(kept);
        setPhase(d.base_url ? "running" : "unavailable");
      })
      .catch(() => !cancelled && setPhase("failed"));
    return () => {
      cancelled = true;
    };
  }, [slug, version, fixedLevel, warm]);

  useEffect(() => {
    if (phase !== "running" || !detail?.base_url) return;
    const init = settings.current;
    // an object keeps the package's own origin (local builds only, see `mountsAsObject`)
    const origin = new URL(detail.base_url).origin;
    const seconds = Math.min(
      detail.manifest.round.max_s,
      Math.max(detail.manifest.round.min_s, init.round_s)
    );
    const session = new ExerciseSession(detail, {
      seconds,
      level: init.fixedLevel ?? detail.level,
      seed: init.seed,
      locale: init.locale,
      reducedMotion: init.reducedMotion,
      appearance: init.appearance ?? "dark",
      textScale: init.textScale,
      history,
      next: init.next,
    });
    over.current = false;
    // what a prototype plays is no round, no level and no statistic
    const kept = !isPrototype(slug);
    // "*": the only address an opaque origin answers to (see the header)
    const send = (message: HostToExercise) =>
      frame.current?.contentWindow?.postMessage(envelope(message), "*");
    // The deadline the host is waiting on, which stands still while the person pauses.
    // Before the round it is a length of time (the teaching, at the person's pace);
    // during a round it is a silence: `heard` moves it on while the exercise speaks.
    let deadline = 0;
    let waiting = { why: "", untilMs: 0, leftMs: 0 };
    let ready = false; // `init` sent: the exercise can be told to pause
    let paused = false;
    const arm = (ms: number, why: string) => {
      window.clearTimeout(deadline);
      waiting = { why, untilMs: performance.now() + ms, leftMs: ms };
      if (paused) return;
      deadline = window.setTimeout(() => {
        over.current = true;
        finish({ exercise, timed_out: why, ...session.counts });
      }, ms);
    };
    const waitFor = (s: number, why: string) => arm(s * 1000, why);
    hold.current = (on) => {
      if (on === paused) return;
      if (on) {
        waiting.leftMs = Math.max(0, waiting.untilMs - performance.now());
        window.clearTimeout(deadline);
        paused = true;
      } else {
        paused = false;
        arm(waiting.leftMs, waiting.why);
      }
      if (ready) send({ type: on ? "pause" : "resume" });
    };
    // The exercise said something during a round: it is being played, so the host
    // waits at least `QUIET_S` from now. Never less than what was left; and while the
    // person pauses, what is left is only noted (`arm` starts no clock then).
    const heard = () => {
      if (waiting.why !== "round") return;
      const leftMs = paused
        ? waiting.leftMs
        : waiting.untilMs - performance.now();
      if (leftMs < QUIET_S * 1000) arm(QUIET_S * 1000, "round");
    };
    // The level a passed round opened. The game says it only in its `end`, which never
    // comes when the person leaves from the pause: it is kept then too.
    let earned: number | undefined;
    leave.current = () => {
      if (kept && earned !== undefined && earned > detail.level)
        keepLevel(slug, earned);
      over.current = true;
      finish({ exercise, left: true, ...session.counts });
    };
    // A measurement round ends here, at its first result: the exercise is told to stop
    // before it can offer another, and what comes next is the host's to say.
    let closing = 0;
    const closeRound = () => {
      if (over.current) return;
      over.current = true;
      send({ type: "abort" });
      finish({
        exercise,
        rounds: 1,
        level: init.fixedLevel,
        ...session.counts,
      });
    };
    const onMessage = (event: MessageEvent) => {
      if (
        over.current ||
        event.source !== frame.current?.contentWindow ||
        event.origin !== (asObject ? origin : SANDBOX_ORIGIN)
      )
        return;
      for (const effect of session.receive(event.data)) {
        if (effect.kind === "send") {
          send(effect.message);
          if (effect.message.type === "init") {
            ready = true;
            // paused before it was ready (the page was hidden while it loaded)
            if (paused) send({ type: "pause" });
          }
        } else if (effect.kind === "marker") {
          emit.current(effect.draft, effect.atHostMs);
          if (effect.draft.label === "practice_start") setPlaying(true);
          const round =
            kept &&
            (init.fixedLevel === undefined || init.warm) &&
            effect.draft.label === "round_result"
              ? roundFromMarker(effect.draft.meta ?? {})
              : null;
          if (
            round &&
            init.fixedLevel === undefined &&
            round.stars >= PASS_STARS
          )
            earned = Math.min(
              detail.manifest.difficulty.max,
              Math.max(earned ?? 0, round.level + 1)
            );
          // the game keeps showing it; the trail reads the rounds again when it closes
          if (round) keepRound(slug, round);
          if (init.singleRound && effect.draft.label === "round_result") {
            window.clearTimeout(closing);
            closing = window.setTimeout(closeRound, RESULT_MS);
          }
        } else if (effect.kind === "round_end") {
          setPlaying(false);
          if (closing) closeRound();
        } else if (effect.kind === "round_start") {
          setPlaying(true);
          waitFor(seconds + GRACE_S, "round");
        } else if (effect.kind === "incompatible") {
          setPhase("incompatible");
        } else if (effect.kind === "end") {
          over.current = true;
          // the next round starts from the stored level
          if (kept && init.fixedLevel === undefined)
            keepLevel(slug, effect.level);
          // the host's own keys last: the exercise cannot name itself or its level
          finish({ ...effect.summary, exercise, level: effect.level });
        }
      }
      // after the effects, so that `round_start` counts as the round's first word
      if (!over.current) heard();
    };
    window.addEventListener("message", onMessage);
    waitFor(TEACH_S + seconds + GRACE_S, "teaching");
    if (heldNow.current) hold.current(true);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(deadline);
      window.clearTimeout(closing);
      hold.current = null;
      leave.current = null;
    };
  }, [
    phase,
    detail,
    history,
    settings,
    emit,
    finish,
    exercise,
    slug,
    heldNow,
    asObject,
  ]);

  const running = phase === "running" && Boolean(detail?.base_url);
  const pausable = ctx.pausable === true;

  // going back in the browser holds the game; from the pause its two buttons lead on
  useHeldBack(running && pausable, () => setHeld(true));

  // Tell the frame. Where the person plays on their own, also give it the keyboard
  // whenever they are playing: the app's own button that opened or resumed the game
  // would otherwise keep the keys. Not in a protocol run: there the runner's own keys
  // (Escape to leave) must keep reaching the page until the person clicks into the game.
  useEffect(() => {
    if (!running) return;
    hold.current?.(held);
    if (pausable && !held) frame.current?.focus({ preventScroll: true });
  }, [held, running, pausable]);

  // A page nobody is looking at pauses itself; the person resumes it when they are back.
  useEffect(() => {
    if (!running || !pausable) return;
    const onVisibility = () => {
      if (!document.hidden) return;
      // at once, not at the next render: a phone may suspend the page before one
      hold.current?.(true);
      setHeld(true);
    };
    onVisibility(); // already hidden when the frame mounted
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [running, pausable]);

  if (running && detail?.base_url) {
    const light = (ctx.appearance ?? "dark") === "light";
    return (
      <div className="relative h-full w-full">
        {asObject ? (
          <object
            ref={frame}
            title={t("frame")}
            data={new URL(detail.entry, detail.base_url).toString()}
            type="text/html"
            inert={held}
            tabIndex={held ? -1 : undefined}
            className={`block h-full w-full border-0 ${light ? "bg-[#F4EEE3]" : "bg-black"}`}
          />
        ) : (
          <iframe
            ref={frame}
            title={t("frame")}
            src={new URL(detail.entry, detail.base_url).toString()}
            sandbox="allow-scripts"
            allow="autoplay"
            referrerPolicy="no-referrer"
            // while paused the frame is out of reach of the keyboard and of a reader
            inert={held}
            tabIndex={held ? -1 : undefined}
            className={`h-full w-full border-0 ${light ? "bg-[#F4EEE3]" : "bg-black"}`}
          />
        )}
        {pausable && !held && (
          <PauseControl
            label={t("pause")}
            light={light}
            style={controlCorner(playing ? detail.manifest.frank_area : null)}
            onPause={() => setHeld(true)}
          />
        )}
        {pausable && held && (
          <PausedPanel
            light={light}
            title={t("paused")}
            text={t("pausedText")}
            resume={t("resume")}
            leave={ctx.leaveLabel ?? t("leave")}
            onResume={() => setHeld(false)}
            onLeave={() => leave.current?.()}
          />
        )}
      </div>
    );
  }
  return (
    <Stage>
      <div className="flex flex-col items-center gap-6 text-center">
        <p className="text-lg">{t(phase === "running" ? "loading" : phase)}</p>
        {phase !== "loading" && phase !== "running" && (
          <Button onClick={() => finish({ exercise, unavailable: phase })}>
            {t("skip")}
          </Button>
        )}
      </div>
    </Stage>
  );
}

/**
 * The exercises' own colours (their kit's tokens), so the host's two controls read as
 * part of the game they stand on: ink line, paper or black ground, the amber primary.
 */
const INK = { light: "#241614", dark: "#F4EEE3" };
const LINE = { light: "#241614", dark: "#CFC6B8" };
const SURFACE = { light: "#FFFCF6", dark: "#17140F" };

/** The pause button: two bars, drawn, 48 px to the touch. */
function PauseControl({
  label,
  light,
  style,
  onPause,
}: {
  label: string;
  light: boolean;
  style: CSSProperties;
  onPause: () => void;
}) {
  const tone = light ? "light" : "dark";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onPause}
      style={{
        ...style,
        color: INK[tone],
        background: SURFACE[tone],
        borderColor: LINE[tone],
      }}
      className="absolute grid h-12 w-12 place-items-center rounded-full border-[2.5px] opacity-80 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#B4652A]"
    >
      <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true">
        <rect x="1" y="1" width="5.5" height="18" rx="2" fill="currentColor" />
        <rect
          x="11.5"
          y="1"
          width="5.5"
          height="18"
          rx="2"
          fill="currentColor"
        />
      </svg>
    </button>
  );
}

/**
 * The pause itself, over the whole frame and opaque (nothing of the task reads through
 * a pause): one large button to carry on, at the bottom of the group, and a way out.
 */
function PausedPanel({
  light,
  title,
  text,
  resume,
  leave,
  onResume,
  onLeave,
}: {
  light: boolean;
  title: string;
  text: string;
  resume: string;
  leave: string;
  onResume: () => void;
  onLeave: () => void;
}) {
  const tone = light ? "light" : "dark";
  const panel = useRef<HTMLDivElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const textId = useId();
  useEffect(() => {
    resumeButton.current?.focus({ preventScroll: true });
  }, []);
  // The panel says it is modal, so Tab stays between its two buttons: the page behind
  // (the app's rail, moved off screen while playing) must not be reachable from here.
  const keepFocus = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const buttons = [...(panel.current?.querySelectorAll("button") ?? [])];
    if (buttons.length === 0) return;
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    const next = e.shiftKey
      ? (at <= 0 ? buttons.length : at) - 1
      : (at + 1) % buttons.length;
    buttons[next].focus();
  };
  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      aria-describedby={textId}
      onKeyDown={keepFocus}
      style={{ background: light ? "#F4EEE3" : "#000000", color: INK[tone] }}
      className="absolute inset-0 flex flex-col items-center justify-center gap-8 px-6 text-center"
    >
      <div className="flex flex-col gap-3">
        <p className="text-[34px] font-bold leading-tight">{title}</p>
        <p id={textId} className="text-[22px] opacity-80">
          {text}
        </p>
      </div>
      <div className="flex w-full max-w-[420px] flex-col gap-4">
        <button
          ref={resumeButton}
          type="button"
          onClick={onResume}
          style={{ borderColor: LINE[tone] }}
          className="min-h-[68px] rounded-2xl border-[2.5px] bg-[#F2A93B] px-7 pb-[18px] pt-3 text-[24px] font-bold text-[#241614] shadow-[inset_0_-6px_0_#D98A2B] focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#B4652A]"
        >
          {resume}
        </button>
        <button
          type="button"
          onClick={onLeave}
          style={{
            color: INK[tone],
            background: SURFACE[tone],
            borderColor: LINE[tone],
          }}
          className="min-h-[60px] rounded-2xl border-[2.5px] px-7 py-3 text-[22px] font-bold focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#B4652A]"
        >
          {leave}
        </button>
      </div>
    </div>
  );
}

export const exerciseTaskKind: TaskKind<ExerciseConfig> = {
  name: "exercise",
  configSchema: exerciseConfigSchema,
  Renderer: ExerciseRenderer,
};
