/**
 * The clinic's morning list (plan V6, sprint 5): who to look at first and why, from what
 * a roster row already says. The order is the backend's (`sort=needs`); here are the
 * counts, the filters and the days.
 */
import type { Subject } from "@/lib/subjects";

/** Why somebody comes first, in the order they come (backend `_needs`). */
export const NEEDS = ["stopped", "waiting", "behind"] as const;
export type Need = (typeof NEEDS)[number];

export type NeedCounts = Record<Need | "all", number>;

/** How many people there are, and how many for each reason. */
export function needCounts(
  rows: readonly Pick<Subject, "needs">[]
): NeedCounts {
  const counts: NeedCounts = {
    all: rows.length,
    stopped: 0,
    waiting: 0,
    behind: 0,
  };
  for (const row of rows) if (row.needs) counts[row.needs] += 1;
  return counts;
}

/** What the whole list was due this week, and what it did of it (extra not counted). */
export function weekTotals(rows: readonly Pick<Subject, "program">[]): {
  due: number;
  done: number;
} {
  let due = 0;
  let done = 0;
  for (const { program } of rows) {
    if (!program) continue;
    due += program.due_this_week;
    done += Math.min(program.done_this_week, program.due_this_week);
  }
  return { due, done };
}

/**
 * The four numbers above the list (board *Clinica-Pazienti*): how many people, how many
 * of those with a path need nobody's attention today, how many need it, and the week's
 * sessions. Counts of the rows on the page and nothing else: no average, no ranking.
 */
export function rosterSummary(
  rows: readonly Pick<Subject, "needs" | "program">[]
): {
  people: number;
  withPath: number;
  onTrack: number;
  toLook: number;
  done: number;
  due: number;
} {
  const withPath = rows.filter((r) => r.program);
  return {
    people: rows.length,
    withPath: withPath.length,
    onTrack: withPath.filter((r) => !r.needs).length,
    toLook: rows.filter((r) => r.needs).length,
    ...weekTotals(rows),
  };
}

/** Whole days between two calendar days in the reader's own time zone, never negative. */
export function daysSince(iso: string, now: Date = new Date()): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  // a plain date (`2026-12-21`) is that day here, not midnight UTC
  const then = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T00:00:00`)
    : new Date(iso);
  return Math.max(0, Math.round((day(now) - day(then)) / 86_400_000));
}
