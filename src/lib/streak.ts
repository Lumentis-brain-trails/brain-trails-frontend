/**
 * The backpack (`picture.pack` of `GET me/progress`): what days of play have put
 * in it and what days away took out again, on Today, on "How it is going" and on
 * its own page.
 *
 * The backend counts (`app/picture.py`, decision V6-0007 as amended 2026-12-24):
 * `days` goes up by one for each day played. Days away take things out: every
 * `AWAY_STEP` days in a row without a game the pack goes down one level, and
 * `days` with it to that level's first day; after `AWAY_EMPTY` days away it is
 * empty. One day of rest takes nothing. `level` is 0 (no pack) to 8, `lost` how
 * many levels went since the last day played, `best` the highest level there ever
 * was. The app shows the backend's `level` and never works one out from the days.
 *
 * The app's picture is mountain trails, so the days are a backpack: a cloth sack
 * on the first day, and one more thing a walker who looks after trails would carry
 * at each step (`PACKS`), up to the pack of an expedition with its tent.
 *
 * This is the one place of the app where something is taken back and said (the
 * owner's decision). It is said plainly and kindly: what is no longer in the pack
 * is "waiting at home", a game today starts putting things back, and no sentence
 * blames. With no pack nothing is drawn on Today (never an empty one, never a
 * nought). A backend from before the pack sends none, and nothing is shown.
 *
 * The backend still sends the days in a row (`picture.streak`, `Streak`); nothing
 * of the pack reads them any more.
 *
 * Pure. The same file as the phone app's `src/lib/streak.ts`: change it in both.
 */

/** The days in a row as the backend sends them: kept in the answer, not shown. */
export interface Streak {
  /** Days in a row, up to today or to yesterday; 0 when there is no row now. */
  current: number;
  /** The longest row ever. */
  longest: number;
  /** Whether something was played today. */
  today: boolean;
}

/** The backpack as the backend sends it. */
export interface PackSent {
  /** One more for each day played; taken back by days away. */
  days: number;
  /** 0 (no pack) to 8. */
  level: number;
  /** Levels gone since the last day played; 0 on a day played. */
  lost: number;
  /** The highest level there ever was. */
  best: number;
  /** Whether something was played today. */
  today: boolean;
  /** The days at which the next level comes; null at the top. */
  next: number | null;
}

