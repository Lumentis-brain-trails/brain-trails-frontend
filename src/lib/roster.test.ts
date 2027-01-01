import { expect, test } from "vitest";
import { daysSince, needCounts, rosterSummary, weekTotals } from "./roster";

test("each reason is counted, and whoever has none only in the whole", () => {
  expect(
    needCounts([
      { needs: "stopped" },
      { needs: "waiting" },
      { needs: "waiting" },
      { needs: null },
    ])
  ).toEqual({ all: 4, stopped: 1, waiting: 2, behind: 0 });
});

test("the week counts what was due: extra sessions do not make up for somebody else's", () => {
  const program = (due_this_week: number, done_this_week: number) =>
    ({ program: { due_this_week, done_this_week } }) as never;
  expect(weekTotals([program(3, 5), program(3, 1), { program: null }])).toEqual(
    { due: 6, done: 4 }
  );
});

test("days are calendar days in the reader's time zone, never negative", () => {
  const now = new Date(2026, 11, 23, 0, 30);
  expect(daysSince("2026-12-23", now)).toBe(0);
  expect(daysSince("2026-12-22", now)).toBe(1);
  expect(daysSince(new Date(2026, 11, 21, 23, 50).toISOString(), now)).toBe(2);
  expect(daysSince("2026-12-30", now)).toBe(0);
});

test("the numbers above the list count the rows, and compare nobody", () => {
  const row = (needs: "stopped" | "behind" | null, due = 3, done = 3) => ({
    needs,
    program: { due_this_week: due, done_this_week: done },
  });
  const rows = [
    row(null),
    row("behind", 3, 1),
    row("stopped", 3, 0),
    // no path yet: a person, but neither on track nor behind
    { needs: null, program: null },
  ] as unknown as Parameters<typeof rosterSummary>[0];
  expect(rosterSummary(rows)).toEqual({
    people: 4,
    withPath: 3,
    onTrack: 1,
    toLook: 2,
    done: 4,
    due: 9,
  });
  expect(rosterSummary([])).toEqual({
    people: 0,
    withPath: 0,
    onTrack: 0,
    toLook: 0,
    done: 0,
    due: 0,
  });
});
