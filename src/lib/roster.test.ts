import { expect, test } from "vitest";
import { daysSince, needCounts, weekTotals } from "./roster";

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
