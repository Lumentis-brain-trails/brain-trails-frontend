/**
 * When Frank comes to propose a pause (backend plan V6, guide 05 §4, decision D10).
 *
 * Pure and clocked by the seconds it is told, so a recorded session gives the same answer
 * every time. It knows the smoothed signal, the person's own threshold - taken from the
 * rests of this very session - and what the session is doing. It never interrupts: a round
 * is a measurement, so the only answer it gives is at the end of one.
 *
 * It asks when all of this holds:
 * - the round that just ended was a game, not the measurement round, and another follows;
 * - during it the signal stayed on the far side of the threshold for `holdS` seconds, and
 *   did not come back for `recoverS` afterwards;
 * - the signal was clean: most of the round, and most of its last seconds;
 * - Frank came fewer than `maxOffers` times, not in the last `gapS` seconds, and nobody
 *   said "keep playing" today.
 *
 * What it is not: a judgement on how the person is doing. Nothing here is ever shown, and
 * nothing says that the next game goes better after a pause.
 */
import {
  type NeurofeedbackConfig,
  neurofeedbackConfigSchema,
} from "@/lib/protocol/blocks";
import { quantile } from "./engine";

export interface MomentRules {
  /** Seconds in a row on the far side of the threshold before Frank has a reason to come. */
  holdS: number;
  /** Seconds in a row back on the near side that take the reason away. */
  recoverS: number;
  /** A round's first seconds do not count: the instructions are still in the smoothing. */
  settleS: number;
  /** Times Frank may ask in one session. */
  maxOffers: number;
  /** Least seconds between two questions. */
  gapS: number;
  /** Share of the round, and of its last `tailS`, that has to be clean. */
  cleanShare: number;
  tailS: number;
  /** Clean seconds of rest a threshold needs. */
  restS: number;
  /** Where in the rest's values the threshold sits, counted from the near side. */
  restShare: number;
  /** A silence longer than this starts the counting again: nobody knows what happened. */
  holeS: number;
}

/**
 * Tuned on simulated sessions (`moment.replay.test.ts`): rare for a person whose signal
 * stays as it was at rest, likely when it leaves and does not come back.
 */
export const MOMENT_RULES: MomentRules = {
  holdS: 30,
  recoverS: 10,
  settleS: 10,
  maxOffers: 2,
  gapS: 240,
  cleanShare: 0.5,
  tailS: 15,
  restS: 20,
  restShare: 0.9,
  holeS: 3,
};

/** What the wait listens to, with the engine's own smoothing: slow, so a blink is nothing. */
export const MOMENT_SIGNAL = "theta_beta" as const;

/**
 * The engine's config for listening during the games. The engine wants a threshold to
 * start; this one is never compared with anything: the rule holds the person's own, which
 * is not known until the first rest is over.
 */
export const LISTEN_CONFIG: NeurofeedbackConfig =
  neurofeedbackConfigSchema.parse({
    signal: MOMENT_SIGNAL,
    feedback: "ribbons",
    duration_s: 1800,
    baseline_s: 0,
    smoothing_s: 5,
    threshold: { mode: "fixed", value: 1 },
  });

/** One update of the engine, as far as this rule reads it. */
export interface MomentSample {
  /** Seconds on the signal's own clock (`sampleEnd / SFREQ`). */
  at: number;
  /** The smoothed value; null before the first clean window. */
  smoothed: number | null;
  /** The artefact gate closed on this window: it says nothing. */
  gated: boolean;
}

export type MomentEvent =
  | { type: "rest_started" }
  | { type: "rest_ended" }
  /** A game's round, or the session's measurement round, where Frank never comes. */
  | { type: "round_started"; measurement: boolean }
  /** The round is over; `next` says whether another game follows. */
  | { type: "round_ended"; next: boolean }
  | { type: "sample"; sample: MomentSample }
  | { type: "answered"; answer: MomentAnswer };

export type MomentAnswer = "yes" | "keep_playing";

export interface MomentState {
  phase: "idle" | "rest" | "round";
  /** The session's rests so far: smoothed values, and how long each was clean. */
  rest: number[];
  restCleanS: number;
  threshold: number | null;
  measurement: boolean;
  /** When the last sample came; null after a hole. */
  last: number | null;
  /** Seconds of this round heard, and heard clean. */
  heardS: number;
  cleanS: number;
  /** `[at, seconds, clean]` of the round's last stretch. */
  tail: [number, number, boolean][];
  /** Seconds in a row beyond the threshold, and back within it. */
  beyondS: number;
  withinS: number;
  /** There is a reason to come when this round ends. */
  due: boolean;
  offers: number;
  lastOffer: number | null;
  refused: boolean;
  /** Frank is asking, now. */
  asking: boolean;
}

/** A session's beginning. `refusedToday`: "keep playing" was already said today. */
export function momentStart(refusedToday = false): MomentState {
  return {
    phase: "idle",
    rest: [],
    restCleanS: 0,
    threshold: null,
    measurement: false,
    last: null,
    heardS: 0,
    cleanS: 0,
    tail: [],
    beyondS: 0,
    withinS: 0,
    due: false,
    offers: 0,
    lastOffer: null,
    refused: refusedToday,
    asking: false,
  };
}

/** The person's own threshold from their rests, or null when too little of them is clean. */
export function restThreshold(
  values: readonly number[],
  cleanS: number,
  direction: "up" | "down",
  rules: MomentRules = MOMENT_RULES
): number | null {
  if (values.length === 0 || cleanS < rules.restS) return null;
  return quantile(
    values,
    direction === "down" ? rules.restShare : 1 - rules.restShare
  );
}

