"use client";

/**
 * Today's session, in one tap and without a headband (plan V5 M1, backend V5-0007).
 *
 * The screen says what today holds, from the program the home already read, and its one
 * button is the tap: it starts the session (`POST /me/program/today/start`, capture
 * `none`) and the first exercise is there. Nothing is started by opening the page: a
 * person who looks and goes back leaves no stopped session behind them. Then the
 * exercises of the plan the server resolved, in order and exactly as given, through the
 * exercise block's own renderer; a pause between two that only the person ends; and a
 * short well done that leads home. There is no recording, so nothing here asks for a
 * device, a profile or a warning about light, and nothing is uploaded: the markers go
 * to the session as they do in any run (`createRunLog`, the session's sink) and
 * `finish` carries each step's summary, with the level it ended on for the server to
 * keep.
 *
 * `ProtocolRunner` is not used: it is the black stage of a run with EEG, with a stop
 * prompt and an operator's commands, and it moves on by itself between steps. This is
 * the calm path (ux.md): one main button, at the bottom, full width and large; nothing
 * moves on before the person; no numbers, scores or levels in their view; the app's own
 * appearance, light or dark.
 *
 * Stopping is always fine. Leaving an exercise from its pause, or choosing to stop
 * between two, closes the session with what was done (`aborted`, so it does not count
 * as one of the week's sessions, and the levels of the exercises played to their end
 * are kept) and leads home without a well done. So does walking away from this screen.
 * Picking a stopped session up again is not built yet (V5-0007, "Left for later").
 */
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { exerciseTaskKind } from "@/components/protocol/kinds/ExerciseTask";
import { Button, Card, Skeleton, buttonClass } from "@/components/ui";
import { atLeast, useEntitlements } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  exerciseHref,
  localized,
  suggestionFor,
  useExerciseLevels,
  useExercises,
} from "@/lib/exercises/catalogue";
import { useFocusMode } from "@/lib/focus";
import {
  type StartRefusal,
  UnplayableSessionError,
  playedSomething,
  sessionPlan,
  sessionSummary,
  startRefusal,
  startTodaySession,
  stepNames,
} from "@/lib/programSession";
import {
  type ProgramSlot,
  type SessionOffer,
  sessionOffer,
  useMyProgram,
} from "@/lib/programs";
import { type Marker, toWireEvent } from "@/lib/protocol/marker";
import { hash32 } from "@/lib/protocol/rng";
import { type RunLog, createRunLog } from "@/lib/protocol/runLog";
import { type FinishProgress, finishSession } from "@/lib/protocol/session";
import { type MarkerSink, createSessionSink } from "@/lib/protocol/sink";
import type { ProtocolDefinition, TaskResult } from "@/lib/protocol/types";
import { useTheme } from "@/lib/theme";
import { BIG_BUTTON } from "./calm";
import { WhatProAdds } from "./WhatProAdds";

const Renderer = exerciseTaskKind.Renderer;

/** The quieter second choice of a screen: a text button, as large to the touch. */
const QUIET_BUTTON = buttonClass("ghost", "lg", "h-14 w-full text-[18px]");

type Phase =
  // before the session: what today holds, or why there is none (read from the program)
  | { at: "ready" }
  // the tap: the session is being started
  | { at: "starting" }
  // the start said no
  | { at: "refused"; error: unknown }
  | { at: "playing"; index: number }
  | { at: "between"; next: number }
  | { at: "saving" }
  | { at: "unsaved" }
  | { at: "done" }
  | { at: "unplayed" };

/** A started session, as the run holds it. */
interface Run {
  id: string;
  seed: number;
  plan: ProtocolDefinition;
  slots: ProgramSlot[];
  extra: boolean;
  sink: MarkerSink;
}

/** What a session that ended or was stopped hands to `finish`, kept for a retry. */
interface Ending {
  summary: Record<string, unknown>;
  aborted: boolean;
  /** The person stopped: home afterwards, without a well done. */
  left: boolean;
  progress: FinishProgress;
}

