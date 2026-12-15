/**
 * The host <-> exercise wire protocol (backend decision V5-0003, SDK version 1).
 *
 * An exercise is a static web app mounted in a sandboxed iframe on its own origin; the
 * two sides speak only `postMessage`. This file is the contract both halves share: the
 * exercise SDK (`@braintrails/exercise-sdk`) ships a copy of it, so it imports nothing
 * from the app.
 *
 * Clock: both sides read `performance.timeOrigin + performance.now()` (epoch
 * milliseconds, sub-millisecond resolution). The exercise sends `clock_ping` with its
 * own time, the host answers `clock_pong` with its time; the exercise keeps the offset
 * from the exchange with the shortest round trip (NTP's rule: the least queuing is the
 * least error) and stamps every event on the host's clock. The host checks nothing it
 * cannot: it clamps events into the round's window and drops what does not parse.
 */

export const SDK_VERSION = 1;

/** Every message carries this tag, so stray `postMessage` traffic is ignored. */
export const CHANNEL = "braintrails.exercise";

export type HostToExercise =
  | {
      type: "init";
      sdk: number;
      locale: string;
      level: number;
      seed: number;
      round_s: number;
      reduced_motion: boolean;
      /** The host's clock when it sent this, for a first offset before any ping. */
      host_ms: number;
      /**
       * The ground the exercise draws on: `light` (warm paper) in the training app,
       * `dark` (flat black) in a session with a headband, as every EEG task. Optional:
       * an exercise built before it defaults to light.
       */
      appearance?: "light" | "dark";
      /** False mutes the exercise's own sounds. Optional, default true. */
      sound?: boolean;
      /**
       * False silences the spoken instructions (captions stay, "Hear it again" is not
       * offered). Optional, default true.
       */
      voice?: boolean;
      /** The person's text size: 1, 1.15 or 1.3. Optional, default 1. */
      text_scale?: number;
      /**
       * The person's earlier rounds of this exercise, oldest first, as the exercise
       * recorded them (its `round_result` records): a threshold game draws its stamps,
       * records and charts from them. Optional within SDK 1; absent (or no rounds yet)
       * is an empty history. Only the person's own results, never who they are.
       */
      history?: Array<Record<string, number | string | boolean>>;
      /**
       * What the button after a round says when the host has something next for the
       * person ("Avanti: Il pranzo per dodici"). Optional; absent, the exercise says its
       * own way back.
       */
      next?: string;
    }
  | { type: "clock_pong"; id: number; exercise_ms: number; host_ms: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "abort" }
  | { type: "frank"; line_key: string };

export interface TrialEvent {
  /** On the host's clock (epoch ms), as the SDK converted it. */
  t_host_ms: number;
  type: string;
  /** The manifest's declared fields for this type; numbers, strings, booleans. */
  payload: Record<string, number | string | boolean>;
}

export type ExerciseToHost =
  | { type: "ready"; sdk: number }
  | { type: "clock_ping"; id: number; exercise_ms: number }
  | { type: "event"; event: TrialEvent }
  | { type: "need_help" }
  /**
   * The scored round begins: the title, instruction, demonstration and practice that
   * come before it are over. The host's deadline counts from here (`round_s` plus a
   * grace); before it, the person takes the teaching at their own pace.
   */
  | { type: "round_start"; round: number }
  | { type: "round_end"; round: number }
  | {
      type: "end";
      summary: Record<string, number | string | boolean>;
      /** The level the staircase ended on; the host keeps it for the person. */
      next_level: number;
    };

export interface Envelope<M> {
  channel: typeof CHANNEL;
  message: M;
}

export function envelope<M>(message: M): Envelope<M> {
  return { channel: CHANNEL, message };
}

const EXERCISE_TYPES = new Set([
  "ready",
  "clock_ping",
  "event",
  "need_help",
  "round_start",
  "round_end",
  "end",
]);

function isScalarRecord(
  value: unknown
): value is Record<string, number | string | boolean> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  return Object.values(value).every(
    (v) =>
      (typeof v === "number" && Number.isFinite(v)) ||
      typeof v === "string" ||
      typeof v === "boolean"
  );
}

/**
 * The exercise's message inside `data`, or null for anything else.
 *
 * The host never trusts an exercise: shapes are checked field by field, numbers must
 * be finite, payloads flat. An exercise that sends garbage loses those events, nothing
 * more.
 */
export function parseExerciseMessage(data: unknown): ExerciseToHost | null {
  if (typeof data !== "object" || data === null) return null;
  const { channel, message } = data as { channel?: unknown; message?: unknown };
  if (channel !== CHANNEL || typeof message !== "object" || message === null)
    return null;
  const m = message as Record<string, unknown>;
  if (typeof m.type !== "string" || !EXERCISE_TYPES.has(m.type)) return null;
  const finite = (v: unknown): v is number =>
    typeof v === "number" && Number.isFinite(v);
  switch (m.type) {
    case "ready":
      return finite(m.sdk) ? { type: "ready", sdk: m.sdk } : null;
    case "clock_ping":
      return finite(m.id) && finite(m.exercise_ms)
        ? { type: "clock_ping", id: m.id, exercise_ms: m.exercise_ms }
        : null;
    case "event": {
      const e = m.event as Record<string, unknown> | undefined;
      if (!e || !finite(e.t_host_ms) || typeof e.type !== "string") return null;
      if (!/^[a-z][a-z0-9_]{1,39}$/.test(e.type)) return null;
      const payload = e.payload ?? {};
      if (!isScalarRecord(payload)) return null;
      return {
        type: "event",
        event: { t_host_ms: e.t_host_ms, type: e.type, payload },
      };
    }
    case "need_help":
      return { type: "need_help" };
    case "round_start":
      return finite(m.round) ? { type: "round_start", round: m.round } : null;
    case "round_end":
      return finite(m.round) ? { type: "round_end", round: m.round } : null;
    case "end":
      return finite(m.next_level) && isScalarRecord(m.summary ?? {})
        ? {
            type: "end",
            summary: (m.summary ?? {}) as Record<
              string,
              number | string | boolean
            >,
            next_level: Math.round(m.next_level),
          }
        : null;
    default:
      return null;
  }
}

/** One ping/pong exchange as the exercise sees it. */
export interface ClockSample {
  /** Exercise clock when the ping left. */
  sentMs: number;
  /** Host clock when the host answered. */
  hostMs: number;
  /** Exercise clock when the pong arrived. */
  receivedMs: number;
}

/**
 * Host clock minus exercise clock, from the sample with the shortest round trip.
 *
 * The host's reading is assumed to sit halfway through the round trip; the error is at
 * most half that round trip, which is why the shortest one wins. Null without samples.
 */
export function clockOffset(samples: readonly ClockSample[]): {
  offsetMs: number;
  roundTripMs: number;
} | null {
  let best: { offsetMs: number; roundTripMs: number } | null = null;
  for (const s of samples) {
    const roundTripMs = s.receivedMs - s.sentMs;
    if (roundTripMs < 0) continue;
    const offsetMs = s.hostMs - (s.sentMs + roundTripMs / 2);
    if (best === null || roundTripMs < best.roundTripMs)
      best = { offsetMs, roundTripMs };
  }
  return best;
}
