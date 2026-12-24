/**
 * The threshold games' rounds, kept for the person (backend V5-0003, amendment
 * 2026-12-15: `GET/POST /me/exercise-rounds`).
 *
 * Each picture-book game ends a round with a `round_result` marker carrying the round's
 * record as the game writes it in its own history. The host sends that record to the
 * backend and hands the game's earlier records back at `init.history`, so its stamps,
 * records and charts work in the app as in the APK; the trail reads the same rounds for
 * today's three games, the week's stamp card and each game's level and stars.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** One kept round (backend `RoundOut`). */
export interface ExerciseRound {
  slug: string;
  /** The game's own id for the round. */
  id: string;
  level: number;
  /** 1 to 5, against the level's bounds. */
  stars: number;
  /** ISO time the round ended. */
  at: string;
  /** The level's condition id (`larga`, `fine`, ...). */
  cond: string;
  /** The round's record in the game's unit (ms, objects, riders, degrees). */
  ms: number;
  right: number;
  total: number;
  trials?: number[] | null;
  /** One `0`/`1` per trial. */
  oks?: string | null;
  /**
   * The round's result in the game's own unit as its manifest names it (the
   * `round_result` marker's `threshold`). `ms` is each game's lower-is-better record and
   * is not that unit for every game, so this is what the clinic's charts draw; a round
   * without it has a date, a level and stars, but no value.
   */
  threshold?: number | null;
}

/** What `POST /me/exercise-rounds/{slug}` takes. */
export type RoundIn = Omit<ExerciseRound, "slug">;

/** An `init.history` entry: the game's own record shape (`trials` as the games write it). */
export type HistoryEntry = Record<string, number | string | boolean>;

export const ROUNDS_QUERY_KEY = ["me", "exercise-rounds"] as const;

/** The person's latest rounds of every game, oldest first. */
export function useExerciseRounds(enabled = true) {
  return useQuery({
    queryKey: ROUNDS_QUERY_KEY,
    queryFn: () => api.get<ExerciseRound[]>("me/exercise-rounds"),
    staleTime: 30_000,
    enabled,
  });
}

/** One game's rounds, for its `init.history` (oldest first). */
export function fetchRounds(slug: string): Promise<ExerciseRound[]> {
  return api.get<ExerciseRound[]>(
    `me/exercise-rounds?slug=${encodeURIComponent(slug)}`
  );
}

function num(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/**
 * The round a `round_result` marker's payload records, or null when it is not one the
 * game could have written (the backend would refuse it anyway). `trials` arrives as the
 * games keep it, a comma-separated string, and leaves as numbers. The marker's own
 * `threshold` goes with it: it is the value a clinic reads for a game played on its own.
 * The phone app's `roundFromMarker` is the same.
 */
export function roundFromMarker(
  payload: Record<string, unknown>
): RoundIn | null {
  const id = payload.id;
  const cond = payload.cond;
  const at = payload.at;
  const level = num(payload.level);
  const stars = num(payload.stars);
  const ms = num(payload.ms);
  const right = num(payload.right);
  const total = num(payload.total);
  if (
    typeof id !== "string" ||
    !id ||
    typeof cond !== "string" ||
    typeof at !== "string" ||
    Number.isNaN(Date.parse(at)) ||
    level === null ||
    stars === null ||
    ms === null ||
    right === null ||
    total === null
  )
    return null;
  const round: RoundIn = {
    id,
    cond,
    at: new Date(at).toISOString(),
    level: Math.round(level),
    stars: Math.round(stars),
    ms,
    right: Math.round(right),
    total: Math.round(total),
  };
  const trials =
    typeof payload.trials === "string"
      ? payload.trials.split(",").map(Number)
      : null;
  const oks = typeof payload.oks === "string" ? payload.oks : null;
  if (
    trials &&
    oks &&
    trials.length > 1 &&
    trials.length === oks.length &&
    trials.every((v) => Number.isFinite(v) && v > 0)
  ) {
    round.trials = trials;
    round.oks = oks;
  }
  const threshold = num(payload.threshold);
  // the backend takes it above 0 and below 100000; anything else is left out
  if (threshold !== null && threshold > 0 && threshold < 100000)
    round.threshold = threshold;
  return round;
}

/**
 * The rounds a game is handed back at `init`: the fields the APK's launcher sent (its
 * `rounds` message), `trials` joined as the games keep it.
 */
export function historyOf(rounds: readonly ExerciseRound[]): HistoryEntry[] {
  return rounds.map((r) => {
    const entry: HistoryEntry = {
      id: r.id,
      cond: r.cond,
      ms: r.ms,
      right: r.right,
      total: r.total,
      at: r.at,
      level: r.level,
      stars: r.stars,
    };
    if (r.trials && r.oks) {
      entry.trials = r.trials.join(",");
      entry.oks = r.oks;
    }
    return entry;
  });
}
