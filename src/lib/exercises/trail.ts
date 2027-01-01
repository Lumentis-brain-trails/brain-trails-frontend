/**
 * The trail around the picture-book games, as the APK 0.2 launcher drew it
 * (`docs/apk-0.2/launcher.html` in the exercises repository; Alessio, 2026-12-15: the
 * games and their trail are the form of the games).
 *
 * Everything here is read from the person's rounds (`rounds.ts`), as the launcher read
 * its own: each game's level and stars, today's three games, and the week's stamp card.
 * Pure, so the rules can be tested without a page; the numbers are the launcher's.
 */
import type { ExerciseRound } from "./rounds";

/** The most levels a game has; a round earning `PASS_STARS` stars opens the next one. */
export const LEVELS = 7;

/** How many levels a game has: the lunch's are its guest list, and it has five. */
export function levelsOf(slug: string): number {
  return slug === "pranzo" ? 5 : LEVELS;
}
export const PASS_STARS = 3;
/** The week's goal: days with a stamp. */
export const WEEK_DAYS = 4;
/** Games a day; a day where this many different games were played gets the golden stamp. */
export const PER_DAY = 3;
/** How far back the past weeks go. */
export const MAX_WEEKS_BACK = 26;

/** The trail's stops in order: the game and its stage (1 to 5). */
export const TRAIL: ReadonlyArray<{ slug: string; stage: number }> = [
  { slug: "attraversamento", stage: 1 },
  { slug: "rotonda-amici", stage: 1 },
  { slug: "banco-del-mercato", stage: 2 },
  { slug: "cucina", stage: 3 },
  { slug: "pranzo", stage: 4 },
  { slug: "montaggio", stage: 5 },
];

/** The trail's order for any set of slugs: its own stops first, any other game after. */
export function trailOrder<T extends { slug: string }>(
  cards: readonly T[]
): T[] {
  const rank = (slug: string) => {
    const i = TRAIL.findIndex((s) => s.slug === slug);
    return i < 0 ? TRAIL.length : i;
  };
  return [...cards].sort(
    (a, b) => rank(a.slug) - rank(b.slug) || a.slug.localeCompare(b.slug)
  );
}

/** A stop's stage, or null for a game the trail does not place. */
export function stageOf(slug: string): number | null {
  return TRAIL.find((s) => s.slug === slug)?.stage ?? null;
}

/** The day a time falls on, in the reader's calendar. */
function dayKey(time: Date | string): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * The level the person is on in a game and the best stars there: the first open level
 * not yet passed (a level is open when it is the first, was played, or the one below
 * earned `PASS_STARS`), else the last open one.
 */
export function levelOf(
  rounds: readonly ExerciseRound[],
  slug: string
): { level: number; stars: number; played: boolean } {
  const mine = rounds.filter((r) => r.slug === slug);
  const best = (lv: number) =>
    mine.reduce((m, r) => (r.level === lv ? Math.max(m, r.stars) : m), 0);
  const isOpen = (lv: number) =>
    lv === 1 || mine.some((r) => r.level === lv) || best(lv - 1) >= PASS_STARS;
  let last = 1;
  for (let lv = 1; lv <= levelsOf(slug); lv++) {
    if (!isOpen(lv)) continue;
    last = lv;
    if (best(lv) < PASS_STARS)
      return { level: lv, stars: best(lv), played: mine.length > 0 };
  }
  return { level: last, stars: best(last), played: mine.length > 0 };
}

/**
 * Where the person stands in a game, for its tile: the level the server keeps for it
 * (`GET /me/exercise-levels`), which is the one their next session starts at, with the
 * best stars of their own rounds there. A game played only inside sessions leaves no
 * round of its own and is still played; a game with no kept level falls back on the
 * rounds (`levelOf`, the launcher's rule, which reads level 1 for somebody whose rounds
 * all sit higher because a session took them there). Twin of the phone app's
 * `standingOf`. Whatever says where a person stands in a game goes through this, never
 * through `levelOf` alone.
 */
