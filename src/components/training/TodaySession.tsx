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
 *
 * A session is never lost without a word. Its ending is written on this device before
 * it is sent (`sessionOutbox`): a save that fails says so and can be tried again; one
 * that could not be sent (no connection, a sign-in that ran out, the page closed or
 * put away by the tablet) is delivered the next time the program is read. While a
 * session is played no call of the page sends the person to sign in under their feet
 * (`stayOnLostSignIn`), and none of the session's own waits for ever.
 */
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { exerciseTaskKind } from "@/components/protocol/kinds/ExerciseTask";
import { Button, Card, Skeleton } from "@/components/ui";
import { api, isSignInLost, stayOnLostSignIn } from "@/lib/api";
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
  trainedToday,
  useMyProgram,
} from "@/lib/programs";
import { hash32 } from "@/lib/protocol/rng";
import { type RunLog, createRunLog } from "@/lib/protocol/runLog";
import { type FinishProgress, finishSession } from "@/lib/protocol/session";
import {
  type MarkerSink,
  createSessionSink,
  toSafeWireEvent,
} from "@/lib/protocol/sink";
import type { ProtocolDefinition, TaskResult } from "@/lib/protocol/types";
import {
  type HeldEnding,
  SAVE_TIMEOUT_MS,
  type SessionLock,
  deadline,
  deliverOutbox,
  heldEndings,
  holdEnding,
  holdSessionLock,
  releaseEnding,
  sendAsPageGoes,
  settleBefore,
  within,
} from "@/lib/sessionOutbox";
import { useTheme } from "@/lib/theme";
import { BIG_BUTTON } from "./calm";
import { WhatProAdds } from "./WhatProAdds";

const Renderer = exerciseTaskKind.Renderer;

/**
 * The quieter second choice of a screen: a text button, as large to the touch, in the
 * page's full ink. On the exercises' paper the softer ink of the app's ghost button
 * falls under the contrast a reader needs (4.4:1).
 */
const QUIET_BUTTON =
  "pressable inline-flex h-14 w-full shrink-0 items-center justify-center rounded-full text-[18px] font-semibold whitespace-nowrap text-ink select-none hover:bg-accent-soft";

/**
 * Markers buffered before a batch goes: few, so that what a page still holds when it
 * goes away fits in the one request allowed to outlive it (`sendAsPageGoes`).
 */
const BATCH_AT = 50;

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
  // not saved yet; `signedOut` when the sign-in ran out and only signing in saves it
  | { at: "unsaved"; signedOut: boolean }
  | { at: "done" }
  | { at: "unplayed" };

/**
 * Which session this is to the person: the day's own, one more on a day already
 * trained, or one beyond the week's rhythm (the server's `extra`). Each has its words.
 */
type Kind = "today" | "another" | "extra";

/** A started session, as the run holds it. */
interface Run {
  id: string;
  seed: number;
  plan: ProtocolDefinition;
  slots: ProgramSlot[];
  kind: Kind;
  sink: MarkerSink;
  /** This page's hold on the session, which says to other pages that it still runs. */
  lock: SessionLock;
  /**
   * Lets the page be left again on a lost sign-in. Held while the session is played:
   * a sign-in that runs out must not take the person to the sign-in page mid-game.
   */
  mayLeave: () => void;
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

/**
 * After a batch failed, how long the sink is answered "not now" without asking the
 * server again. The sink tries on every marker once it holds enough of them: with no
 * connection, or a sign-in that ran out, that would be a request per marker for the
 * rest of the session.
 */
const BATCH_RETRY_MS = 10_000;

/**
 * How a session's batches of events are sent. A sign-in that ran out mid-session must
 * not take the page (and the game) away: the batch fails like any other, stays in the
 * sink, and the save says what happened. Nor does a batch wait for ever on a connection
 * gone quiet, or go again at once after failing. What the sink still holds at the end
 * is sent by the save itself, which does not come through here.
 */
function eventPoster(): (path: string, body: unknown) => Promise<unknown> {
  let failedAt = Number.NEGATIVE_INFINITY;
  return (path, body) => {
    if (performance.now() - failedAt < BATCH_RETRY_MS)
      return Promise.reject(new Error("a batch just failed: not yet"));
    const limit = deadline(SAVE_TIMEOUT_MS);
    return api
      .post(path, body, { lostSignIn: "throw", signal: limit.signal })
      .catch((error: unknown) => {
        failedAt = performance.now();
        throw error;
      })
      .finally(limit.cancel);
  };
}

/** An ending as the outbox keeps it, with the events no batch has delivered yet. */
function heldOf(
  run: Run,
  end: Pick<Ending, "summary" | "aborted" | "progress">
): Omit<HeldEnding, "heldAt"> {
  return {
    sessionId: run.id,
    summary: end.summary,
    aborted: end.aborted,
    progress: end.progress,
    events: end.progress.finishSent
      ? []
      : run.sink.unacknowledged().map(toSafeWireEvent),
  };
}

const isHeld = (sessionId: string) =>
  heldEndings().some((e) => e.sessionId === sessionId);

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
  // the home read it a moment ago: the first screen is there at once. An ending still
  // held on this device is sent before it is read (`useMyProgram`).
  const program = useMyProgram();

