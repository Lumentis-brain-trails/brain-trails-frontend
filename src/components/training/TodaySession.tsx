"use client";

/**
 * Today's session of the program, and the monthly check (plan V5 M1; plan V6, sprints 3
 * and 4): the moments around the games, and the games.
 *
 * The first screen says what today holds, from the program Today already read; its
 * button starts the session (`POST /me/program/today/start`). Nothing is started by
 * opening the page: a person who looks and goes back leaves no stopped session behind
 * them. Then the steps of the plan the server resolved, in order and exactly as given,
 * through each block's own renderer; a moment between two that only the person ends
 * (`components/moments`); and the end, which the person closes. The pause between two
 * games and the end carry a sentence from the trail (`TrailNote`), or on a page of the
 * story its picture and the reason of the next game; the questions, the
 * headband's moments and the rests carry none. The markers go to the
 * session as they do in any run (`createRunLog`, the session's sink) and `finish`
 * carries each step's summary, with the level it ended on for the server to keep.
 *
 * With the headband (`headband`, a second and quieter choice on Today) the band goes on
 * first, two short rests are recorded, and the first game is one round at a fixed level:
 * no second round, and nothing about levels said (backend L6). A headband lost on the way
 * takes nothing away: the person carries on, the rests still to come are left out, and
 * what was recorded is sent; when nothing was, `finish` says `headband_lost` and the
 * session is one without it. A rest recorded while the headband did not touch is done
 * once more, and only once (guide 04 §7). Between two games Frank may propose a pause
 * (`components/moment/useMoment.ts`), where the workspace has it. The monthly check (`mode: "check"`) is rounds of that kind
 * only, without a headband.
 *
 * `ProtocolRunner` is not used: it is the black stage of a protocol's run, with a stop
 * prompt and an operator's commands, and it moves on by itself between steps. Here
 * nothing moves on before the person, and there are no numbers, scores or levels.
 *
 * Stopping is always fine. Leaving a game from its pause, or choosing to stop between
 * two, closes the session with what was done (`aborted`, so it does not count as one of
 * the week's sessions, and the levels of the games played to their end are kept) and
 * says goodbye without a well done. So does walking away from this screen, in silence.
 *
 * A session that was interrupted, in any of those ways, goes on from where it was for
 * the rest of the day (`lib/sessionPlace.ts`): the next start passes over the games
 * already played, and finishing the others finishes the day.
 *
 * A session is never lost without a word. Its ending is written on this device before
 * it is sent (`sessionOutbox`): a save that fails says so and can be tried again; one
 * that could not be sent (no connection, a sign-in that ran out, the page closed or
 * put away by the tablet) is delivered the next time the program is read. The one thing
 * that cannot be kept is a headband's recording that never went up: the page says so
 * before it is left. While a session is played no call of the page sends the person to
 * sign in under their feet (`stayOnLostSignIn`), and none of the session's own waits for
 * ever.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Medal } from "@/components/coins/CoinRow";
import { BackPill, BigButton, Notice, Panel, Screen } from "@/components/glass";
import { HikeMoment } from "@/components/hike/HikeMoment";
import { useHikeOffer } from "@/components/hike/useHikeOffer";
import { MomentWithFrank } from "@/components/moment/MomentWithFrank";
import { useMoment, useMomentAllowed } from "@/components/moment/useMoment";
import { BackButton, WayBack } from "@/components/me/WayBack";
import { BandMoment } from "@/components/moments/BandMoment";
import { GameRow, type RowGame } from "@/components/moments/GameRow";
import { HeadbandFit } from "@/components/moments/HeadbandFit";
import { Moment } from "@/components/moments/Moment";
import { QuestionsMoment } from "@/components/moments/QuestionsMoment";
import { BuildingMoment, PrototypeStage } from "@/components/story/Building";
import { isPrototype } from "@/prototypes";
import { FUTURE_GAMES, storyLocale } from "@/story";
import { StoryEnd, WalkPicture } from "@/components/story/SessionStory";
import { partsAfter } from "@/components/story/art";
import type { Who } from "@/components/cast/shapes";
import { useMoved } from "@/components/today/useMoved";
import { TrailNote } from "@/components/trails/TrailNote";
import { exerciseTaskKind } from "@/components/protocol/kinds/ExerciseTask";
import { api, isSignInLost, stayOnLostSignIn } from "@/lib/api";
import {
  type ContextAnswers,
  saveSessionContext,
  sessionContext,
  useContextEnabled,
} from "@/lib/context";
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
import { useHeadband } from "@/lib/headband";
import { useHeldBack } from "@/lib/heldBack";
import { useCompanion, useMe } from "@/lib/me";
import type { BandPacket } from "@/lib/muse/band";
import {
  type StoppedCapture,
  buildCaptureFiles,
} from "@/lib/muse/captureFiles";
import {
  type ProgramSessionStart,
  type StartRefusal,
  UnplayableSessionError,
  isMeasurement,
  isRest,
  sessionPlan,
  sessionSummary,
  startCheck,
  startRefusal,
  startTodaySession,
  stepNames,
  stepSlug,
} from "@/lib/programSession";
import {
  type ProgramSlot,
  type SessionOffer,
  sessionOffer,
  trainedToday,
  useMyProgram,
} from "@/lib/programs";
import { restIsPoor, touching } from "@/lib/restContact";
import type { ClockAnchor } from "@/lib/protocol/clock";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { hash32 } from "@/lib/protocol/rng";
import { type RunLog, createRunLog } from "@/lib/protocol/runLog";
import {
  type CaptureKeys,
  type FinishProgress,
  finishSession,
  uploadCapture,
} from "@/lib/protocol/session";
import {
  type MarkerSink,
  createSessionSink,
  toSafeWireEvent,
} from "@/lib/protocol/sink";
import type {
  ProtocolDefinition,
  ProtocolStep,
  TaskResult,
} from "@/lib/protocol/types";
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
import {
  forgetPlace,
  gamesDone,
  keepPlace,
  sessionOf,
  stepsDone,
  useGamesDone,
} from "@/lib/sessionPlace";
import { useStory } from "@/lib/story";
import { useTheme } from "@/lib/theme";
import { toPlay } from "@/lib/today";
import { useWakeLock } from "@/lib/wakeLock";
import { accountHere } from "@/lib/whose";
import {
  type PageWalk,
  buildingOn,
  endSteps,
  gamesOpened,
  reasonFor,
  walkOf,
} from "@/story/walk";
import { RestStage } from "./RestStage";
import { WhatProAdds } from "./WhatProAdds";

const Game = exerciseTaskKind.Renderer;

/**
 * Markers buffered before a batch goes: few, so that what a page still holds when it
 * goes away fits in the one request allowed to outlive it (`sendAsPageGoes`).
 */