export function standingOf(
  rounds: readonly ExerciseRound[],
  kept: readonly { slug: string; level: number }[],
  slug: string
): { level: number; stars: number; played: boolean } {
  const stored = kept.find((k) => k.slug === slug)?.level;
  if (stored === undefined) return levelOf(rounds, slug);
  const level = Math.min(levelsOf(slug), Math.max(1, stored));
  const stars = rounds.reduce(
    (m, r) => (r.slug === slug && r.level === level ? Math.max(m, r.stars) : m),
    0
  );
  return { level, stars, played: true };
}

/**
 * Today's three games: the ones left alone the longest before today, in the trail's
 * order; which of them were played today, and the next one still to play.
 */
export function todayPlan(
  slugs: readonly string[],
  rounds: readonly ExerciseRound[],
  now: Date
): { games: string[]; done: string[]; next: string | null } {
  const today = dayKey(now);
  const last: Record<string, number> = {};
  for (const r of rounds)
    if (dayKey(r.at) !== today) last[r.slug] = Date.parse(r.at);
  const games = slugs
    .map((slug, i) => ({ slug, i, t: last[slug] ?? 0 }))
    .sort((x, y) => x.t - y.t || x.i - y.i)
    .slice(0, PER_DAY)
    .sort((x, y) => x.i - y.i)
    .map((x) => x.slug);
  const played = new Set(
    rounds.filter((r) => dayKey(r.at) === today).map((r) => r.slug)
  );
  return {
    games,
    done: games.filter((g) => played.has(g)),
    next: games.find((g) => !played.has(g)) ?? null,
  };
}

export interface Day {
  played: boolean;
  /** `PER_DAY` different games that day. */
  gold: boolean;
}

export interface Week {
  /** Monday first. */
  days: Day[];
  /** Today's index in `days`; -1 for a past week. */
  today: number;
  /** Days with a stamp. */
  played: number;
  /** The week's Monday, at local midnight. */
  monday: Date;
}

/** The week `back` weeks before this one (0: this week), Monday first. */
export function weekOf(
  rounds: readonly ExerciseRound[],
  now: Date,
  back = 0
): Week {
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const today = (d0.getDay() + 6) % 7;
  const monday = new Date(d0);
  monday.setDate(d0.getDate() - today - 7 * back);
  const games = Array.from({ length: 7 }, () => new Set<string>());
  for (const r of rounds) {
    const d = new Date(r.at);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const i = Math.round((day.getTime() - monday.getTime()) / 86_400_000);
    if (i >= 0 && i < 7) games[i].add(r.slug);
  }
  const days = games.map((g) => ({
    played: g.size > 0,
    gold: g.size >= PER_DAY,
  }));
  return {
    days,
    today: back ? -1 : today,
    played: days.filter((d) => d.played).length,
    monday,
  };
}

/** How many past weeks the card can show: back to the first round, at most 26. */
export function weeksBack(rounds: readonly ExerciseRound[], now: Date): number {
  if (rounds.length === 0) return 0;
  const first = new Date(
    Math.min(...rounds.map((r) => Date.parse(r.at)).filter(Number.isFinite))
  );
  const start = weekOf([], now).monday;
  const firstDay = new Date(
    first.getFullYear(),
    first.getMonth(),
    first.getDate()
  );
  const weeks = Math.ceil(
    (start.getTime() - firstDay.getTime()) / (7 * 86_400_000)
  );
  return Math.min(MAX_WEEKS_BACK, Math.max(0, weeks));
}

/**
 * What the card says under this week: nothing yet, the goal reached, or how many days
 * are still needed and whether they still fit before Sunday.
 */
export function weekStatus(
  week: Week
):
  | { kind: "none" }
  | { kind: "reached"; days: number }
  | { kind: "some"; days: number; missing: number | null } {
  const n = week.played;
  if (n === 0) return { kind: "none" };
  if (n >= WEEK_DAYS) return { kind: "reached", days: n };
  const missing = WEEK_DAYS - n;
  const todayPlayed = week.today >= 0 && week.days[week.today].played;
  const left = 6 - week.today + (todayPlayed ? 0 : 1);
  return { kind: "some", days: n, missing: missing <= left ? missing : null };
}
