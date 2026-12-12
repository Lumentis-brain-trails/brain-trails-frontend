/**
 * The exercises' catalogue as a person sees it (backend V5-0003): what there is to play,
 * where they stand on each, and the one exercise suggested today.
 *
 * Shapes mirror backend `ExerciseCard` and `LevelOut` (`app/routers/exercises.py`); they
 * live here until `api-types.ts` is regenerated with them.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** One exercise as a list shows it: its latest published version and what it trains. */
export interface ExerciseCard {
  slug: string;
  version: string;
  /** Locale -> text, as the manifest declares it. */
  title: Record<string, string>;
  summary: Record<string, string>;
  paradigm: string;
  domains: string[];
  eeg_ready: boolean;
  sensory: Record<string, unknown>;
  /** Null where this environment serves no exercise files yet. */
  base_url: string | null;
  entry: string;
  /** The exercise's own picture, a path under `base_url`; none for an older package. */
  cover?: string | null;
}

/** Where a card's cover is, or null when it has none or cannot be served here. */
export function coverUrl(
  card: Pick<ExerciseCard, "base_url" | "cover">
): string | null {
  if (!card.base_url || !card.cover) return null;
  try {
    return new URL(card.cover, card.base_url).toString();
  } catch {
    return null;
  }
}

/** The caller's stored level on one exercise (set at the end of every round). */
export interface ExerciseLevel {
  slug: string;
  level: number;
}

export const EXERCISES_QUERY_KEY = ["exercises"] as const;
export const LEVELS_QUERY_KEY = ["me", "exercise-levels"] as const;

/** Every exercise with a published version, by slug. */
export function useExercises(enabled = true) {
  return useQuery({
    queryKey: EXERCISES_QUERY_KEY,
    queryFn: () => api.get<ExerciseCard[]>("exercises"),
    staleTime: 5 * 60_000,
    enabled,
  });
}

/** The exercises the caller has played at least once, with the level they are on. */
export function useExerciseLevels(enabled = true) {
  return useQuery({
    queryKey: LEVELS_QUERY_KEY,
    queryFn: () => api.get<ExerciseLevel[]>("me/exercise-levels"),
    staleTime: 60_000,
    enabled,
  });
}

/**
 * A manifest's text in the reader's language: the exact locale, then its language
 * (`it` for `it-CH`), then English, then whatever there is. Empty when the map is.
 */
export function localized(
  texts: Record<string, string> | null | undefined,
  locale: string
): string {
  if (!texts) return "";
  const language = locale.split("-")[0];
  return (
    texts[locale] ??
    texts[language] ??
    texts.en ??
    Object.values(texts)[0] ??
    ""
  );
}

const DAY_MS = 24 * 3600 * 1000;

/**
 * Today's suggestion for a Free person: one exercise, picked simply (no program, no
 * model; Free has no plan, decision of 2026-12-07).
 *
 * The rule: an exercise never played comes first (the first one by slug), so a new
 * person meets the whole catalogue in a few days; once all have been played, the
 * suggestion rotates through the catalogue one step a day (days since the epoch, in the
 * reader's local calendar, modulo the catalogue's size). The backend keeps no "last
 * played" date on a level, so "least recently played" is not available here; the
 * rotation gives the same spread without it. Stable over a day: the same exercise all
 * day long, whatever the reload. Null on an empty catalogue or none playable here.
 */
export function suggestionFor(
  cards: readonly ExerciseCard[],
  levels: readonly ExerciseLevel[],
  today: Date
): ExerciseCard | null {
  const playable = [...cards]
    .filter((c) => c.base_url !== null)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  if (playable.length === 0) return null;
  const played = new Set(levels.map((l) => l.slug));
  const fresh = playable.find((c) => !played.has(c.slug));
  if (fresh) return fresh;
  const localMidnight = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const day = Math.floor(localMidnight / DAY_MS);
  return playable[day % playable.length];
}

/**
 * Where an exercise is played: the app's page, or the client shell's for someone's
 * patient. `version` pins the round to the one a program named; `level` starts it on a
 * carer's target instead of the person's own level.
 */
export function exerciseHref(
  base: "/exercises" | "/my/exercises",
  slug: string,
  { version, level }: { version?: string | null; level?: number | null } = {}
): string {
  const params = new URLSearchParams();
  if (version) params.set("v", version);
  if (level !== null && level !== undefined) params.set("level", String(level));
  const query = params.toString();
  return `${base}/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`;
}

/** `?level=` read back: a whole number from 1 to 100, anything else ignored. */
export function levelParam(raw: string | null): number | null {
  if (raw === null || !/^\d{1,3}$/.test(raw)) return null;
  const level = Number(raw);
  return level >= 1 && level <= 100 ? level : null;
}