/** The run begins: its log, with the first step on screen. */
function beginRun(run: Run, reducedMotion: boolean): RunLog {
  const log = createRunLog(run.plan, run.sink, { reducedMotion });
  log.begin();
  log.startStep(0);
  return log;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export function TodaySession({
  backHref,
  base,
}: {
  /** Home of the shell the person is in: where Back, Done and stopping lead. */
  backHref: string;
  /** Where an exercise is played on its own, for the offer when no session can start. */
  base: "/exercises" | "/my/exercises";
}) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  // Training without a headband plays on the app's own ground: paper in light, black in
  // dark. The exercise draws its scene to match (DESIGN.md, "The stage").
  const appearance = useTheme();
  const [reducedMotion] = useState(prefersReducedMotion);
  const [phase, setPhase] = useState<Phase>({ at: "ready" });
  const [run, setRun] = useState<Run | null>(null);
  // the home read it a moment ago: the first screen is there at once
  const program = useMyProgram();

  const log = useRef<RunLog | null>(null);
  const results = useRef<TaskResult[]>([]);
  const ending = useRef<Ending | null>(null);
  // The session while it is open and nobody is closing it: what walking away abandons.
  const openRun = useRef<Run | null>(null);
  const where = useRef<{ stepIndex: number; between: boolean } | null>(null);
  const mounted = useRef(false);

  // from "Let's go" to Done the session has the whole screen: nothing slides in or out
  // around the pause between two exercises
  useFocusMode(
    phase.at !== "ready" && phase.at !== "starting" && phase.at !== "refused"
  );

  // A hidden page and its return are on the timeline, as in any run (the exercise
  // pauses itself meanwhile); a page closed mid-run sends what it still holds.
  useEffect(() => {
    const onVisibility = () => log.current?.visibility(document.hidden);
    const onHide = () => openRun.current?.sink.flushBeacon();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
    };
  }, []);

  // Walking away (Back, another page) is stopping: the session is closed with what was
  // done rather than left running until the server gives up on it.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const left = openRun.current;
      if (!left) return;
      openRun.current = null;
      const at = where.current;
      if (at && !at.between)
        log.current?.endStep(at.stepIndex, { ended_by: "user" });
      if (at) log.current?.abort(at);
      void finishSession(left.id, {
        summary: sessionSummary(results.current),
        aborted: true,
        events: left.sink.unacknowledged().map(toWireEvent),
      }).catch(() => undefined);
    };
  }, []);

  const names = useMemo(
    () => (run ? stepNames(run.plan, run.slots, locale) : []),
    [locale, run]
  );

  const save = async () => {
    const end = ending.current;
    if (!run || !end) return;
    // from here the close is this function's, not the unmount's
    openRun.current = null;
    setPhase({ at: "saving" });
    try {
      // what the batches already delivered is not sent again: only what is still owed,
      // and nothing once finish was sent (a retry after a lost answer, see finishSession)
      let owed: readonly Marker[] = [];
      if (!end.progress.finishSent) {
        await run.sink.flush().catch(() => undefined);
        owed = run.sink.unacknowledged();
      }
      await finishSession(
        run.id,
        {
          summary: end.summary,
          aborted: end.aborted,
          events: owed.map(toWireEvent),
        },
        end.progress
      );
    } catch {
      // said, with what was done still held here for another try (ux.md, rule 7)
      setPhase({ at: "unsaved" });
      return;
    }
    // the week's circles, the levels and the list of sessions have all moved
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    if (end.left) router.replace(backHref);
    else setPhase({ at: end.aborted ? "unplayed" : "done" });
  };

  const close = (left: boolean) => {
    ending.current = {
      summary: sessionSummary(results.current),
      // a session in which no exercise could be played to its end is not one done
      aborted: left || !playedSomething(results.current),
      left,
      progress: {},
    };
    void save();
  };

  const start = async () => {
    if (phase.at === "starting") return;
    setPhase({ at: "starting" });
    const closeUnplayed = (id: string) =>
      void finishSession(id, { summary: {}, aborted: true }).catch(
        () => undefined
      );
    let started;
    try {
      started = await startTodaySession();
    } catch (error) {
      if (mounted.current) setPhase({ at: "refused", error });
      return;
    }
    const plan = sessionPlan(started);
    if (!plan || !mounted.current) {
      // nothing here can run it, or the person left while it was starting: closed
      // rather than left open
      closeUnplayed(started.id);
      if (mounted.current)
        setPhase({ at: "refused", error: new UnplayableSessionError() });
      return;
    }
    const next: Run = {
      id: started.id,
      seed: started.seed,
      plan,
      slots: started.today.slots,
      extra: started.extra,
      sink: createSessionSink(started.id),
    };
    openRun.current = next;
    // the person said go: the run begins with the first exercise on screen
    log.current = beginRun(next, reducedMotion);
    where.current = { stepIndex: 0, between: false };
    setRun(next);
    setPhase({ at: "playing", index: 0 });
  };

  const carryOn = (index: number) => {
    log.current?.startStep(index);
    where.current = { stepIndex: index, between: false };
    setPhase({ at: "playing", index });
  };

  const completeStep = (index: number, result: TaskResult) => {
    if (!run || !log.current || log.current.closed) return;
    results.current = [...results.current, result];
    // a round that ended goes on; one the person left from its pause stops the session
    const left = result.summary.left === true;
    log.current.endStep(index, left ? { ended_by: "user" } : {});
    if (left) {
      log.current.abort({ stepIndex: index });
      close(true);
    } else if (index + 1 >= run.plan.steps.length) {
      log.current.end();
      close(false);
    } else {
      void run.sink.flush().catch(() => undefined);
      where.current = { stepIndex: index + 1, between: true };
      setPhase({ at: "between", next: index + 1 });
    }
  };

  const stopForToday = (next: number) => {
    log.current?.abort({ stepIndex: next, between: true });
    close(true);
  };

  if (phase.at === "refused")
    return (
      <Refused
        refusal={startRefusal(phase.error)}
        error={phase.error}
        backHref={backHref}
        base={base}
        onRetry={() => void start()}
      />
    );

  if (phase.at === "ready" || phase.at === "starting") {
    // a program read before stays the one shown, even if asking again just failed
    if (!program.data && program.isError)
      return (
        <Refused
          refusal={startRefusal(program.error)}
          error={program.error}
          backHref={backHref}
          base={base}
          onRetry={() => void program.refetch()}
        />
      );
    if (!program.data)
      return (
        <Shell>
          <p role="status" className="sr-only">
            {t("starting")}
          </p>
          <Skeleton className="h-64" />
          <Skeleton className="h-14 rounded-full" />
        </Shell>
      );
    const offer = sessionOffer(program.data);
    if (offer.kind === "none" || offer.kind === "not_ready")
      return (
        <Refused
          refusal={offer.kind === "none" ? "no_session" : "not_ready"}
          backHref={backHref}
          base={base}
          onRetry={() => void program.refetch()}
        />
      );
    return (
      <Intro
        offer={offer}
        backHref={backHref}
        starting={phase.at === "starting"}
        onGo={() => void start()}
      />
    );
  }

  // every screen below belongs to a started session
  if (!run) return null;

  if (phase.at === "playing") {
    const { index } = phase;
    const step = run.plan.steps[index];
    return (
      <div
        className={`fixed inset-0 z-50 ${ground(appearance)}`}
        role="region"
        aria-label={names[index]}
      >
        <Renderer
          key={step.id}
          // as the server wrote it: the level it names is where the round starts, and
          // what tells the block to keep none itself
          config={step.config as never}
          stepId={step.id}
          phase={step.phase ?? step.id}
          seed={hash32(run.seed, step.id)}
          emit={(draft, atHostMs) => log.current?.emit(index, draft, atHostMs)}
          onComplete={(result) => completeStep(index, result)}
          reducedMotion={reducedMotion}
          appearance={appearance}
          pausable
        />
      </div>
    );
  }

  if (phase.at === "between") {
    const { next } = phase;
    return (
      <Stage key={`between-${next}`} appearance={appearance}>
        <Card className="p-8">
          <Title>{t("pauseTitle")}</Title>
          <Text>{t("pauseText", { title: names[next] })}</Text>
        </Card>
        <Button className={BIG_BUTTON} onClick={() => carryOn(next)}>
          {t("next")}
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="h-14 w-full text-[18px]"
          onClick={() => stopForToday(next)}
        >
          {t("stop")}
        </Button>
      </Stage>
    );
  }

  if (phase.at === "saving")
    return (
      <Stage key="saving" appearance={appearance}>
        <p role="status" className="text-center text-[20px]">
          {t("saving")}
        </p>
      </Stage>
    );

  if (phase.at === "unsaved")
    return (
      <Stage key="unsaved" appearance={appearance}>
        <Card className="p-8">
          <Title>{t("unsavedTitle")}</Title>
          <Text>{t("unsavedText")}</Text>
        </Card>
        <Button className={BIG_BUTTON} onClick={() => void save()}>
          {t("retry")}
        </Button>
        <Link href={backHref} replace className={QUIET_BUTTON}>
          {t("home")}
        </Link>
      </Stage>
    );

  if (phase.at === "unplayed")
    return (
      <Stage key="unplayed" appearance={appearance}>
        <Card className="p-8">
          <Title>{t("unplayedTitle")}</Title>
          <Text>{t("unplayedText")}</Text>
        </Card>
        <Link href={backHref} replace className={BIG_BUTTON}>
          {t("home")}
        </Link>
      </Stage>
    );

  return (
    <Stage key="done" appearance={appearance}>
      <Card className="px-8 py-14 text-center">
        <Title>{t("doneTitle")}</Title>
        <Text>{run.extra ? t("doneExtraText") : t("doneText")}</Text>
      </Card>
      <Link href={backHref} replace className={BIG_BUTTON}>
        {t("done")}
      </Link>
    </Stage>
  );
}

