/**
 * The person's own statistics (Pro and above): a session opened game by game, and
 * each game over the last week, month or year as one line.
 *
 * Two answers of the backend, read as they are:
 *
 * - `GET me/statistics?window=week|month|year`: the window's totals and, per game,
 *   its rounds oldest first, each with its level and its stars. A round's value is
 *   in the game's own unit, and a value at one level cannot be compared with a
 *   value at another: the page over time does not draw it. It draws the round's
 *   **step** (`stepOf`): the levels below it and its stars, one number that climbs
 *   as the person does, whatever the level.
 * - `GET me/sessions/{id}`: one session, a row per game, with the person's last
 *   value of that game at the same level before it (`previous`) and whether this
 *   one is their best at that level (`best`).
 *
 * Who has them is the backend's to say: Free is refused with 403 `tier_required`,
 * and a backend from before these pages answers 404. The entries to the pages follow
 * that answer (`statisticsDoor`), so nobody is shown a way that leads nowhere.
 *
 * This is the one place where the app shows numbers about the person, because they
 * asked for them. A comparison is put into words only when it is good news or no
 * news (`comparison`); otherwise the value stands alone.
 *
 * Twin of the phone app's `src/lib/statistics.ts`: a rule changed there is changed here.
 * The shapes are written by hand until `api-types.ts` is generated with them.
 */
import { useQuery } from "@tanstack/react-query";

import { ApiRequestError, api } from "@/lib/api";
import { isTierRequired } from "@/lib/entitlements";

export const WINDOWS = ["week", "month", "year"] as const;
export type StatWindow = (typeof WINDOWS)[number];

/** The window the page opens on, and the one the entries ask about. */
export const DEFAULT_WINDOW: StatWindow = "month";

/** Which way of a measure's scale is the stronger one. */
export type Direction = "lower" | "higher";

/** One round of a game inside the window. */
export interface StatPoint {
  /** ISO time the round ended. */
  at: string;
  /** In the game's own unit. */
  value: number;
  level: number;
  stars: number | null;
  right: number | null;
  total: number | null;
  /** Played on its own, outside a session. */
  solo: boolean;
  session_id: string | null;
}

export interface GameStatistics {
  /** The game's slug. */
  exercise: string;
  /** The cognitive area, as the backend names it (`attention`). */
  area: string;
  /** The measure's key: `game.<slug>.<what is measured>`. */
  key: string;
  unit: string | null;
  direction: Direction;
  /** The level the person is on now. */
  level: number | null;
  rounds: number;
  /** Oldest first; empty when the game was not played in the window. */
  points: StatPoint[];
  first: number | null;
  last: number | null;
  best: number | null;
}

export interface Statistics {
  window: StatWindow;
  since: string;
  until: string;
  days_played: number;
  sessions: number;
  rounds: number;
  minutes: number;
  games: GameStatistics[];
}

/** One game of a session that ended. */
export interface SessionGame {
  exercise: string;
  version: string;
  area: string;
  key: string;
  unit: string | null;
  direction: Direction;
  level: number | null;
  stars: number | null;
  right: number | null;
  total: number | null;
  value: number | null;
  /** The person's last value of this game at the same level before this session. */
  previous: number | null;
  /** This is their best ever at that level. */
  best: boolean;
}

export interface SessionDetail {
  id: string;
  started_at: string;
  ended_at: string | null;
  status: "done" | "aborted";
  minutes: number | null;
  headband: boolean;
  games: SessionGame[];
}

const worthRetrying = (count: number, error: Error) =>
  !(error instanceof ApiRequestError && error.status < 500) && count < 2;

export const STATISTICS_QUERY_KEY = ["me", "statistics"] as const;

/** 403 (Free) and 404 (an older backend) are answers here, not failures to retry. */
export function useStatistics(
  window: StatWindow = DEFAULT_WINDOW,
  enabled = true
) {
  return useQuery({
    queryKey: [...STATISTICS_QUERY_KEY, window],
    queryFn: () => api.get<Statistics>(`me/statistics?window=${window}`),
    enabled,
    staleTime: 60_000,
    retry: worthRetrying,
  });
}

/** One session that ended, game by game. */
export function useSessionDetail(id: string | undefined) {
  return useQuery({
    queryKey: ["me", "sessions", "one", id],
    queryFn: () =>
      api.get<SessionDetail>(`me/sessions/${encodeURIComponent(id ?? "")}`),
    enabled: Boolean(id),
    staleTime: 60_000,
    retry: worthRetrying,
  });
}

/**
 * Whether the ways to the statistics are shown. `open`: the backend answered with
 * them. `pro`: it refused because of the plan, so the way says what this is and
 * that it comes with Pro. `closed`: anything else (not asked yet, an older backend's
 * 404, a clinic that keeps them, no connection): no way is shown at all.
 */
export type StatisticsDoor = "open" | "pro" | "closed";

/**
 * A refusal is the latest word, also over an answer from before (a plan that ended,
 * with last month's numbers still kept on the device). A failure is not: with no
 * connection, or the backend at fault, what was known stays open.
 */