  const log = useRef<RunLog | null>(null);
  const results = useRef<TaskResult[]>([]);
  const ending = useRef<Ending | null>(null);
  // The session from its start until its ending has reached the server (or was handed
  // to the outbox as this screen went): what a page going away must not drop.
  const live = useRef<Run | null>(null);
  const where = useRef<{ stepIndex: number; between: boolean } | null>(null);
  const mounted = useRef(false);
  const starting = useRef(false);
  // a save under way, for the outbox to wait for rather than send over
  const saving = useRef<Promise<void> | null>(null);
  // the page was let go mid-session and the session closed with it
  const gone = useRef(false);
  // What the handlers below need of the latest render. They are set up once, for the
  // life of the screen: tied to a value that changes, their teardown would run in the
  // middle of a session and take it for the person walking away.
  const latest = useRef({ router, backHref, queryClient });
  useEffect(() => {
    latest.current = { router, backHref, queryClient };
  });

  // from "Let's go" to Done the session has the whole screen: nothing slides in or out
  // around the pause between two exercises
  useFocusMode(
    phase.at !== "ready" && phase.at !== "starting" && phase.at !== "refused"
  );

  useEffect(() => {
    /** Walking away is stopping: the step on screen ends as the person's choice. */
    const stopHere = (): Ending => {
      const at = where.current;
      if (at && !at.between)
        log.current?.endStep(at.stepIndex, { ended_by: "user" });
      if (at) log.current?.abort(at);
      return {
        summary: sessionSummary(results.current),
        aborted: true,
        left: true,
        progress: {},
      };
    };

    const onVisibility = () => {
      // a hidden page and its return are on the timeline, as in any run (the exercise
      // pauses itself meanwhile)
      log.current?.visibility(document.hidden);
      const session = live.current;
      if (!session || ending.current) return;
      if (document.hidden) {
        // A tablet may end the page from here without another word. What the sink
        // holds goes now; and where the browser can tell a dead page from a hidden one
        // (the session's lock), the ending as it stands is kept for the next opening.
        void session.sink.flush().catch(() => undefined);
        if (session.lock.held())
          holdEnding({
            ...heldOf(session, {
              summary: sessionSummary(results.current),
              aborted: true,
              progress: {},
            }),
            live: true,
          });
      } else releaseEnding(session.id); // the page lives: the session goes on
    };

    // The page is going (closed, or taken elsewhere by a full load): the session ends
    // here. One request that may outlive the page carries the ending, levels included,
    // and the outbox keeps it in case that request never arrives.
    const onHide = () => {
      const session = live.current;
      if (!session) return;
      if (!ending.current) {
        ending.current = stopHere();
        gone.current = true;
      }
      const held = heldOf(session, ending.current);
      holdEnding(held);
      sendAsPageGoes(held);
    };

    // brought back from the browser's page cache after it closed its session: home
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted && gone.current)
        latest.current.router.replace(latest.current.backHref);
    };