/**
 * The session's first screen: what today holds, by name, and about how long; one more
 * than the week asked for is said to be so. Its button starts the session and stays
 * where it is, quiet, while the server answers.
 */
function Intro({
  offer,
  backHref,
  starting,
  onGo,
}: {
  offer: Extract<SessionOffer, { kind: "session" | "extra" }>;
  backHref: string;
  starting: boolean;
  onGo: () => void;
}) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  return (
    <Shell key="intro">
      <Link
        href={backHref}
        replace
        className="-my-3 inline-flex h-14 items-center self-start pr-4 text-[18px] text-ink-2 hover:text-ink"
      >
        {t("back")}
      </Link>
      <Card className="p-8">
        {offer.kind === "extra" ? (
          <>
            <Title>{t("extraTitle")}</Title>
            <Text>{t("extraText")}</Text>
          </>
        ) : (
          <>
            <Title>{t("title")}</Title>
            <ol className="mt-6 flex flex-col gap-3">
              {offer.slots.map((slot, i) => (
                <li
                  key={`${slot.exercise}-${i}`}
                  className="rounded-2xl bg-surface-2 px-5 py-4 text-[20px] font-semibold"
                >
                  {localized(slot.title, locale) || slot.exercise}
                </li>
              ))}
            </ol>
            <p className="mt-6 text-[20px] text-ink-2">
              {t("about", { minutes: offer.minutes })}
            </p>
          </>
        )}
      </Card>
      <Button className={BIG_BUTTON} onClick={onGo} disabled={starting}>
        {t("go")}
      </Button>
      {starting && (
        <p role="status" className="sr-only">
          {t("starting")}
        </p>
      )}
    </Shell>
  );
}