/**
 * The next state after `event`. `direction` is the signal's: `down` for theta over beta,
 * where the far side of the threshold is above it.
 */
export function momentStep(
  state: MomentState,
  event: MomentEvent,
  direction: "up" | "down" = "down",
  rules: MomentRules = MOMENT_RULES
): MomentState {
  switch (event.type) {
    case "rest_started":
      return { ...state, phase: "rest", last: null, asking: false };
    case "rest_ended":
      return {
        ...state,
        phase: "idle",
        last: null,
        // a later rest adds to the first; one that was not clean changes nothing
        threshold:
          restThreshold(state.rest, state.restCleanS, direction, rules) ??
          state.threshold,
      };
    case "round_started":
      return {
        ...state,
        phase: "round",
        measurement: event.measurement,
        last: null,
        heardS: 0,
        cleanS: 0,
        tail: [],
        beyondS: 0,
        withinS: 0,
        due: false,
        asking: false,
      };
    case "round_ended": {
      const now = state.tail.at(-1)?.[0] ?? null;
      const ask =
        event.next &&
        !state.asking &&
        now !== null &&
        mayAsk(state, now, rules);
      return {
        ...state,
        phase: "idle",
        last: null,
        due: false,
        asking: ask,
        offers: state.offers + (ask ? 1 : 0),
        lastOffer: ask ? now : state.lastOffer,
      };
    }
    case "answered":
      return {
        ...state,
        asking: false,
        refused: state.refused || event.answer === "keep_playing",
      };
    case "sample":
      return listen(state, event.sample, direction, rules);
  }
}

function mayAsk(state: MomentState, now: number, rules: MomentRules): boolean {
  if (state.phase !== "round" || state.measurement || !state.due) return false;
  if (state.refused || state.offers >= rules.maxOffers) return false;
  if (state.lastOffer !== null && now - state.lastOffer < rules.gapS)
    return false;
  const tail = state.tail.reduce((sum, [, s]) => sum + s, 0);
  const clean = state.tail.reduce((sum, [, s, ok]) => sum + (ok ? s : 0), 0);
  return (
    state.cleanS >= rules.cleanShare * state.heardS &&
    clean >= rules.cleanShare * tail
  );
}

function listen(
  state: MomentState,
  sample: MomentSample,
  direction: "up" | "down",
  rules: MomentRules
): MomentState {
  if (state.phase === "idle") return state;
  const { at, smoothed, gated } = sample;
  const dt = state.last === null ? 0 : at - state.last;
  if (dt < 0 || dt > rules.holeS)
    return { ...state, last: at, beyondS: 0, withinS: 0 };
  const clean = !gated && smoothed !== null;
  if (state.phase === "rest")
    return clean
      ? {
          ...state,
          last: at,
          rest: [...state.rest, smoothed],
          restCleanS: state.restCleanS + dt,
        }
      : { ...state, last: at };
  const heardS = state.heardS + dt;
  const next: MomentState = {
    ...state,
    last: at,
    heardS,
    cleanS: state.cleanS + (clean ? dt : 0),
    tail: [
      ...state.tail.filter(([t]) => at - t < rules.tailS),
      [at, dt, clean] as [number, number, boolean],
    ],
  };
  // a dirty window says nothing, either way: the counts wait
  if (!clean || state.threshold === null || heardS < rules.settleS) return next;
  const beyond =
    direction === "down"
      ? smoothed > state.threshold
      : smoothed < state.threshold;
  next.beyondS = beyond ? state.beyondS + dt : 0;
  next.withinS = beyond ? 0 : state.withinS + dt;
  if (next.beyondS >= rules.holdS) next.due = true;
  else if (next.withinS >= rules.recoverS) next.due = false;
  return next;
}

// ---- the clearing ---------------------------------------------------------

/** The longest the pause lasts, in seconds. */
export const CLEARING_S = 120;

/** How the clearing decides that the point has settled. */
export const SETTLE = { level: 0.9, holdS: 15 } as const;

/**
 * The engine's config in the clearing: the person's threshold, no baseline, two minutes.
 * The level takes `ramp_s` to cross, which is what makes the point walk and not jump.
 */
export function clearingConfig(threshold: number): NeurofeedbackConfig {
  return neurofeedbackConfigSchema.parse({
    signal: MOMENT_SIGNAL,
    feedback: "ribbons",
    duration_s: CLEARING_S,
    baseline_s: 0,
    smoothing_s: 2,
    ramp_s: 14,
    threshold: { mode: "fixed", value: threshold },
  });
}

/** Seconds in a row at the clearing, after one more update; settled at `SETTLE.holdS`. */
export function settledFor(before: number, level: number, dt: number): number {
  return level >= SETTLE.level ? before + dt : 0;
}

/** How the pause ended. `left`: the person went back to the game; that is a fine end. */
export type ClearingEnd = "settled" | "duration" | "left";

// ---- "not again today" ----------------------------------------------------

const REFUSED_KEY = "bt:moment:not-today";

type Store = Pick<Storage, "getItem" | "setItem">;

/** The day on the person's own calendar, `YYYY-MM-DD`. */
function today(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Whether this person said "keep playing" today, on this device. */
export function refusedToday(
  person: string,
  store: Store | undefined,
  now = new Date()
): boolean {
  try {
    return store?.getItem(`${REFUSED_KEY}:${person}`) === today(now);
  } catch {
    return false; // storage may be closed (private windows): the session still remembers
  }
}

/** Remember it until midnight. */
export function rememberRefusal(
  person: string,
  store: Store | undefined,
  now = new Date()
): void {
  try {
    store?.setItem(`${REFUSED_KEY}:${person}`, today(now));
  } catch {
    // the session's own state has it
  }
}