    mounted.current = true;
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      // Walking away (Back, another page of the app) with a session not yet saved: it
      // is handed to the outbox, which sends it now and again at the next opening.
      const session = live.current;
      if (!session) return;
      live.current = null;
      const end = ending.current ?? stopHere();
      holdEnding(heldOf(session, end));
      // never over a batch in flight or a save under way: the outbox waits for them,
      // then sends the ending as it stands (fewer events owed, or none left to send)
      settleBefore(
        session.id,
        (saving.current ?? session.sink.flush().catch(() => undefined)).then(
          () => {
            if (isHeld(session.id)) holdEnding(heldOf(session, end));
          }
        )
      );
      session.lock.release();
      session.mayLeave();
      const { queryClient: queries } = latest.current;
      void deliverOutbox().then((delivered) => {
        if (delivered > 0) void queries.invalidateQueries({ queryKey: ["me"] });
      });
    };
  }, []);

  const names = useMemo(
    () => (run ? stepNames(run.plan, run.slots, locale) : []),
    [locale, run]
  );

  const trySave = async () => {
    const session = live.current;
    const end = ending.current;
    if (!session || !end) return;
    setPhase({ at: "saving" });
    // on this device before anything is tried: whatever happens next, it is not lost
    holdEnding(heldOf(session, end));
    const limit = deadline(SAVE_TIMEOUT_MS);
    try {
      // what the batches already delivered is not sent again: only what is still owed,
      // and nothing once finish was sent (a retry after a lost answer, see finishSession)
      if (!end.progress.finishSent) {
        await within(
          session.sink.flush().catch(() => undefined),
          limit.signal
        );
        holdEnding(heldOf(session, end));
      }
      await within(
        finishSession(
          session.id,
          {
            summary: end.summary,
            aborted: end.aborted,
            events: heldOf(session, end).events,
            write: { lostSignIn: "throw", signal: limit.signal },
          },
          end.progress
        ),
        limit.signal
      );
    } catch (error) {
      // Not saved yet (no answer in time, no connection, the sign-in ran out): said,
      // and still held here with how far it got, for another try or the next opening.
      if (isHeld(session.id)) holdEnding(heldOf(session, end));
      if (mounted.current)
        setPhase({ at: "unsaved", signedOut: isSignInLost(error) });
      return;
    } finally {
      limit.cancel();
    }
    releaseEnding(session.id);
    session.lock.release();
    session.mayLeave();
    if (live.current === session) live.current = null;
    // the week's circles, the levels and the list of sessions have all moved
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    if (!mounted.current) return;
    if (end.left) router.replace(backHref);
    else setPhase({ at: end.aborted ? "unplayed" : "done" });
  };

  const save = () => {
    const work = trySave();
    saving.current = work;
    void work.finally(() => {
      if (saving.current === work) saving.current = null;
    });
  };

  const close = (left: boolean) => {
    ending.current = {
      summary: sessionSummary(results.current),
      // a session in which no exercise could be played to its end is not one done
      aborted: left || !playedSomething(results.current),
      left,
      progress: {},
    };
    save();
  };

  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    setPhase({ at: "starting" });
    // a session opened and never played is closed rather than left open
    const closeUnplayed = (sessionId: string) => {
      holdEnding({
        sessionId,
        summary: {},
        aborted: true,
        progress: {},
        events: [],
      });
      void deliverOutbox();
    };
    let opened: string | null = null;
    try {
      // one more on a day already trained is not "today's session" to the person
      const another = program.data
        ? trainedToday(program.data, new Date())
        : false;
      const started = await startTodaySession();
      opened = started.id;
      const plan = sessionPlan(started);
      if (!plan) throw new UnplayableSessionError();
      if (!mounted.current) return closeUnplayed(started.id);
      const next: Run = {
        id: started.id,
        seed: started.seed,
        plan,
        slots: started.today.slots,
        kind: started.extra ? "extra" : another ? "another" : "today",
        sink: createSessionSink(started.id, {
          highWater: BATCH_AT,
          post: eventPoster(),
        }),
        lock: holdSessionLock(started.id),
        mayLeave: stayOnLostSignIn(),
      };
      // the person said go: the run begins with the first exercise on screen
      log.current = beginRun(next, reducedMotion);
      where.current = { stepIndex: 0, between: false };
      live.current = next;
      setRun(next);
      setPhase({ at: "playing", index: 0 });
    } catch (error) {
      // whatever went wrong after the tap, "starting" never stays on screen
      if (opened) closeUnplayed(opened);
      if (mounted.current) setPhase({ at: "refused", error });
    } finally {
      starting.current = false;
    }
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

  // the program is being read: the first time, or again after "Try again" (asking
  // again puts a failed read back to waiting, so the screen shows it is trying)
  const reading =
    (phase.at === "ready" || phase.at === "starting") &&
    !program.data &&
    !program.isError;

  const view = () => {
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
            <Skeleton className="h-64" />
            <Skeleton className="h-14 rounded-full" />
            <Waiting>{t("starting")}</Waiting>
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
          another={trainedToday(program.data, new Date())}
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
            // as the server wrote it: the level it names is where the round starts,
            // and what tells the block to keep none itself
            config={step.config as never}
            stepId={step.id}
            phase={step.phase ?? step.id}
            seed={hash32(run.seed, step.id)}
            emit={(draft, atHostMs) =>
              log.current?.emit(index, draft, atHostMs)
            }
            onComplete={(result) => completeStep(index, result)}
            reducedMotion={reducedMotion}
            appearance={appearance}
            pausable
            // leaving the game from its pause ends the session: called what it is
            leaveLabel={t("stop")}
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
          <button
            type="button"
            className={QUIET_BUTTON}
            onClick={() => stopForToday(next)}
          >
            {t("stop")}
          </button>
        </Stage>
      );
    }

    if (phase.at === "saving")
      return (
        <Stage key="saving" appearance={appearance}>
          <p className="text-center text-[20px]">{t("saving")}</p>
        </Stage>
      );

    if (phase.at === "unsaved")
      return (
        <Stage key="unsaved" appearance={appearance}>
          <Card className="p-8">
            <Title>{t("unsavedTitle")}</Title>
            <Text>
              {t(phase.signedOut ? "unsavedSignedOut" : "unsavedText")}
            </Text>
          </Card>
          {phase.signedOut ? (
            // trying again would only be refused again: signing in is what saves it
            <Link
              href={`/login?from=${encodeURIComponent(backHref)}`}
              className={BIG_BUTTON}
            >
              {t("signIn")}
            </Link>
          ) : (
            <>
              <Button className={BIG_BUTTON} onClick={save}>
                {t("retry")}
              </Button>
              <Link href={backHref} replace className={QUIET_BUTTON}>
                {t("home")}
              </Link>
            </>
          )}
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
          <Text>
            {t(
              run.kind === "extra"
                ? "doneExtraText"
                : run.kind === "another"
                  ? "doneAnotherText"
                  : "doneText"
            )}
          </Text>
        </Card>
        <Link href={backHref} replace className={BIG_BUTTON}>
          {t("done")}
        </Link>
      </Stage>
    );
  };

  return (
    <>
      <Announcer
        text={
          reading || phase.at === "starting"
            ? t("starting")
            : phase.at === "saving"
              ? t("saving")
              : ""
        }
      />
      {view()}
    </>
  );
}