const BATCH_AT = 50;

type Phase =
  // before the session: what today holds, or why there is none (read from the program)
  | { at: "ready" }
  // the two questions at home, then the headband when the session uses it
  | { at: "questions" }
  | { at: "band" }
  // the questions are answered: the session starts by itself, the tap was theirs
  | { at: "asked" }
  // the tap: the session is being started
  | { at: "starting" }
  // the start said no
  | { at: "refused"; error: unknown }
  | { at: "playing"; index: number }
  // `again`: `next` is a rest just recorded in vain, to be done once more
  // `first`: nothing was done yet, so the way back leaves nothing unfinished
  | { at: "between"; next: number; again?: boolean; first?: boolean }
  /** After the last game of a session with the headband: the trail to the flag. */
  | { at: "hike" }
  // `band`: a headband's recording is still to go up with it
  | { at: "saving"; band: boolean }
  // not saved yet; `signedOut` when the sign-in ran out and only signing in saves it
  | { at: "unsaved"; signedOut: boolean; band: boolean }
  | { at: "done" }
  // the person stopped before the end, which is fine
  | { at: "enough" }
  | { at: "unplayed" };

/**
 * Which session this is to the person: the day's own, one more on a day already
 * trained, one beyond the week's rhythm (the server's `extra`), or the monthly check.
 * Each has its words.
 */
type Kind = "today" | "another" | "extra" | "check";

/** A started session, as the run holds it. */
interface Run {
  id: string;
  /** Whose session it is: another tab may sign somebody else in while it is played. */
  account: string | undefined;
  seed: number;
  plan: ProtocolDefinition;
  slots: ProgramSlot[];
  kind: Kind;
  /** The day's session as its place is kept; null for the monthly check. */
  place: string | null;
  /** The steps played today before the session was interrupted, by id. */
  earlier: ReadonlySet<string>;
  /** Where the headband's files go; null for a session without one. */
  upload: NonNullable<ProgramSessionStart["upload"]> | null;
  /** The clock of the headband; null without one, or when no signal came. */
  anchor: ClockAnchor | null;
  sink: MarkerSink;
  /** This page's hold on the session, which says to other pages that it still runs. */
  lock: SessionLock;
  /**
   * Lets the page be left again on a lost sign-in. Held while the session is played:
   * a sign-in that runs out must not take the person to the sign-in page mid-game.
   */
  mayLeave: () => void;
}

/** The phases of a session that is over: what it walked is settled by then. */
const OVER: ReadonlySet<Phase["at"]> = new Set([
  "saving",
  "unsaved",
  "done",
  "enough",
  "unplayed",
]);

/** The phases of a session under way: left on purpose, by the buttons on the screen. */
const RUNNING: ReadonlySet<Phase["at"]> = new Set([
  "playing",
  "between",
  "hike",
  "saving",
]);

/** What a session that ended or was stopped hands to `finish`, kept for a retry. */
interface Ending {
  summary: Record<string, unknown>;
  aborted: boolean;
  /** The person stopped: home afterwards, without a well done. */
  left: boolean;
  progress: FinishProgress;
  /** What the headband recorded, still to be sent; null when it recorded nothing. */
  recorded?: StoppedCapture | null;
  /** Its files once they went up, so a retry does not send them again. */
  capture?: CaptureKeys;
}