/**
 * No session to play: why, said kindly, and what the person can do instead. Free play of
 * an exercise where that helps, the way back always.
 */
function Refused({
  refusal,
  error,
  backHref,
  base,
  onRetry,
}: {
  refusal: StartRefusal;
  /** What was thrown, when something was: said on the screen of a failure. */
  error?: unknown;
  backHref: string;
  base: "/exercises" | "/my/exercises";
  /** Ask again: the program when reading it failed, the start when the start did. */
  onRetry: () => void;
}) {
  const t = useTranslations("training.session");
  // asked only for a Free person, to say what Pro adds and offer the trial
  const entitlements = useEntitlements(refusal === "tier");

  if (refusal === "failed")
    return (
      <Shell key="failed">
        <Card className="p-8">
          <Title>{t("failedTitle")}</Title>
          <Reason error={error} />
        </Card>
        <Button className={BIG_BUTTON} onClick={onRetry}>
          {t("retry")}
        </Button>
        <Link href={backHref} replace className={QUIET_BUTTON}>
          {t("home")}
        </Link>
      </Shell>
    );

  if (refusal === "waiting")
    return (
      <Shell key="waiting">
        <Card className="p-8">
          <Title>{t("waitingTitle")}</Title>
          <Text>{t("waitingText")}</Text>
        </Card>
        <Link href={backHref} replace className={BIG_BUTTON}>
          {t("home")}
        </Link>
      </Shell>
    );

  if (refusal === "tier") {
    // the trial was just taken on this very screen: the session is theirs to start
    if (entitlements.data && atLeast(entitlements.data.tier, "pro"))
      return (
        <Shell key="tier-open">
          <Card className="p-8">
            <Title>{t("title")}</Title>
            <Text>{t("proNow")}</Text>
          </Card>
          <Button className={BIG_BUTTON} onClick={onRetry}>
            {t("start")}
          </Button>
        </Shell>
      );
    return (
      <Shell key="tier">
        <Card className="p-8">
          <Title>{t("tierTitle")}</Title>
          <Text>{t("tierText")}</Text>
        </Card>
        {entitlements.data && <WhatProAdds entitlements={entitlements.data} />}
        <FreePlay base={base} backHref={backHref} />
      </Shell>
    );
  }

  return (
    <Shell key={refusal}>
      <Card className="p-8">
        <Title>
          {t(refusal === "no_session" ? "noSessionTitle" : "notReadyTitle")}
        </Title>
        <Text>
          {t(refusal === "no_session" ? "noSessionText" : "notReadyText")}
        </Text>
      </Card>
      <FreePlay base={base} backHref={backHref} />
    </Shell>
  );
}