export function statisticsDoor(answer: {
  data?: unknown;
  error?: unknown;
}): StatisticsDoor {
  if (isTierRequired(answer.error)) return "pro";
  if (answer.error instanceof ApiRequestError && answer.error.status < 500)
    return "closed";
  return answer.data !== undefined ? "open" : "closed";
}

/**
 * The door, asked with the page's own first question: whoever then opens the page
 * finds the answer already there.
 */
export function useStatisticsDoor(enabled = true): StatisticsDoor {
  return statisticsDoor(useStatistics(DEFAULT_WINDOW, enabled));
}

// ---- reading a measure -----------------------------------------------------------

/**
 * What each of the six games measures, by the name its manifest gives it (the
 * clinic's pages have the words for the same names, `clinic.measure.*`).
 */
export const GAME_MEASURE: Record<string, string> = {
  attraversamento: "view_time_ms",
  "banco-del-mercato": "flash_ms",
  cucina: "objects_held",
  montaggio: "turn_deg",
  pranzo: "dish_time_ms",
  "rotonda-amici": "friends_followed",
};

const MEASURES = new Set(Object.values(GAME_MEASURE));

/** `game.cucina.objects_held` -> its game and the last part of the key. */
export function measureOf(key: string): {
  game: string | null;
  metric: string;
} {
  const parts = key.split(".");
  if (parts[0] === "game" && parts.length >= 3)
    return { game: parts[1], metric: parts.slice(2).join(".") };
  return { game: null, metric: parts[parts.length - 1] ?? "" };
}

/**
 * The name of what a key measures. The key's own last part when it is a measure the
 * app has words for (`game.cucina.objects_held`); else the measure of the game it
 * names (a key that ends in `threshold` says which game, not what); else the key's
 * last part as it is, which the page then words in general terms.
 */
export function metricOf(key: string): string {
  const { game, metric } = measureOf(key);
  if (MEASURES.has(metric)) return metric;
  return (game !== null ? GAME_MEASURE[game] : undefined) ?? metric;
}

/** Whether a measure is a time, told in milliseconds. */
export function isTime(key: string, unit: string | null | undefined): boolean {
  return unit === "ms" || (unit == null && metricOf(key).endsWith("_ms"));
}

/** Whether a measure is an angle, told in degrees. */
export function isAngle(key: string, unit: string | null | undefined): boolean {
  return unit === "deg" || (unit == null && metricOf(key).endsWith("_deg"));
}

/** Digits after the point, by what is measured: as many as the clinic's page prints. */
const DIGITS: Record<string, number> = {
  objects_held: 1,
  friends_followed: 1,
  turn_deg: 0,
};

/** How many digits after the point a value of this measure is written with. */
export function digitsOf(key: string, unit: string | null | undefined): number {
  const known = DIGITS[metricOf(key)];
  if (known !== undefined) return known;
  return isTime(key, unit) || isAngle(key, unit) ? 0 : 1;
}

/** A value as it is written: rounded to the digits its measure is shown with. */
export function shown(
  value: number,
  key: string,
  unit: string | null | undefined
): number {
  const scale = 10 ** digitsOf(key, unit);
  return Math.round(value * scale) / scale;
}

// ---- a session's row ---------------------------------------------------------------

/**
 * What may be said of a value against the one before. `best`: the person's best at
 * this level. `shorter`, `lower`, `more`: further the stronger way than last time
 * (`shorter` when the measure is a time). `same`: the same as last time.
 */
export type Comparison = "best" | "shorter" | "lower" | "more" | "same";

/**
 * The words chosen for a session's value, or null for none. Only good news and no
 * news are ever said: a value that is not further the stronger way than the last
 * one stands alone, with nothing beside it.
 *
 * Values are compared as they are written, so the words never say "shorter" beside
 * two numbers that read the same.
 */
export function comparison(
  game: Pick<
    SessionGame,
    "value" | "previous" | "best" | "direction" | "key" | "unit"
  >
): Comparison | null {
  if (typeof game.value !== "number" || !Number.isFinite(game.value))
    return null;
  if (game.best === true) return "best";
  if (typeof game.previous !== "number" || !Number.isFinite(game.previous))
    return null;
  const now = shown(game.value, game.key, game.unit);
  const before = shown(game.previous, game.key, game.unit);
  if (now === before) return "same";
  if (game.direction === "lower")
    return now < before
      ? isTime(game.key, game.unit)
        ? "shorter"
        : "lower"
      : null;
  return now > before ? "more" : null;
}

// ---- a game over time --------------------------------------------------------------

/** The steps one level holds: a round earns one to five stars. */
export const STEPS_PER_LEVEL = 5;

/**
 * The top of every chart's scale: the highest step the games' five levels can give.
 * One top for all six games, so that two charts can be read against each other.
 */
export const TOP_STEP = 5 * STEPS_PER_LEVEL;