/**
 * The session's first screen: what it holds, by name, and about how long. One more on a
 * day already trained, or beyond the week's rhythm, is said to be so, in its own words.
 * Its button starts the session and stays where it is, quiet, while the server answers.
 */
function Intro({
  offer,
  another,
  backHref,
  starting,
  onGo,
}: {
  offer: Extract<SessionOffer, { kind: "session" | "extra" }>;
  /** A session was already finished today: this one is not "today's session". */
  another: boolean;
  backHref: string;
  starting: boolean;
  onGo: () => void;
}) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  const more = offer.kind === "extra" || another;
  return (
    <Shell>
      <Link
        href={backHref}
        replace
        className="-my-3 inline-flex h-14 items-center self-start pr-4 text-[18px] text-ink-2 hover:text-ink"
      >
        {t("back")}
      </Link>
      <Card className="p-8">
        <Title>{t(more ? "extraTitle" : "title")}</Title>
        {more && (
          <Text>{t(offer.kind === "extra" ? "extraText" : "anotherText")}</Text>
        )}
        {offer.kind === "session" && (
          <>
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
      {starting && <Waiting>{t("starting")}</Waiting>}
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

  // the server opened a session this app cannot play: asking again would open another
  // one just like it, so there is no "Try again" here
  if (refusal === "unplayable")
    return (
      <Shell key="unplayable">
        <Card className="p-8">
          <Title>{t("failedTitle")}</Title>
          <Text>{t("unplayableText")}</Text>
        </Card>
        <FreePlay base={base} backHref={backHref} />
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

/** The line that says the app is at work, for the eye; `Announcer` says it to a reader. */
function Waiting({ children }: { children: React.ReactNode }) {
  return <p className="text-center text-[18px] text-ink-2">{children}</p>;
}

/**
 * What the app is doing, said to a screen reader. One node for the whole screen, there
 * and empty from the first render, its words set afterwards: a status that arrives
 * already filled is passed over in silence by some readers.
 */
function Announcer({ text }: { text: string }) {
  const node = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (node.current) node.current.textContent = text;
  }, [text]);
  return <p ref={node} role="status" className="sr-only" />;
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