/**
 * The offer to play one exercise freely (the one a Free home would suggest today) as
 * the screen's main button, with the way home beside it; the way home alone when no
 * exercise can be played here.
 */
function FreePlay({
  base,
  backHref,
}: {
  base: "/exercises" | "/my/exercises";
  backHref: string;
}) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  const exercises = useExercises();
  const levels = useExerciseLevels();
  if (exercises.isPending || levels.isPending)
    return <Skeleton className="h-14 rounded-full" />;
  const pick = suggestionFor(
    exercises.data ?? [],
    levels.data ?? [],
    new Date()
  );
  if (!pick)
    return (
      <Link href={backHref} replace className={BIG_BUTTON}>
        {t("home")}
      </Link>
    );
  return (
    <>
      <Link
        href={exerciseHref(base, pick.slug, { version: pick.version })}
        className={BIG_BUTTON}
      >
        {t("play", { title: localized(pick.title, locale) || pick.slug })}
      </Link>
      <Link href={backHref} replace className={QUIET_BUTTON}>
        {t("home")}
      </Link>
    </>
  );
}

/** A screen before the session begins, or instead of it: a page of the app. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-10">
      {children}
    </main>
  );
}

/** The ground the exercises are played on: their kit's paper in light, black in dark. */
function ground(appearance: "light" | "dark"): string {
  return appearance === "light" ? "bg-[#F4EEE3]" : "bg-black";
}

/**
 * A screen of the session itself, between two exercises or at its end. It stands on the
 * exercises' own ground with its words in the middle, as their pause does, so the page
 * does not change under the person each time an exercise ends.
 */
function Stage({
  appearance,
  children,
}: {
  appearance: "light" | "dark";
  children: React.ReactNode;
}) {
  return (
    <main
      className={`fixed inset-0 z-50 overflow-y-auto ${ground(appearance)}`}
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center gap-6 px-6 py-10">
        {children}
      </div>
    </main>
  );
}

/**
 * A screen's one message. It takes the focus when its screen appears, so a screen reader
 * says the new screen, and a key still held from the game presses no button: the person
 * moves on, never the keyboard's repeat.
 */
function Title({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className="type-title text-[28px]"
      // not a control: it holds the focus without the ring the page draws around one
      // (the global `:focus-visible` rule is unlayered, so no utility class undoes it)
      style={{ outline: "none" }}
    >
      {children}
    </h1>
  );
}

function Text({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[20px] text-ink-2">{children}</p>;
}

/** What went wrong, in a sentence and in the page's own ink: said, never alarming. */
function Reason({ error }: { error: unknown }) {
  const errorMessage = useErrorMessage();
  return (
    <p role="alert" className="mt-3 text-[20px] text-ink-2">
      {errorMessage(error)}
    </p>
  );
}