/**
 * A round as one number, whatever its level: five steps for each level below it,
 * plus its stars at its own (`(level - 1) * 5 + stars`). Level 1 with one star is
 * step 1, level 4 with three stars is step 18, level 5 with five stars is step 25.
 *
 * Why: a game's own measure (a time, a count) says nothing across levels, because
 * another level is another task; a line of it had to break at every change. Level
 * and stars together climb as the person does, and higher is the stronger way for
 * every game, so one line can run through all of them.
 *
 * Stars count from 1 to 5; a round that carries none counts 1 (it was played at
 * that level, and nothing more is known). A level under 1 counts as the first.
 */
export function stepOf(
  level: number,
  stars: number | null | undefined
): number {
  const floor = Math.max(1, Math.round(level));
  const earned =
    typeof stars === "number" && Number.isFinite(stars)
      ? Math.min(STEPS_PER_LEVEL, Math.max(1, Math.round(stars)))
      : 1;
  return (floor - 1) * STEPS_PER_LEVEL + earned;
}

/** The level and the stars a step stands for: `stepOf` read backwards. */
export function levelAndStars(step: number): { level: number; stars: number } {
  const whole = Math.max(1, Math.round(step));
  const level = Math.floor((whole - 1) / STEPS_PER_LEVEL) + 1;
  return { level, stars: whole - (level - 1) * STEPS_PER_LEVEL };
}

/**
 * The rounds that can be drawn, oldest first: a time that is a time and a level
 * that is a number. The backend already sends them in order; a round out of place
 * is put back rather than drawn as a line that turns back on itself.
 */
export function drawable(points: readonly StatPoint[]): StatPoint[] {
  return points
    .filter(
      (point) =>
        !Number.isNaN(Date.parse(point.at)) &&
        typeof point.level === "number" &&
        Number.isFinite(point.level)
    )
    .map((point, index) => ({ point, index }))
    .sort(
      (a, b) =>
        Date.parse(a.point.at) - Date.parse(b.point.at) || a.index - b.index
    )
    .map(({ point }) => point);
}

/** One point of a game's line: when, and how high. */
export interface StepPoint {
  /** ISO time of the last round the point stands for. */
  at: string;
  step: number;
}

/** The day of `at`, in the device's own time, as a number. */
function dayOf(at: string): number {
  const day = new Date(at);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/** The Monday that begins the week of `at`, in the device's own time, as a number. */
function weekOf(at: string): number {
  const day = new Date(at);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day.getTime();
}

/** One point for each stretch of time: its highest step, standing at its last round. */
function bestOfEach(
  points: readonly StatPoint[],
  stretchOf: (at: string) => number
): StepPoint[] {
  const out: StepPoint[] = [];
  let stretch: number | null = null;
  for (const point of drawable(points)) {
    const step = stepOf(point.level, point.stars);
    const mine = stretchOf(point.at);
    const last = out[out.length - 1];
    if (last && stretch === mine) {
      last.at = point.at;
      last.step = Math.max(last.step, step);
    } else out.push({ at: point.at, step });
    stretch = mine;
  }
  return out;
}

/** One point for each day played: the day's highest step. */
export function byDay(points: readonly StatPoint[]): StepPoint[] {
  return bestOfEach(points, dayOf);
}

/**
 * One point for each week played (Monday to Sunday): the week's highest step. Day
 * by day a year is too many points to read; week by week it is a line.
 */
export function byWeek(points: readonly StatPoint[]): StepPoint[] {
  return bestOfEach(points, weekOf);
}

/** A game's line over a window: day by day for a week or a month, week by week for a year. */
export function linePoints(
  points: readonly StatPoint[],
  window: StatWindow
): StepPoint[] {
  return window === "year" ? byWeek(points) : byDay(points);
}

/** Where the person is now: the step of their newest round, if any. */
export function stepNow(points: readonly StatPoint[]): number | null {
  const all = drawable(points);
  const last = all[all.length - 1];
  return last ? stepOf(last.level, last.stars) : null;
}

/** The highest step of the window, if any round was played in it. */
export function highestStep(points: readonly StatPoint[]): number | null {
  const all = drawable(points);
  return all.length === 0
    ? null
    : Math.max(...all.map((point) => stepOf(point.level, point.stars)));
}

/**
 * The top of the charts' scale for a window: `TOP_STEP`, or, when a round stands
 * above it (a game that grew a sixth level), the first multiple of five that holds
 * the highest. It is worked out over every game at once: one scale for all.
 */
export function scaleTop(
  games: readonly Pick<GameStatistics, "points">[]
): number {
  const highest = Math.max(
    0,
    ...games.map((game) => highestStep(game.points) ?? 0)
  );
  return Math.max(
    TOP_STEP,
    Math.ceil(highest / STEPS_PER_LEVEL) * STEPS_PER_LEVEL
  );
}

/** The games of a window that have something to draw, in the backend's order. */
export function gamesDrawn(statistics: Statistics): GameStatistics[] {
  return statistics.games.filter((game) => drawable(game.points).length > 0);
}
