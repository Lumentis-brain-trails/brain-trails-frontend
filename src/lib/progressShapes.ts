/**
 * The picture of a person's practice, as shapes: the month's days as stamps and a
 * game's levels as the steps of a small ladder (backend `app/picture.py`, decision
 * V6-0007).
 *
 * Nothing here can draw a step down or a day missed: a stamp is played or simply
 * empty (a day not played and a day to come look the same), and a ladder is filled
 * up to the highest level the person reached. Pure, so it is tested without a browser.
 *
 * The same file as the phone app's `src/features/progress/shapes.ts`: change both.
 */
import type { MonthPicture } from "@/lib/progress";

/** `today` is ringed; a day not played and a day still to come are both `empty`. */
export type StampState = "empty" | "played" | "today" | "played-today";

export interface Stamp {
  /** The day of the month, from 1. */
  day: number;
  state: StampState;
}

/** Stamps on one line: two lines hold the longest month on a small phone. */
export const STAMPS_PER_ROW = 16;

/** More steps than this are not drawn: the marks would be too small to tell apart. */
export const MAX_STEPS = 10;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(
  iso: string
): { year: number; month: number; day: number } | null {
  const found = DAY.exec(iso);
  if (!found) return null;
  const [year, month, day] = found.slice(1).map(Number);
  if (month < 1 || month > 12 || day < 1) return null;
  // day 0 of the next month is the last of this one
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= length ? { year, month, day } : null;
}

/**
 * The days of `month.today`'s month on which the person played, as day numbers in
 * order, each once. A day of another month, a day after today (a clock that is
 * ahead) and anything that is not a day are left out.
 */
export function playedDays(month: MonthPicture): number[] {
  const today = parts(month.today);
  if (!today) return [];
  const days = new Set<number>();
  for (const iso of month.days) {
    const played = parts(iso);
    if (
      played &&
      played.year === today.year &&
      played.month === today.month &&
      played.day <= today.day
    )
      days.add(played.day);
  }
  return [...days].sort((a, b) => a - b);
}

/**
 * One stamp per day of the month `month.today` is in, the first to the last. Empty
 * when `today` is not a day: there is then no calendar to draw.
 */
export function monthStamps(month: MonthPicture): Stamp[] {
  const today = parts(month.today);
  if (!today) return [];
  const played = new Set(playedDays(month));
  const length = new Date(Date.UTC(today.year, today.month, 0)).getUTCDate();
  return Array.from({ length }, (_, index) => {
    const day = index + 1;
    const on = played.has(day);
    const state: StampState =
      day === today.day
        ? on
          ? "played-today"
          : "today"
        : on
          ? "played"
          : "empty";
    return { day, state };
  });
}

/** The stamps in lines of `perRow`, in order. */
export function stampRows(stamps: Stamp[], perRow = STAMPS_PER_ROW): Stamp[][] {
  const rows: Stamp[][] = [];
  for (let from = 0; from < stamps.length; from += perRow)
    rows.push(stamps.slice(from, from + perRow));
  return rows;
}

/**
 * A game's ladder: one entry per level, `true` up to the highest the person reached.
 * Null when there is nothing to draw: no round played yet, a game with no levels, or
 * more levels than marks can show.
 */
export function ladderSteps(
  best: number | null,
  levels: number
): boolean[] | null {
  if (best === null || !Number.isInteger(best) || best < 1) return null;
  if (!Number.isInteger(levels) || levels < 1 || levels > MAX_STEPS)
    return null;
  const reached = Math.min(best, levels);
  return Array.from({ length: levels }, (_, index) => index < reached);
}
