/**
 * The host side of an exercise round, without React (plan V5 B2, backend V5-0003).
 *
 * `ExerciseSession` turns the exercise's messages into what the runner understands:
 * clock pongs, markers on the host's clock, the level to keep at the end. It is pure
 * so it can be tested without an iframe; `ExerciseTask` wires it to `postMessage`.
 */

import type { MarkerDraft } from "@/lib/protocol/marker";
import {
  type ExerciseToHost,
  type HostToExercise,
  SDK_VERSION,
  parseExerciseMessage,
} from "./protocol";

/** What the catalogue tells the host about the pinned version (`GET /exercises/{slug}/{version}`). */
export interface ExerciseDetail {
  slug: string;
  version: string;
  state: string;
  base_url: string | null;
  entry: string;
  level: number;
  manifest: {
    difficulty: { min: number; max: number };
    trial_events: { type: string }[];
    round: { min_s: number; max_s: number };
    /**
     * The part of its frame the exercise keeps empty for Frank, as fractions of the
     * frame; null or absent when it reserves none. The host's own control stands there.
     */
    frank_area?: { x: number; y: number; w: number; h: number } | null;
  };
}

export interface HostClock {
  /** Epoch ms on the host: `performance.timeOrigin + performance.now()`. */
  nowEpochMs(): number;
  /** The same instant on `performance.now()`'s axis, which the runner stamps with. */
  toPerformanceMs(epochMs: number): number;
}

export const browserClock: HostClock = {
  nowEpochMs: () => performance.timeOrigin + performance.now(),
  toPerformanceMs: (epochMs) => epochMs - performance.timeOrigin,
};

/**
 * Payload keys the runner owns: an exercise cannot set them, so it cannot relabel its
 * events' family (`kind`), move them on the clock or claim another step's provenance.
 */
/**
 * Keys of a step's summary that are the host's to write: which exercise ran, the level
 * it ended on, and how the step ended. An exercise's own summary never carries them.
 */
const HOST_SUMMARY = new Set([
  "exercise",
  "level",
  "left",
  "timed_out",
  "unavailable",
  "events",
  "dropped",
]);

/** An exercise's summary without the keys only the host may write. */
function ownSummary<V>(summary: Record<string, V>): Record<string, V> {
  return Object.fromEntries(
    Object.entries(summary).filter(([key]) => !HOST_SUMMARY.has(key))
  );
}

const RESERVED = new Set([
  "kind",
  "t_monotonic_ms",
  "t_run_ms",
  "t_session_estimated",
  "step_id",
  "task_kind",
  "phase",
  "protocol_id",
  "protocol_version",
  "block_id",
  "block_kind",
  "exercise",
  "timing_source",
]);

/** How far outside the round an event may claim to be before it is dropped. */
const SLACK_MS = 2000;

export type Effect =
  | { kind: "send"; message: HostToExercise }
  | { kind: "marker"; draft: MarkerDraft; atHostMs: number }
  | { kind: "help" }
  | { kind: "round_start" }
  | { kind: "round_end" }
  | { kind: "end"; summary: Record<string, unknown>; level: number }
  | { kind: "incompatible"; sdk: number };

/** The coarse marker family of an exercise event, from its type's name. */
export function markerKind(type: string): MarkerDraft["kind"] {
  if (type === "response") return "response";
  if (type === "outcome") return "outcome";
  if (type.endsWith("_start") || type.endsWith("_end")) return "stage";
  return "stimulus";
}

export class ExerciseSession {
  private readonly declared: Set<string>;
  private startedEpochMs: number | null = null;
  private dropped = 0;
  private events = 0;
  private ended = false;

  constructor(
    private readonly detail: ExerciseDetail,
    private readonly round: {
      seconds: number;
      level: number;
      seed: number;
      locale: string;
      reducedMotion: boolean;
      /** The ground: light in the training app, dark (black) in a session with a headband. */
      appearance?: "light" | "dark";
      sound?: boolean;
      /** The person's text size: 1, 1.15 or 1.3 (`GAME_TEXT_SCALE`). */
      textScale?: number;
      /** The person's earlier rounds, handed to the exercise at `init` (`rounds.ts`). */
      history?: Array<Record<string, number | string | boolean>>;
      /** The button after a round, when the host opens something next (`init.next`). */
      next?: string;
    },
    private readonly clock: HostClock = browserClock
  ) {
    this.declared = new Set(detail.manifest.trial_events.map((e) => e.type));
  }

  /** The level the round starts at, inside the manifest's range. */
  static clampLevel(detail: ExerciseDetail, level: number): number {
    const { min, max } = detail.manifest.difficulty;
    return Math.max(min, Math.min(max, Math.round(level)));
  }

  /** Counts for the step's summary: events kept and dropped. */
  get counts(): { events: number; dropped: number } {
    return { events: this.events, dropped: this.dropped };
  }

  /** React to one `message` event's data; returns what the host must do. */
  receive(data: unknown): Effect[] {
    const message = parseExerciseMessage(data);
    if (message === null || this.ended) return [];
    return this.handle(message);
  }

  private handle(message: ExerciseToHost): Effect[] {
    switch (message.type) {
      case "ready": {
        if (message.sdk !== SDK_VERSION)
          return [{ kind: "incompatible", sdk: message.sdk }];
        this.startedEpochMs = this.clock.nowEpochMs();
        return [
          {
            kind: "send",
            message: {
              type: "init",
              sdk: SDK_VERSION,
              locale: this.round.locale,
              level: ExerciseSession.clampLevel(this.detail, this.round.level),
              seed: this.round.seed,
              round_s: this.round.seconds,
              reduced_motion: this.round.reducedMotion,
              host_ms: this.startedEpochMs,
              appearance: this.round.appearance ?? "dark",
              sound: this.round.sound ?? true,
              ...(this.round.textScale
                ? { text_scale: this.round.textScale }
                : {}),
              ...(this.round.history ? { history: this.round.history } : {}),
              ...(this.round.next ? { next: this.round.next } : {}),
            },
          },
        ];
      }
      case "clock_ping":
        return [
          {
            kind: "send",
            message: {
              type: "clock_pong",
              id: message.id,
              exercise_ms: message.exercise_ms,
              host_ms: this.clock.nowEpochMs(),
            },
          },
        ];
      case "event": {
        const { event } = message;
        const now = this.clock.nowEpochMs();
        const start = this.startedEpochMs;
        const inRound =
          start !== null &&
          event.t_host_ms >= start - SLACK_MS &&
          event.t_host_ms <= now + SLACK_MS;
        if (!inRound || !this.declared.has(event.type)) {
          this.dropped += 1;
          return [];
        }
        this.events += 1;
        return [
          {
            kind: "marker",
            draft: {
              label: event.type,
              kind: markerKind(event.type),
              meta: {
                ...Object.fromEntries(
                  Object.entries(event.payload).filter(
                    ([key]) => !RESERVED.has(key)
                  )
                ),
                exercise: `${this.detail.slug}@${this.detail.version}`,
                timing_source: "ui",
              },
            },
            atHostMs: this.clock.toPerformanceMs(event.t_host_ms),
          },
        ];
      }
      case "need_help":
        return [{ kind: "help" }];
      case "round_start":
        return [{ kind: "round_start" }];
      case "round_end":
        return [{ kind: "round_end" }];
      case "end":
        this.ended = true;
        return [
          {
            kind: "end",
            summary: { ...ownSummary(message.summary), ...this.counts },
            level: ExerciseSession.clampLevel(this.detail, message.next_level),
          },
        ];
    }
  }
}