/** The run begins: its log, on the headband's clock when there is one. */
function beginRun(run: Run, reducedMotion: boolean): RunLog {
  const log = createRunLog(run.plan, run.sink, {
    reducedMotion,
    anchor: run.anchor,
  });
  log.begin();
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

/** Whether a game of the run is still to be played after step `index`. */
const moreAfter = (run: Run, index: number): boolean =>
  run.plan.steps.some(
    (step, i) =>
      i > index && stepSlug(step) !== null && !run.earlier.has(step.id)
  );

/** An ending as the outbox keeps it, with the events no batch has delivered yet. */
function heldOf(
  run: Run,
  end: Pick<Ending, "summary" | "aborted" | "progress" | "capture">
): Omit<HeldEnding, "heldAt"> {
  return {
    sessionId: run.id,
    ...(run.account ? { account: run.account } : {}),
    summary: end.summary,
    aborted: end.aborted,
    progress: end.progress,
    // files that never went up cannot be sent from here: the games are kept without them
    ...(end.capture
      ? { capture: end.capture }
      : run.upload
        ? { headbandLost: true }
        : {}),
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
  headband = false,
  mode = "today",
}: {
  /** Where Back, Close and the end lead whoever came straight here, by a link. */
  backHref: string;
  /** The person chose to wear the headband today. */
  headband?: boolean;
  mode?: "today" | "check";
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
  const checking = mode === "check";
  // The page of the story this session walks, taken once while the session is open: what
  // is told at its end is the page the person set out to colour, whatever the story says
  // once the session itself is counted. The monthly round is no walk; where there is no
  // story there is none either.
  const tStory = useTranslations("story.session");
  const story = useStory();
  const [walk, setWalk] = useState<PageWalk | null>(null);
  if (
    walk === null &&
    !checking &&
    story.kind === "story" &&
    !OVER.has(phase.at)
  )
    setWalk(walkOf(story));
  // the catalogue names the monthly round's games, and the game a page opens
  const cards = useExercises(checking || gamesOpened(walk).length > 0).data;
  /** How many of the page's closing screens were read. */
  const [told, setTold] = useState(0);
  /** The game still being built that is this page's own was passed, by hand. */
  const [skipped, setSkipped] = useState(false);
  /** The person is trying that game's prototype, before the session's games. */
  const [trying, setTrying] = useState(false);
  /** It was played to its end: it stands among the day's games, done, as on Today. */
  const [tried, setTried] = useState(false);
  // the home read it a moment ago: the first screen is there at once. An ending still
  // held on this device is sent before it is read (`useMyProgram`).
  const program = useMyProgram(!checking);
  const [openedAt] = useState(() => new Date());
  // what was played today before the session was interrupted
  const before = useGamesDone(checking ? null : program.data, openedAt);
  const band = useHeadband();
  const [wearing, setWearing] = useState(headband && !checking);
  const asks = useContextEnabled() && !checking;
  const answers = useRef<{ answers: ContextAnswers | null; at: Date } | null>(
    null
  );
  // the band came off, or its signal never came: said once, and the session goes on
  const lost =
    run !== null &&
    run.upload !== null &&
    (!band.connected || run.anchor === null);
  useWakeLock(run !== null && run.upload !== null);

  // Seconds of the rest on screen without contact, and the rest already done again.
  const uncovered = useRef(0);
  const repeated = useRef<number | null>(null);
  const contact = useRef(band.muse.quality);
  useEffect(() => {
    contact.current = band.muse.quality;
  });
  const resting =
    phase.at === "playing" && run?.upload && isRest(run.plan.steps[phase.index])
      ? eyes(run.plan.steps[phase.index])
      : null;
  useEffect(() => {
    if (!resting) return;
    uncovered.current = 0;
    const timer = window.setInterval(() => {
      if (!touching(contact.current, resting)) uncovered.current += 1;
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resting]);

  const log = useRef<RunLog | null>(null);
  // Frank's pause happens between two steps: it writes on the timeline as itself
  const momentAllowed = useMomentAllowed();
  const person = useMe().data?.id;
  const signal = band.muse.eegFeed;
  const emitBetween = useCallback(
    (draft: MarkerDraft, atHostMs?: number) =>
      log.current?.between(draft, atHostMs),
    []
  );
  const frank = useMoment({
    enabled: momentAllowed && !!person && !!run?.upload && !lost,
    person: person ?? "",
    signal,
    emit: emitBetween,
  });
  // The trail to the flag: offered after the last game where everything allows it
  // (`useHikeOffer`). Like Frank's pause it is no step of the plan and writes between
  // the steps, after the last game's end and before the session's.
  const hike = useHikeOffer(!!run?.upload && !lost && !checking);
  const hikeSignal = useCallback(
    (listener: (packet: BandPacket) => void) => signal.subscribe(listener),
    [signal]
  );
  const companion = useCompanion();
  const results = useRef<TaskResult[]>([]);
  /** The games played, by slug: today's before this start, then this run's own. */
  const played = useRef<readonly string[]>([]);
  /** The step whose round was played to its end, whatever the person does after it. */
  const roundOver = useRef<number | null>(null);
  /** No game is left to play: from here on, stopping leaves nothing undone. */
  const allPlayed = useRef(false);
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
  const latest = useRef({ router, backHref, queryClient, lost });
  useEffect(() => {
    latest.current = { router, backHref, queryClient, lost };
  });

  // from "Let's go" to Done the session has the whole screen: nothing slides in or out
  // around the pause between two exercises
  useFocusMode(phase.at === "playing");
  // Going back in the browser stops nothing: in a game it opens the pause (the game asks
  // for that itself), anywhere else in a session it does nothing. The screen's buttons
  // are the way out, and they say what they do.
  useHeldBack(run !== null && RUNNING.has(phase.at));

  useEffect(() => {
    /** Walking away is stopping: the step on screen ends as the person's choice. */
    const stopHere = (): Ending => {
      const at = where.current;
      if (at && !at.between)
        log.current?.endStep(at.stepIndex, { ended_by: "user" });
      if (at && allPlayed.current) log.current?.end();
      else if (at) log.current?.abort(at);
      return {
        summary: sessionSummary(results.current),
        aborted: !allPlayed.current,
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
              aborted: !allPlayed.current,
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
    () => (run ? stepNames(run.plan, run.slots, locale, cards) : []),
    [cards, locale, run]
  );

  const trySave = async () => {
    const session = live.current;
    const end = ending.current;
    if (!session || !end) return;
    const uploading = Boolean(end.recorded && session.upload && !end.capture);
    setPhase({ at: "saving", band: uploading });
    // On this device before anything is tried: whatever happens next, it is not lost.
    // While the headband's files go up it is marked as this page's (`live`), or another
    // tab would close the session without them.
    holdEnding({
      ...heldOf(session, end),
      ...(uploading ? { live: true } : {}),
    });
    if (uploading) {
      try {
        end.capture = await uploadCapture(
          session.upload!,
          await buildCaptureFiles(end.recorded!),
          () => undefined
        );
      } catch {
        if (isHeld(session.id)) holdEnding(heldOf(session, end));
        if (mounted.current)
          setPhase({ at: "unsaved", signedOut: false, band: true });
        return;
      }
    }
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
            capture: end.capture,
            headbandLost: session.upload !== null && !end.capture,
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
        setPhase({
          at: "unsaved",
          signedOut: isSignInLost(error),
          band: false,
        });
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
    setPhase({
      at: end.left ? "enough" : end.aborted ? "unplayed" : "done",
    });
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
      aborted: left || played.current.length === 0,
      left,
      progress: {},
      recorded: live.current?.upload ? band.stop() : null,
    };
    save();
  };

  /** From the first screen: what comes before the first game, one thing at a time. */
  const go = () => {
    if (asks && answers.current === null) setPhase({ at: "questions" });
    else if (wearing) setPhase({ at: "band" });
    else void start();
  };

  const answered = useCallback(
    (given: ContextAnswers | null) => {
      answers.current = { answers: given, at: new Date() };
      setPhase({ at: wearing ? "band" : "asked" });
    },
    [wearing]
  );

  const start = async (worn = wearing) => {
    if (starting.current) return;
    starting.current = true;
    setPhase({ at: "starting" });
    const account = accountHere() ?? undefined;
    // a session opened and never played is closed rather than left open
    const closeUnplayed = (sessionId: string) => {
      holdEnding({
        sessionId,
        account,
        summary: {},
        aborted: true,
        ...(worn ? { headbandLost: true } : {}),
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
      const started = await (checking ? startCheck() : startTodaySession(worn));
      opened = started.id;
      const plan = sessionPlan(started);
      if (!plan) throw new UnplayableSessionError();
      const upload = started.upload ?? null;
      const anchor = upload ? await band.record() : null;
      if (!mounted.current) return closeUnplayed(started.id);
      if (answers.current)
        // best effort: a session is never held up by its two questions
        void saveSessionContext(
          started.id,
          sessionContext(answers.current.answers, answers.current.at)
        ).catch(() => undefined);
      const now = new Date();
      const place = checking ? null : sessionOf(program.data);
      const earlier = stepsDone(
        plan.steps.map((step) => ({
          id: step.id,
          // a measurement round is done anew: it is not that game's own
          slug: isMeasurement(step) ? null : stepSlug(step),
        })),
        gamesDone(place, now)
      );
      played.current = earlier.size > 0 ? gamesDone(place, now) : [];
      const next: Run = {
        id: started.id,
        account,
        seed: started.seed,
        plan,
        slots: started.today?.slots ?? [],
        kind: checking
          ? "check"
          : started.extra
            ? "extra"
            : another
              ? "another"
              : "today",
        place,
        earlier,
        upload,
        anchor,
        sink: createSessionSink(started.id, {
          highWater: BATCH_AT,
          post: eventPoster(),
        }),
        lock: holdSessionLock(started.id),
        mayLeave: stayOnLostSignIn(),
      };
      // the person said go: the run begins with the first exercise on screen
      log.current = beginRun(next, reducedMotion);
      live.current = next;
      setRun(next);
      // No signal came: a rest would record nothing, so the rests are left out from the
      // start and the games begin, as the phone app does.
      const from = passOver(next, 0, upload !== null && anchor === null);
      // a rest is told before it begins; the first game, already chosen, is there at
      // once, unless the first screen could not say why the story asks for it, or that
      // the session goes on from it (one more session: only its start names its games)
      const first = stepSlug(plan.steps[from]);
      const untold =
        !checking &&
        program.data?.today === null &&
        first !== null &&
        (earlier.size > 0 || reasonFor(walk, first) !== null);
      if (isRest(plan.steps[0]) || untold) {
        where.current = { stepIndex: from, between: true };
        setPhase({ at: "between", next: from, first: true });
      } else {
        begin(plan, from);
      }
    } catch (error) {
      // whatever went wrong after the tap, "starting" never stays on screen
      if (opened) closeUnplayed(opened);
      if (mounted.current) setPhase({ at: "refused", error });
    } finally {
      starting.current = false;
    }
  };

  /** Step `index` is on screen, and Frank is told what to listen to. */
  const begin = (plan: ProtocolDefinition, index: number) => {
    const step = plan.steps[index];
    log.current?.startStep(index);
    where.current = { stepIndex: index, between: false };
    if (!isRest(step)) frank.roundStarted({ measurement: isMeasurement(step) });
    else if (eyes(step) === "open") frank.restStarted();
    setPhase({ at: "playing", index });
  };
  const carryOn = (index: number) => begin(run!.plan, index);

  /**
   * The first step from `from` on that is still to be done. What is passed over is said
   * in the summary: a game played before the session was interrupted, and with the
   * headband lost the rests, which are recorded or they are nothing.
   */
  const passOver = (session: Run, from: number, noBand: boolean): number => {
    const { steps } = session.plan;
    let next = from;
    for (; next < steps.length; next += 1) {
      const step = steps[next];
      const skipped = session.earlier.has(step.id)
        ? "played_earlier"
        : noBand && isRest(step)
          ? "headband_lost"
          : null;
      if (!skipped) break;
      results.current = [
        ...results.current,
        { stepId: step.id, taskKind: step.kind, summary: { skipped } },
      ];
    }
    return next;
  };

  /** The step after `index` that is still to be done. */
  const following = (index: number): number =>
    passOver(run!, index + 1, latest.current.lost);

  /** The game of step `index` was played: said once, by its round or by its end. */
  const gamePlayed = (index: number) => {
    const session = run!;
    const slug = stepSlug(session.plan.steps[index]);
    // a measurement round counts as its game's, for a day that goes on without it
    if (slug) played.current = [...played.current, slug];
    if (!moreAfter(session, index)) allPlayed.current = true;
    // where the session stands, for whatever interrupts it from here on
    else if (session.place) keepPlace(session.place, played.current);
  };

  const completeStep = (index: number, result: TaskResult) => {
    if (!run || !log.current || log.current.closed) return;
    const step = run.plan.steps[index];
    if (isRest(step)) {
      if (eyes(step) === "open") frank.restEnded();
      const { duration_s } = step.config as { duration_s: number };
      if (
        // one the person stopped is not asked of them again
        result.summary.left !== true &&
        !latest.current.lost &&
        repeated.current !== index &&
        restIsPoor(uncovered.current, duration_s)
      ) {
        // once more: the server reads the second and leaves this one aside
        repeated.current = index;
        log.current.endStep(index, { repeated: true });
        where.current = { stepIndex: index, between: true };
        setPhase({ at: "between", next: index, again: true });
        return;
      }
    }
    results.current = [...results.current, result];
    if (typeof result.summary.level === "number" && roundOver.current !== index)
      gamePlayed(index);
    // a round that ended goes on; one the person left from its pause stops the session,
    // unless it was the last game's and its round was over: the day is done
    const left =
      result.summary.left === true &&
      (roundOver.current !== index || moreAfter(run, index));
    log.current.endStep(index, left ? { ended_by: "user" } : {});
    if (left) {
      log.current.abort({ stepIndex: index });
      return close(true);
    }
    const next = following(index);
    if (next >= run.plan.steps.length) {
      if (run.place) forgetPlace(run.place);
      // the plan is done; with the headband still on, the trail to the flag is offered
      // before the session closes
      if (hike && !latest.current.lost) {
        void run.sink.flush().catch(() => undefined);
        where.current = { stepIndex: index, between: true };
        return setPhase({ at: "hike" });
      }
      log.current.end();
      return close(false);
    }
    // the block is closed: if Frank has a reason to come, he comes now
    if (!isRest(step))
      frank.roundEnded({ next: !isRest(run.plan.steps[next]) });
    void run.sink.flush().catch(() => undefined);
    where.current = { stepIndex: next, between: true };
    setPhase({ at: "between", next });
  };

  const stopForToday = (next: number) => {
    log.current?.abort({ stepIndex: next, between: true });
    close(true);
  };

  // the questions were answered and there is no headband: the tap already said go
  useEffect(() => {
    if (phase.at === "asked") void start();
    // `start` guards itself against a second call
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.at]);

  // the program is being read: the first time, or again after "Try again" (asking
  // again puts a failed read back to waiting, so the screen shows it is trying)
  const unopened = phase.at === "ready" || phase.at === "starting";
  const reading = unopened && !checking && !program.data && !program.isError;

  /** The session's coins, with what is done and what comes next. */
  const own = tried ? buildingOn(walk) : null;
  const trial: RowGame[] = own
    ? [{ slug: own.slug, title: own.title[storyLocale(locale)], state: "done" }]
    : [];
  const isBehind = (index: number, next: number) =>
    index < next || run!.earlier.has(run!.plan.steps[index].id);
  const row = (next: number): RowGame[] => [
    ...trial,
    ...run!.plan.steps.flatMap((step, i) => {
      const slug = stepSlug(step);
      const state = isBehind(i, next) ? "done" : i === next ? "next" : "ready";
      return slug ? [{ slug, title: names[i], state } as const] : [];
    }),
  ];

  const bandLost = lost && (
    <Notice title={t("bandLostTitle")}>{t("bandLostText")}</Notice>
  );

  // The story's thread through the session: the page takes its colour a part for each
  // game played, and before a game the companion says why it is on the walk.
  const page = walk?.turns ? walk.page : null;
  const picture = (done: number, total: number) =>
    walk && page ? (
      <WalkPicture
        who={walk.teller}
        page={page}
        parts={partsAfter(done, total)}
      />
    ) : undefined;
  const says = (slug: string | null) => {
    const reason = slug === null ? null : reasonFor(walk, slug);
    return walk && reason ? { who: walk.teller, text: reason } : undefined;
  };

  const view = () => {
    if (phase.at === "refused")
      return (
        <Refused
          refusal={startRefusal(phase.error)}
          error={phase.error}
          backHref={backHref}
          onRetry={() => void start()}
          onWithout={() => {
            setWearing(false);
            void start(false);
          }}
        />
      );

    // before the session is opened, back is the screen before and nothing is left behind
    const toReady = () => setPhase({ at: "ready" });
    if (phase.at === "questions")
      return <QuestionsMoment onDone={answered} onBack={toReady} />;
    if (phase.at === "asked")
      return <Wait back={backHref}>{t("starting")}</Wait>;
    if (phase.at === "band")
      return (
        <BandMoment
          band={band}
          onBack={toReady}
          onStart={() => void start()}
          onWithout={() => {
            setWearing(false);
            void start(false);
          }}
        />
      );

    if (unopened && checking)
      return (
        <Moment
          moment="before"
          title={t("checkTitle")}
          text={t("checkText")}
          above={<WayBack href={backHref} />}
        >
          <BigButton icon="play" onClick={go} disabled={phase.at !== "ready"}>
            {t("go")}
          </BigButton>
        </Moment>
      );

    if (unopened) {
      // a program read before stays the one shown, even if asking again just failed
      if (!program.data && program.isError)
        return (
          <Refused
            refusal={startRefusal(program.error)}
            error={program.error}
            backHref={backHref}
            onRetry={() => void program.refetch()}
          />
        );
      if (!program.data) return <Wait back={backHref}>{t("starting")}</Wait>;
      const offer = sessionOffer(program.data);
      if (offer.kind === "none" || offer.kind === "not_ready")
        return (
          <Refused
            refusal={offer.kind === "none" ? "no_session" : "not_ready"}
            backHref={backHref}
            onRetry={() => void program.refetch()}
          />
        );
      // The page's own game in the design, where it is one still being built: it has its
      // place before the games, said plainly, and the person passes it by hand. Nothing
      // of it is written on the session's timeline or sent: no game was played.
      // A session that goes on from where it was passed it already.
      const building = buildingOn(walk);
      const slots = offer.kind === "session" ? offer.slots : [];
      const left = toPlay(slots, before);
      const ready = phase.at === "ready" && !skipped && !left.resumed;
      if (building && walk && page && ready)
        // its prototype, where there is one, is played here and then passed like the
        // card: no step of the plan, no marker, no round
        return trying ? (
          <PrototypeStage
            key="prototype"
            slug={building.slug}
            onEnd={(summary) => {
              setTried(summary.left !== true);
              setSkipped(true);
            }}
          />
        ) : (
          <BuildingMoment
            key="building"
            game={building}
            teller={walk.teller}
            place={{
              page: walk.position.pageInNotebook,
              place: page.place,
              year: page.year,
            }}
            above={<WayBack href={backHref} />}
            onSkip={() => setSkipped(true)}
            onPlay={
              isPrototype(building.slug) ? () => setTrying(true) : undefined
            }
          />
        );
      const first = slots[left.states.indexOf("next")]?.exercise ?? null;
      const behind = left.states.filter((state) => state === "done").length;
      return (
        <Intro
          picture={picture(behind, Math.max(1, slots.length))}
          speech={says(first)}
          offer={offer}
          left={left}
          trial={trial}
          another={trainedToday(program.data, new Date())}
          backHref={backHref}
          wearing={wearing}
          starting={phase.at === "starting"}
          onGo={go}
        />
      );
    }

    // every screen below belongs to a started session
    if (!run) return null;

    if (phase.at === "playing") {
      const { index } = phase;
      const step = run.plan.steps[index];
      // the rests are looked at, not played: black, as every stage of the EEG
      const rest = isRest(step);
      const ground =
        rest || appearance === "dark" ? "bg-black" : "bg-[#F4EEE3]";
      const Task = rest ? RestStage : Game;
      return (
        <div
          className={`fixed inset-0 z-50 ${ground}`}
          role="region"
          aria-label={rest ? t(`rest.${eyes(step)}.title`) : names[index]}
          data-theme={rest ? "dark" : undefined}
        >
          <Task
            key={step.id}
            // as the server wrote it: the level it names is where the round starts,
            // and what tells the block to keep none itself
            config={step.config as never}
            stepId={step.id}
            phase={step.phase ?? step.id}
            seed={hash32(run.seed, step.id)}
            emit={(draft, atHostMs) => {
              log.current?.emit(index, draft, atHostMs);
              if (draft.label !== "round_result" || roundOver.current === index)
                return;
              roundOver.current = index;
              gamePlayed(index);
            }}
            onComplete={(result) => completeStep(index, result)}
            reducedMotion={reducedMotion}
            appearance={appearance}
            pausable
            singleRound={isMeasurement(step)}
            // a training game starts from the last time, a measurement from scratch
            warm={!isMeasurement(step)}
            // leaving the game from its pause ends the session: called what it is
            leaveLabel={t("stop")}
          />
        </div>
      );
    }

    if (phase.at === "hike" && hike)
      return (
        <HikeMoment
          {...hike}
          who={companion}
          sessionId={run.id}
          signal={hikeSignal}
          connected={!lost}
          emit={emitBetween}
          onDone={() => {
            // walked, declined or ended early: the session closes as it always does
            log.current?.end();
            close(false);
          }}
        />
      );

    if (phase.at === "between") {
      const { next } = phase;
      const step = run.plan.steps[next];
      if (frank.moment)
        return (
          <MomentWithFrank
            {...frank.moment}
            onDone={() => {
              frank.moment?.onDone();
              carryOn(next);
            }}
            signal={signal}
            emit={emitBetween}
            next={names[next]}
          />
        );
      const stop = (
        <BigButton kind="quiet" onClick={() => stopForToday(next)}>
          {t("stop")}
        </BigButton>
      );
      if (isRest(step) && phase.again)
        return (
          <Moment
            key={`again-${next}`}
            moment="between"
            who="frank"
            picture={<HeadbandFit quality={band.muse.quality} />}
            title={t("rest.again.title")}
            text={t(`rest.again.${eyes(step)}`)}
          >
            <BigButton onClick={() => carryOn(next)}>{t("restGo")}</BigButton>
            {stop}
          </Moment>
        );
      if (isRest(step))
        return (
          <Moment
            key={`between-${next}`}
            moment="between"
            who="frank"
            headband
            pose="breathe"
            above={
              phase.first && (
                <BackPill onClick={() => stopForToday(next)} home={false} />
              )
            }
            title={t(`rest.${eyes(step)}.title`)}
            text={t(`rest.${eyes(step)}.text`)}
          >
            <BigButton onClick={() => carryOn(next)}>{t("restGo")}</BigButton>
            {stop}
          </Moment>
        );
      const slugs = run.plan.steps.map(stepSlug);
      const speech = says(slugs[next]);
      return (
        <Moment
          key={`between-${next}`}
          moment="between"
          picture={picture(
            slugs.filter((slug, i) => slug && isBehind(i, next)).length,
            slugs.filter(Boolean).length
          )}
          speech={speech}
          above={
            <>
              {phase.first && (
                <BackPill onClick={() => stopForToday(next)} home={false} />
              )}
              <GameRow games={row(next)} />
            </>
          }
          title={t("pauseTitle")}
          text={t("pauseText", { title: names[next] })}
          extra={
            <>
              {bandLost}
              {/* On a page, its picture and its reason stand where the note would.
                  Without the way to "Why trails": it would leave a running session. */}
              {!(page && speech) && <TrailNote position={next - 1} />}
            </>
          }
        >
          <BigButton icon="play" onClick={() => carryOn(next)}>
            {t("next")}
          </BigButton>
          {stop}
        </Moment>
      );
    }

    if (phase.at === "saving")
      return <Wait>{t(phase.band ? "savingBand" : "saving")}</Wait>;

    if (phase.at === "unsaved")
      return (
        <Moment
          key="unsaved"
          moment="between"
          who="frank"
          pose="explain"
          title={t("unsavedTitle")}
          text={t(
            phase.signedOut
              ? "unsavedSignedOut"
              : phase.band
                ? "unsavedBand"
                : "unsavedText"
          )}
        >
          {phase.signedOut ? (
            // trying again would only be refused again: signing in is what saves it
            <BigButton href={`/login?from=${encodeURIComponent(backHref)}`}>
              {t("signIn")}
            </BigButton>
          ) : (
            <>
              <BigButton onClick={save}>{t("retry")}</BigButton>
              <BackButton kind="quiet" href={backHref}>
                {t("home")}
              </BackButton>
            </>
          )}
        </Moment>
      );

    if (phase.at === "unplayed")
      return (
        <Moment
          key="unplayed"
          moment="between"
          who="frank"
          pose="explain"
          title={t("unplayedTitle")}
          text={t("unplayedText")}
        >
          <BackButton href={backHref}>{t("home")}</BackButton>
        </Moment>
      );

    if (phase.at === "enough")
      return (
        <Moment
          key="enough"
          moment="enough"
          title={t("enoughTitle")}
          text={t("enoughText")}
          extra={
            gamesDone(run.place, new Date()).length > 0 && (
              <Notice>{t("enoughLater")}</Notice>
            )
          }
        >
          <BackButton href={backHref}>{t("close")}</BackButton>
        </Moment>
      );

    // The page is whole: what the stretch brought back, the memory, the question, and on
    // a notebook's last page the thanks, the letter and who joins. Then the session's
    // own ending. A session that was left tells none of it.
    const closing = endSteps(walk);
    if (walk && told < closing.length)
      return (
        <StoryEnd
          key={closing[told]}
          walk={walk}
          step={closing[told]}
          onNext={() => setTold(told + 1)}
          onBack={told > 0 ? () => setTold(told - 1) : undefined}
          onHome={() => router.replace("/today")}
        />
      );

    return (
      <Moment
        key="done"
        moment={weekDone(program.data, run.kind) ? "week_done" : "done"}
        title={t("doneTitle")}
        text={t(DONE[run.kind])}
        extra={
          <>
            {run.kind !== "check" && (
              <Panel className="flex items-center gap-4">
                <Medal size={84} />
                <div className="min-w-0">
                  <b className="g-heading block">{t("stamp")}</b>
                  <span className="g-small">{t("again")}</span>
                </div>
              </Panel>
            )}
            {/* the game a page opened, that the story goes on where no page is written
                yet, or when the next page opens */}
            {gamesOpened(walk).map((slug) => (
              <Notice key={slug} kind="done" title={tStory("newGameTitle")}>
                {tStory("newGame", {
                  title:
                    localized(
                      cards?.find((c) => c.slug === slug)?.title,
                      locale
                    ) ||
                    // a first try-out is not in the catalogue
                    FUTURE_GAMES.find((game) => game.slug === slug)?.title[
                      storyLocale(locale)
                    ] ||
                    slug,
                })}
              </Notice>
            ))}
            {walk && !walk.turns && (
              <Notice>
                {
                  walk.story.words[
                    walk.waitsFor === "monday" ? "nextWeek" : "tomorrow"
                  ]
                }
              </Notice>
            )}
            {walk?.turns && !walk.page && (
              <Notice>{walk.story.words.continues}</Notice>
            )}
            {/* the session is saved by now: the way to "Why trails" loses nothing */}
            <TrailNote position="end" more />
            {bandLost}
          </>
        }
      >
        <BackButton href={backHref}>{t("done")}</BackButton>
      </Moment>
    );
  };

  return (
    <>
      <Announcer
        text={
          reading || phase.at === "starting" || phase.at === "asked"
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

const DONE = {
  today: "doneText",
  another: "doneAnotherText",
  extra: "doneExtraText",
  check: "doneCheckText",
} as const;

/** Whether the session just finished is the week's last one asked for. */
function weekDone(
  program: { rhythm: { due: number; done: number } } | undefined,
  kind: Kind
): boolean {
  // the program is asked again as the session is saved: it may count it already
  return (
    kind === "today" &&
    program !== undefined &&
    program.rhythm.due > 0 &&
    program.rhythm.done >= program.rhythm.due
  );
}

const eyes = (step: ProtocolStep) =>
  (step.config as { eyes: "open" | "closed" }).eyes;

/**
 * The session's first screen: what it holds, by name, and about how long. One more on a
 * day already trained, or beyond the week's rhythm, is said to be so, in its own words.
 * Its button starts the session and stays where it is, quiet, while the server answers.
 */
function Intro({
  picture,
  speech,
  offer,
  left,
  trial,
  another,
  backHref,
  wearing,
  starting,
  onGo,
}: {
  /** The page of the story this session colours, still in pencil, and who walks. */
  picture?: React.ReactNode;
  /** Why the story asks for the first game, and who says it. */
  speech?: { who: Who; text: string };
  offer: Extract<SessionOffer, { kind: "session" | "extra" }>;
  /** How its games stand: some were played already when it was interrupted today. */
  left: ReturnType<typeof toPlay>;
  /** The page's own game, tried a moment ago: the first of the day's, done. */
  trial: readonly RowGame[];
  /** A session was already finished today: this one is not "today's session". */
  another: boolean;
  backHref: string;
  /** With the headband: what comes before the games, and about how much longer. */
  wearing: boolean;
  starting: boolean;
  onGo: () => void;
}) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  const more = offer.kind === "extra" || another;
  const slots = offer.kind === "session" ? offer.slots : [];
  const moved = useMoved(slots);
  const games: RowGame[] = [
    ...trial,
    ...slots.map((slot, i) => ({
      slug: slot.exercise,
      title: localized(slot.title, locale) || slot.exercise,
      state: left.states[i],
    })),
  ];
  return (
    <Moment
      moment="before"
      picture={picture}
      speech={speech}
      above={<WayBack href={backHref} />}
      title={t(more ? "extraTitle" : "title")}
      text={
        more
          ? t(offer.kind === "extra" ? "extraText" : "anotherText")
          : left.resumed
            ? t("resumeText", { minutes: left.minutes })
            : undefined
      }
      extra={
        offer.kind === "session" && (
          <Panel className="flex flex-col gap-3">
            <GameRow games={games} />
            <ol className="g-body m-0 flex list-none flex-col gap-1 p-0 font-bold">
              {games.map((game, i) => (
                <li key={`${game.slug}-${i}`}>{game.title}</li>
              ))}
            </ol>
            {moved && !left.resumed && (
              <p className="g-small m-0 font-bold">{moved}</p>
            )}
            {(more || !left.resumed) && (
              <p className="g-small m-0">
                {t("about", { minutes: left.minutes })}
              </p>
            )}
            {wearing && <p className="g-small m-0">{t("aboutBand")}</p>}
          </Panel>
        )
      }
    >
      {starting && (
        <p className="g-small g-on-sky m-0 text-center" aria-hidden>
          {t("starting")}
        </p>
      )}
      <BigButton icon="play" onClick={onGo} disabled={starting}>
        {t("go")}
      </BigButton>
    </Moment>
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
  onRetry,
  onWithout,
}: {
  refusal: StartRefusal;
  /** What was thrown, when something was: said on the screen of a failure. */
  error?: unknown;
  backHref: string;
  /** Ask again: the program when reading it failed, the start when the start did. */
  onRetry: () => void;
  /** Start the same session without the headband. */
  onWithout?: () => void;
}) {
  const t = useTranslations("training.session");
  // asked only for a Free person, to say what Pro adds and offer the trial
  const entitlements = useEntitlements(refusal === "tier");
  const home = (kind: "main" | "quiet") => (
    <BackButton kind={kind} href={backHref}>
      {t("home")}
    </BackButton>
  );
  const say = (
    title: string,
    text: React.ReactNode,
    buttons: React.ReactNode,
    extra?: React.ReactNode
  ) => (
    <Moment
      key={refusal}
      above={<WayBack href={backHref} />}
      moment="between"
      who="frank"
      pose="explain"
      title={title}
      text={text}
      extra={extra}
    >
      {buttons}
    </Moment>
  );

  switch (refusal) {
    case "failed":
      return say(
        t("failedTitle"),
        <Reason error={error} />,
        <>
          <BigButton onClick={onRetry}>{t("retry")}</BigButton>
          {home("quiet")}
        </>
      );
    // the server opened a session this app cannot play: asking again would open another
    // one just like it, so there is no "Try again" here
    case "unplayable":
      return say(
        t("failedTitle"),
        t("unplayableText"),
        <FreePlay backHref={backHref} />
      );
    case "waiting":
      return say(t("waitingTitle"), t("waitingText"), home("main"));
    case "profile":
    case "acceptance":
    case "no_band":
      return say(
        t(`band.${refusal}.title`),
        t(`band.${refusal}.text`),
        <>
          <BigButton onClick={onWithout}>{t("band.without")}</BigButton>
          {refusal === "no_band" ? (
            home("quiet")
          ) : (
            <BigButton
              kind="quiet"
              href={refusal === "profile" ? "/account/data" : "/account/clinic"}
            >
              {t(`band.${refusal}.fix`)}
            </BigButton>
          )}
        </>
      );
    case "tier":
      // the trial was just taken on this very screen: the session is theirs to start
      if (entitlements.data && atLeast(entitlements.data.tier, "pro"))
        return say(
          t("title"),
          t("proNow"),
          <BigButton onClick={onRetry}>{t("start")}</BigButton>
        );
      return say(
        t("tierTitle"),
        t("tierText"),
        <FreePlay backHref={backHref} />,
        entitlements.data && <WhatProAdds entitlements={entitlements.data} />
      );
    default:
      return say(
        t(refusal === "no_session" ? "noSessionTitle" : "notReadyTitle"),
        t(refusal === "no_session" ? "noSessionText" : "notReadyText"),
        <FreePlay backHref={backHref} />
      );
  }
}

/**
 * The offer to play one exercise freely (the one a Free home would suggest today) as
 * the screen's main button, with the way home beside it; the way home alone when no
 * exercise can be played here.
 */
function FreePlay({ backHref }: { backHref: string }) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  const exercises = useExercises();
  const levels = useExerciseLevels();
  if (exercises.isPending || levels.isPending) return null;
  const pick = suggestionFor(
    exercises.data ?? [],
    levels.data ?? [],
    new Date()
  );
  if (!pick) return <BackButton href={backHref}>{t("home")}</BackButton>;
  return (
    <>
      <BigButton
        icon="play"
        href={exerciseHref(pick.slug, { version: pick.version })}
      >
        {t("play", { title: localized(pick.title, locale) || pick.slug })}
      </BigButton>
      <BackButton kind="quiet" href={backHref}>
        {t("home")}
      </BackButton>
    </>
  );
}

/** The app is at work: one line on the landscape. `Announcer` says it to a reader. */
function Wait({
  back,
  children,
}: {
  /** Where the way back leads; none while a session is kept: leaving then would hurry it. */
  back?: string;
  children: React.ReactNode;
}) {
  return (
    <Screen>
      {back && <WayBack href={back} />}
      <Panel tone="strong" className="my-auto text-center">
        <p className="g-body m-0" aria-hidden>
          {children}
        </p>
      </Panel>
    </Screen>
  );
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

/** What went wrong, in a sentence: said, never alarming. */
function Reason({ error }: { error: unknown }) {
  const errorMessage = useErrorMessage();
  return <span role="alert">{errorMessage(error)}</span>;
}
