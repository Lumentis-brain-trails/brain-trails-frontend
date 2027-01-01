import { describe, expect, test } from "vitest";
import {
  MAX_STEPS,
  STAMPS_PER_ROW,
  ladderSteps,
  monthStamps,
  playedDays,
  stampRows,
} from "./progressShapes";

describe("the month as stamps", () => {
  test("one stamp per day of the month, the played ones filled and today ringed", () => {
    const stamps = monthStamps({
      today: "2026-12-24",
      days: ["2026-12-02", "2026-12-20", "2026-12-22"],
    });
    expect(stamps).toHaveLength(31);
    expect(stamps.map((s) => s.day)).toEqual(
      Array.from({ length: 31 }, (_, i) => i + 1)
    );
    expect(
      stamps.filter((s) => s.state === "played").map((s) => s.day)
    ).toEqual([2, 20, 22]);
    expect(stamps[23]).toEqual({ day: 24, state: "today" });
    // a day not played and a day still to come look the same: neither is a miss
    expect(stamps[2].state).toBe("empty");
    expect(stamps[30].state).toBe("empty");
  });

  test("today played is both filled and ringed", () => {
    const stamps = monthStamps({ today: "2026-12-24", days: ["2026-12-24"] });
    expect(stamps[23]).toEqual({ day: 24, state: "played-today" });
    expect(playedDays({ today: "2026-12-24", days: ["2026-12-24"] })).toEqual([
      24,
    ]);
  });

  test("a month is as long as it is, leap years too", () => {
    expect(monthStamps({ today: "2026-02-10", days: [] })).toHaveLength(28);
    expect(monthStamps({ today: "2028-02-10", days: [] })).toHaveLength(29);
    expect(monthStamps({ today: "2026-04-30", days: [] })).toHaveLength(30);
    expect(monthStamps({ today: "2026-01-01", days: [] })).toHaveLength(31);
  });

  test("a month with no day yet is an empty calendar with today on it", () => {
    const stamps = monthStamps({ today: "2026-12-01", days: [] });
    expect(stamps.filter((s) => s.state !== "empty")).toEqual([
      { day: 1, state: "today" },
    ]);
    expect(playedDays({ today: "2026-12-01", days: [] })).toEqual([]);
  });

  test("days are counted once, in order, and only this month's up to today", () => {
    const month = {
      today: "2026-12-24",
      days: [
        "2026-12-20",
        "2026-12-03",
        "2026-12-20",
        "2026-11-30", // the month before
        "2027-12-05", // another year
        "2026-12-25", // a clock that is ahead
        "2026-12-32",
        "yesterday",
      ],
    };
    expect(playedDays(month)).toEqual([3, 20]);
    expect(
      monthStamps(month)
        .filter((s) => s.state === "played")
        .map((s) => s.day)
    ).toEqual([3, 20]);
  });

  test("without a day to stand on there is no calendar", () => {
    expect(monthStamps({ today: "", days: ["2026-12-03"] })).toEqual([]);
    expect(monthStamps({ today: "2026-13-01", days: [] })).toEqual([]);
    expect(monthStamps({ today: "2026-02-30", days: [] })).toEqual([]);
    expect(playedDays({ today: "soon", days: ["2026-12-03"] })).toEqual([]);
  });

  test("the longest month takes two lines", () => {
    const rows = stampRows(monthStamps({ today: "2026-12-24", days: [] }));
    expect(rows.map((row) => row.length)).toEqual([
      STAMPS_PER_ROW,
      31 - STAMPS_PER_ROW,
    ]);
    expect(rows.flat().map((s) => s.day)).toEqual(
      Array.from({ length: 31 }, (_, i) => i + 1)
    );
    expect(stampRows([])).toEqual([]);
    expect(
      stampRows(monthStamps({ today: "2026-02-01", days: [] }), 7).map(
        (r) => r.length
      )
    ).toEqual([7, 7, 7, 7]);
  });
});

describe("a game's ladder", () => {
  test("filled up to the highest level reached, out of the game's levels", () => {
    expect(ladderSteps(4, 5)).toEqual([true, true, true, true, false]);
    expect(ladderSteps(1, 5)).toEqual([true, false, false, false, false]);
    expect(ladderSteps(5, 5)).toEqual([true, true, true, true, true]);
    expect(ladderSteps(2, 3)).toEqual([true, true, false]);
  });

  test("never more than the ladder has", () => {
    expect(ladderSteps(9, 5)).toEqual([true, true, true, true, true]);
  });

  test("no ladder before the first round, and none that could not be read", () => {
    expect(ladderSteps(null, 5)).toBeNull();
    expect(ladderSteps(0, 5)).toBeNull();
    expect(ladderSteps(2.5, 5)).toBeNull();
    expect(ladderSteps(1, 0)).toBeNull();
    expect(ladderSteps(1, MAX_STEPS + 1)).toBeNull();
    expect(ladderSteps(MAX_STEPS, MAX_STEPS)).toHaveLength(MAX_STEPS);
  });
});