/** A count as it may be shown: a whole number, never under nought. */
function whole(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

/** The eight packs, from the first day's to the last. */
export type PackLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** The pack itself: five of them, each larger than the one before. */
export type PackKind = "sack" | "day" | "hiking" | "trekking" | "expedition";

/** What goes into a pack, one piece at a time. */
export type Gear =
  | "bottle"
  | "lamp"
  | "pole"
  | "shears"
  | "saw"
  | "mat"
  | "rope"
  | "pennant"
  | "tent";

/**
 * The packs and the days at which each comes: the one place that says so. A
 * level holds everything the levels before it hold, and adds `adds`:
 *
 * | days | level | the pack                | what it adds                          |
 * | ---- | ----- | ----------------------- | ------------------------------------- |
 * | 1    | 1     | a cloth sack            | (its drawstring)                      |
 * | 3    | 2     | a day pack              | (a flap and a front pocket)           |
 * | 5    | 3     | a day pack              | a bottle of water                     |
 * | 7    | 4     | a day pack              | a lamp                                |
 * | 10   | 5     | a hiking pack           | a walking pole                        |
 * | 14   | 6     | a hiking pack           | shears and a small saw, for brambles  |
 * | 21   | 7     | a trekking pack         | a rolled mat and a coil of rope       |
 * | 30   | 8     | the expedition pack     | a pennant, and the tent               |
 *
 * The steps are close at the start and a week or more apart later. A change here
 * changes the words that name the days only through their `{days}`: no sentence
 * carries a number of its own. The backend holds the same days (`PACK_DAYS`).
 */
export const PACKS: readonly {
  level: PackLevel;
  /** The days from which this is the pack. */
  from: number;
  kind: PackKind;
  adds: readonly Gear[];
}[] = [
  { level: 1, from: 1, kind: "sack", adds: [] },
  { level: 2, from: 3, kind: "day", adds: [] },
  { level: 3, from: 5, kind: "day", adds: ["bottle"] },
  { level: 4, from: 7, kind: "day", adds: ["lamp"] },
  { level: 5, from: 10, kind: "hiking", adds: ["pole"] },
  { level: 6, from: 14, kind: "hiking", adds: ["shears", "saw"] },
  { level: 7, from: 21, kind: "trekking", adds: ["mat", "rope"] },
  { level: 8, from: 30, kind: "expedition", adds: ["pennant", "tent"] },
];

/** A pack as it is drawn and named. */
export interface Pack {
  level: PackLevel;
  kind: PackKind;
  /** Everything in it: what this level adds and what every level before it did. */
  gear: Gear[];
  /** The days at which the next pack comes; null for the last. */
  next: number | null;
}

/** The pack of a level: its gear list and its name's kind. */
export function packAt(level: PackLevel): Pack {
  const upTo = PACKS.filter((pack) => pack.level <= level);
  const own = upTo[upTo.length - 1];
  const after = PACKS.find((pack) => pack.level > level);
  return {
    level: own.level,
    kind: own.kind,
    gear: upTo.flatMap((pack) => pack.adds),
    next: after ? after.from : null,
  };
}

/** The level of so many days: how many packs' first days they have reached. */
export function levelOf(count: unknown): PackLevel | 0 {
  const days = whole(count);
  return PACKS.filter((pack) => pack.from <= days).length as PackLevel | 0;
}

/** The pack of `days`, or null for none (never a pack for nought). */
export function packOf(count: unknown): Pack | null {
  const level = levelOf(count);
  return level === 0 ? null : packAt(level);
}

/** A level the backend sent, as one of ours: whole, from 0 to 8. */
function levelSent(value: unknown): PackLevel | 0 {
  return Math.min(whole(value), PACKS.length) as PackLevel | 0;
}

/**
 * What can be waiting at home: a piece of gear, or the larger pack itself when
 * the one carried now is a smaller kind. Never the sack: without it there is no
 * pack at all, and that is said otherwise.
 */
export type Piece = Gear | Exclude<PackKind, "sack">;

/**
 * What is no longer in a pack of `level` that went down `lost` levels: the
 * larger pack first when its kind changed, then the gear of every level gone, in
 * the order it comes back.
 */
export function waitingAt(level: PackLevel, lost: number): Piece[] {
  const was = Math.min(level + whole(lost), PACKS.length);
  if (was <= level) return [];
  const larger = PACKS[was - 1].kind;
  const gear = PACKS.filter(
    (pack) => pack.level > level && pack.level <= was
  ).flatMap((pack) => pack.adds);
  return larger !== PACKS[level - 1].kind && larger !== "sack"
    ? [larger, ...gear]
    : gear;
}

/**
 * Which pieces a sentence names and how many it only counts: at most `named` by
 * name, and one left over is named too ("and 1 other thing" says less than its
 * name does).
 */
export function piecesSaid(
  pieces: readonly Piece[],
  named: number
): { named: Piece[]; others: number } {
  const all = pieces.length <= named + 1;
  const said = all ? [...pieces] : pieces.slice(0, Math.max(1, named));
  return { named: said, others: pieces.length - said.length };
}

/**
 * How the pack is drawn. `full`: something was played today, the pack in its
 * colours. `outline`: today is still open, the same pack as the ink's line on the
 * paper.
 */
export type PackState = "full" | "outline";

export interface PackShown {
  state: PackState;
  /** The pack's days, at least 1. */
  days: number;
  pack: Pack;
  /** What the days away took, for the words; empty when nothing went. */
  waiting: Piece[];
}

/**
 * The pack to draw, or null for none: an empty pack (never drawn, never a
 * nought), or a backend that does not send one.
 */
export function packShown(sent: PackSent | null | undefined): PackShown | null {
  const level = levelSent(sent?.level);
  const days = whole(sent?.days);
  if (level === 0 || days === 0) return null;
  const pack = packAt(level);
  // the backend says when the next comes; ours when it does not, or cannot be
  const next = whole(sent?.next);
  return {
    state: sent?.today === true ? "full" : "outline",
    days,
    pack:
      pack.next === null
        ? pack
        : { ...pack, next: next > days ? next : pack.next },
    waiting: waitingAt(level, whole(sent?.lost)),
  };
}

/** The best pack there ever was, when it is above `level`; null otherwise. */
function bestAbove(sent: PackSent, level: PackLevel | 0): PackLevel | null {
  const best = levelSent(sent.best);
  return best > level ? (best as PackLevel) : null;
}

/**
 * What "How it is going" says of the pack. `pack`: there is one, drawn with its
 * days and what comes next, or what is waiting at home. `again`: none now and
 * there was one before: what a game today begins, with no pack beside it.
 */
export type PackLine = { kind: "pack"; shown: PackShown } | { kind: "again" };

/** The line for a pack, or null when there is nothing to say. */
export function packLine(sent: PackSent | null | undefined): PackLine | null {
  if (!sent) return null;
  const shown = packShown(sent);
  if (shown) return { kind: "pack", shown };
  return bestAbove(sent, 0) !== null ? { kind: "again" } : null;
}

/**
 * What the page "Your backpack" shows. `now`: the pack as it is, and the best
 * level ever reached when that is above it (the ladder marks it). `best`: no
 * pack now and there was one: the best so far, drawn, and what a game today
 * begins. `first`: nothing yet: the ladder alone, and that a game today packs the
 * first. Null when the backend sends no pack: there is then no page to show.
 */
export type BackpackPage =
  | { kind: "now"; shown: PackShown; best: PackLevel | null }
  | { kind: "best"; pack: Pack }
  | { kind: "first" };

export function backpackPage(
  sent: PackSent | null | undefined
): BackpackPage | null {
  if (!sent) return null;
  const shown = packShown(sent);
  if (shown)
    return { kind: "now", shown, best: bestAbove(sent, shown.pack.level) };
  const best = bestAbove(sent, 0);
  return best !== null
    ? { kind: "best", pack: packAt(best) }
    : { kind: "first" };
}

// ---------------------------------------------------------------------------
// The rule itself, for the tests only
// ---------------------------------------------------------------------------

/** Every this many days in a row without a game, the pack goes down one level. */
export const AWAY_STEP = 2;
/** After this many days in a row without a game the pack is empty again. */
export const AWAY_EMPTY = 12;

/**
 * The pack's days after `away` days in a row without a game, and the levels it
 * lost. Twin of the backend's `_after` (`app/picture.py`), for the test world and
 * the pictures: the app itself shows what the backend sends.
 */
export function packAfter(
  count: number,
  away: number
): { days: number; lost: number } {
  const days = whole(count);
  if (away <= 0 || days === 0) return { days, lost: 0 };
  const before = levelOf(days);
  if (away >= AWAY_EMPTY) return { days: 0, lost: before };
  const level = Math.max(0, before - Math.floor(away / AWAY_STEP));
  if (level === before) return { days, lost: 0 };
  return {
    days: level === 0 ? 0 : PACKS[level - 1].from,
    lost: before - level,
  };
}

/** A `YYYY-MM-DD` day as a count of days, so that two can be taken apart. */
const dayNumber = (day: string) =>
  Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/**
 * The backpack read on `today` from the days played (`YYYY-MM-DD`), as the
 * backend reads it (twin of `packed` and of the answer's `next`). Days after
 * `today` are left out. Today not yet played is not a day away: the days away
 * end yesterday.
 */
export function packedFrom(played: Iterable<string>, today: string): PackSent {
  const at = dayNumber(today);
  const past = [...new Set(played)]
    .map(dayNumber)
    .filter((day) => day <= at)
    .sort((a, b) => a - b);
  let days = 0;
  let best = 0;
  let before: number | null = null;
  for (const day of past) {
    if (before !== null) days = packAfter(days, day - before - 1).days;
    days += 1;
    best = Math.max(best, levelOf(days));
    before = day;
  }
  const playedToday = before === at;
  const now = packAfter(
    days,
    before === null || playedToday ? 0 : at - before - 1
  );
  return {
    days: now.days,
    level: levelOf(now.days),
    lost: now.lost,
    best,
    today: playedToday,
    next: PACKS.find((pack) => pack.from > now.days)?.from ?? null,
  };
}
