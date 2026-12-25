import { describe, expect, test } from "vitest";
import { ApiRequestError } from "@/lib/api";
import {
  type SessionGame,
  type StatPoint,
  type Statistics,
  STEPS_PER_LEVEL,
  TOP_STEP,
  byDay,
  byWeek,
  comparison,
  digitsOf,
  drawable,
  gamesDrawn,
  highestStep,
  isAngle,
  isTime,
  levelAndStars,
  linePoints,
  measureOf,
  metricOf,
  scaleTop,
  shown,
  statisticsDoor,
  stepNow,
  stepOf,
} from "./statistics";

const point = (over: Partial<StatPoint>): StatPoint => ({
  at: "2026-12-02T09:10:00Z",
  value: 400,
  level: 2,
  stars: 3,
  right: 20,
  total: 24,
  solo: false,
  session_id: "s",
  ...over,
});

const game = (over: Partial<SessionGame>): SessionGame => ({
  exercise: "attraversamento",
  version: "0.2.0",
  area: "attention",
  key: "game.attraversamento.view_time_ms",
  unit: "ms",
  direction: "lower",
  level: 3,
  stars: 4,
  right: 21,
  total: 24,
  value: 338,
  previous: 356,
  best: false,
  ...over,
});

describe("who is shown the way to the statistics", () => {
  test("an answer opens it", () => {
    expect(statisticsDoor({ data: { games: [] } })).toBe("open");
  });

  test("a plan that does not have it is told what it is: Pro's", () => {
    const refused = new ApiRequestError(403, {
      code: "tier_required",
      message: "",
    });
    expect(statisticsDoor({ error: refused })).toBe("pro");
  });

  test("anything else shows no way at all", () => {
    // not asked yet
    expect(statisticsDoor({})).toBe("closed");
    // a backend from before these pages
    const older = new ApiRequestError(404, {
      code: "http_error",
      message: "Not Found",
    });
    expect(statisticsDoor({ error: older })).toBe("closed");
    // a clinic that keeps them, the backend's own fault, no connection
    const kept = new ApiRequestError(403, { code: "not_shared", message: "" });
    expect(statisticsDoor({ error: kept })).toBe("closed");
    const broken = new ApiRequestError(500, { code: "unknown", message: "" });
    expect(statisticsDoor({ error: broken })).toBe("closed");
    expect(statisticsDoor({ error: new TypeError("Failed to fetch") })).toBe(
      "closed"
    );
  });

  test("what was known stays open through a later failure", () => {
    expect(
      statisticsDoor({ data: {}, error: new TypeError("Failed to fetch") })
    ).toBe("open");
    const broken = new ApiRequestError(500, { code: "unknown", message: "" });
    expect(statisticsDoor({ data: {}, error: broken })).toBe("open");
  });

  test("a refusal that comes later is the latest word", () => {
    // the plan ended, and last month's answer is still kept on the device
    const refused = new ApiRequestError(403, {
      code: "tier_required",
      message: "",
    });
    expect(statisticsDoor({ data: {}, error: refused })).toBe("pro");
    const gone = new ApiRequestError(404, { code: "http_error", message: "" });
    expect(statisticsDoor({ data: {}, error: gone })).toBe("closed");
  });
});

describe("what a key measures", () => {
  test("a game's key names its game and its measure", () => {
    expect(measureOf("game.cucina.objects_held")).toEqual({
      game: "cucina",
      metric: "objects_held",
    });
    expect(metricOf("game.cucina.objects_held")).toBe("objects_held");
  });

  test("a key that ends in `threshold` is read by its game", () => {
    expect(metricOf("game.attraversamento.threshold")).toBe("view_time_ms");
    expect(metricOf("game.rotonda-amici.threshold")).toBe("friends_followed");
    expect(metricOf("game.pranzo.threshold")).toBe("dish_time_ms");
  });

  test("a game the app does not know keeps the key's own last part", () => {
    expect(metricOf("game.new-game.threshold")).toBe("threshold");
    expect(metricOf("something")).toBe("something");
  });

  test("the unit decides what a value is; without one, the measure's name does", () => {
    expect(isTime("game.new-game.threshold", "ms")).toBe(true);
    expect(isTime("game.attraversamento.threshold", null)).toBe(true);
    expect(isTime("game.cucina.objects_held", null)).toBe(false);
    expect(isAngle("game.montaggio.turn_deg", "deg")).toBe(true);
    expect(isAngle("game.montaggio.threshold", undefined)).toBe(true);
    // a unit that is given is believed over the name
    expect(isTime("game.attraversamento.view_time_ms", "s")).toBe(false);
  });

  test("a value is written with its measure's digits", () => {
    expect(digitsOf("game.attraversamento.view_time_ms", "ms")).toBe(0);
    expect(digitsOf("game.cucina.objects_held", null)).toBe(1);
    expect(digitsOf("game.montaggio.turn_deg", "deg")).toBe(0);
    expect(shown(337.6, "game.attraversamento.view_time_ms", "ms")).toBe(338);
    expect(shown(3.46, "game.cucina.objects_held", null)).toBe(3.5);
  });
});

describe("the words chosen for a session's value", () => {
  test("a shorter time than last time is said so", () => {
    expect(comparison(game({ value: 338, previous: 356 }))).toBe("shorter");
  });

  test("more of what is counted than last time is said so", () => {
    expect(
      comparison(
        game({
          key: "game.cucina.objects_held",
          unit: null,
          direction: "higher",
          value: 3.8,
          previous: 3.5,
        })
      )
    ).toBe("more");
  });

  test("lower is said plainly when the measure is not a time", () => {
    expect(
      comparison(
        game({
          key: "game.new-game.errors",
          unit: "errors",
          value: 2,
          previous: 4,
        })
      )
    ).toBe("lower");
  });

  test("the same as last time is said too", () => {
    expect(comparison(game({ value: 356, previous: 356 }))).toBe("same");
  });

  test("their best at the level comes before anything else", () => {
    expect(comparison(game({ best: true }))).toBe("best");
    // also with nothing before it, and also when it reads the same as last time
    expect(comparison(game({ best: true, previous: null }))).toBe("best");
    expect(comparison(game({ best: true, value: 338, previous: 338 }))).toBe(
      "best"
    );
  });

  test("a value that is not further the stronger way has nothing said about it", () => {
    expect(comparison(game({ value: 380, previous: 356 }))).toBeNull();
    expect(
      comparison(
        game({
          key: "game.cucina.objects_held",
          unit: null,
          direction: "higher",
          value: 3.1,
          previous: 3.5,
        })
      )
    ).toBeNull();
  });

  test("nothing to compare with, nothing said", () => {
    expect(comparison(game({ previous: null }))).toBeNull();
    expect(comparison(game({ value: null }))).toBeNull();
    expect(comparison(game({ value: null, best: true }))).toBeNull();
  });

  test("values are compared as they are written, never finer", () => {
    // both read 338 milliseconds: the same, not "shorter"
    expect(comparison(game({ value: 337.6, previous: 338.4 }))).toBe("same");
    // 3.44 and 3.46 read 3.4 and 3.5: more
    expect(
      comparison(
        game({
          key: "game.cucina.objects_held",
          unit: null,
          direction: "higher",
          value: 3.46,
          previous: 3.44,
        })
      )
    ).toBe("more");
  });
});

describe("a round as one step, whatever its level", () => {
  test("five steps for each level below, plus the round's stars", () => {
    expect(stepOf(1, 1)).toBe(1);
    expect(stepOf(1, 5)).toBe(5);
    expect(stepOf(2, 1)).toBe(6);
    expect(stepOf(4, 3)).toBe(18);
    expect(stepOf(5, 5)).toBe(25);
    expect(TOP_STEP).toBe(25);
    expect(STEPS_PER_LEVEL).toBe(5);
  });

  test("a level passed is always above the one before, whatever the stars", () => {
    for (let level = 1; level < 5; level += 1)
      expect(stepOf(level + 1, 1)).toBeGreaterThan(stepOf(level, 5));
  });

  test("a round without stars counts one; stars are held between one and five", () => {
    expect(stepOf(3, null)).toBe(11);
    expect(stepOf(3, undefined)).toBe(11);
    expect(stepOf(3, Number.NaN)).toBe(11);
    expect(stepOf(3, 0)).toBe(11);
    expect(stepOf(3, 9)).toBe(15);
    // a level under the first counts as the first
    expect(stepOf(0, 2)).toBe(2);
  });

  test("a step read backwards gives its level and stars", () => {
    expect(levelAndStars(1)).toEqual({ level: 1, stars: 1 });
    expect(levelAndStars(5)).toEqual({ level: 1, stars: 5 });
    expect(levelAndStars(6)).toEqual({ level: 2, stars: 1 });
    expect(levelAndStars(18)).toEqual({ level: 4, stars: 3 });
    expect(levelAndStars(25)).toEqual({ level: 5, stars: 5 });
    for (let level = 1; level <= 6; level += 1)
      for (let stars = 1; stars <= 5; stars += 1)
        expect(levelAndStars(stepOf(level, stars))).toEqual({ level, stars });
  });
});

describe("the rounds that can be drawn", () => {
  test("a round that is no round is left out; one without a value is kept", () => {
    const points = [
      point({ at: "never" }),
      point({ level: undefined as unknown as number }),
      point({ level: Number.NaN }),
      point({ value: null as unknown as number }),
    ];
    expect(drawable(points)).toEqual([points[3]]);
    expect(drawable([])).toEqual([]);
  });

  test("they are in the order played, whatever order they came in", () => {
    const first = point({ at: "2026-12-01T09:00:00Z" });
    const second = point({ at: "2026-12-02T09:00:00Z" });
    const third = point({ at: "2026-12-03T09:00:00Z" });
    expect(drawable([third, first, second])).toEqual([first, second, third]);
  });
});

describe("a game's line", () => {
  /** A round on a day of November 2026, in the device's own time. */
  const at = (day: number, hour = 10) =>
    new Date(2026, 10, day, hour).toISOString();
  const round = (when: string, level: number, stars: number | null = 3) =>
    point({ at: when, level, stars });

  test("a day's rounds are one point: the day's highest step, at its last round", () => {
    const line = byDay([
      round(at(2, 9), 2, 3),
      round(at(2, 11), 2, 5),
      round(at(2, 18), 2, 4),
    ]);
    expect(line).toEqual([{ at: at(2, 18), step: stepOf(2, 5) }]);
  });

  test("another day is another point, across levels, in one line", () => {
    const line = byDay([
      round(at(2), 1, 4),
      round(at(3), 1, 5),
      round(at(3, 12), 2, 2),
      round(at(5), 2, 1),
    ]);
    expect(line.map((p) => p.step)).toEqual([4, 7, 6]);
    expect(line.map((p) => p.at)).toEqual([at(2), at(3, 12), at(5)]);
  });

  test("a year is drawn week by week: the week's highest step", () => {
    // Monday 2, Wednesday 4 and Sunday 8 November 2026 are one week; Monday 9 is the next
    const line = byWeek([
      round(at(2), 1, 5),
      round(at(4), 2, 4),
      round(at(8), 2, 2),
      round(at(9), 2, 3),
    ]);
    expect(line).toEqual([
      { at: at(8), step: stepOf(2, 4) },
      { at: at(9), step: stepOf(2, 3) },
    ]);
  });

  test("week and month go day by day, the year week by week", () => {
    const rounds = [round(at(2), 1, 5), round(at(4), 2, 4), round(at(9), 2, 3)];
    expect(linePoints(rounds, "week")).toHaveLength(3);
    expect(linePoints(rounds, "month")).toHaveLength(3);
    expect(linePoints(rounds, "year")).toHaveLength(2);
  });

  test("one round is one point; no round is no point", () => {
    expect(byDay([round(at(2), 3, 2)])).toEqual([{ at: at(2), step: 12 }]);
    expect(byWeek([round(at(2), 3, 2)])).toEqual([{ at: at(2), step: 12 }]);
    expect(byDay([])).toEqual([]);
    expect(byWeek([])).toEqual([]);
  });

  test("now is the newest round, the highest is the highest of the window", () => {
    const rounds = [
      round(at(2), 3, 5),
      round(at(4), 4, 4),
      round(at(5, 9), 4, 5),
      round(at(5, 15), 4, 3),
    ];
    expect(stepNow(rounds)).toBe(stepOf(4, 3));
    expect(highestStep(rounds)).toBe(stepOf(4, 5));
    expect(stepNow([])).toBeNull();
    expect(highestStep([])).toBeNull();
  });
});

describe("the charts' scale", () => {
  const played = (...levels: number[]) => ({
    points: levels.map((level, index) =>
      point({
        at: `2026-12-${String(index + 1).padStart(2, "0")}T09:00:00Z`,
        level,
      })
    ),
  });

  test("its top is the highest step five levels can give, for every game alike", () => {
    expect(scaleTop([played(1, 2), played(4)])).toBe(25);
    expect(scaleTop([played(5)])).toBe(25);
    expect(scaleTop([])).toBe(25);
    expect(scaleTop([{ points: [] }])).toBe(25);
  });

  test("a round above it lifts the top to the next multiple of five, for all", () => {
    // level 6 with three stars is step 28
    expect(scaleTop([played(2), played(6)])).toBe(30);
    expect(scaleTop([{ points: [point({ level: 6, stars: 5 })] }])).toBe(30);
    expect(scaleTop([{ points: [point({ level: 7, stars: 1 })] }])).toBe(35);
  });
});

describe("the games of a window", () => {
  test("a game with no point in the window is not drawn", () => {
    const base = {
      area: "attention",
      unit: "ms",
      direction: "lower" as const,
      level: 2,
      rounds: 0,
      first: null,
      last: null,
      best: null,
    };
    const statistics: Statistics = {
      window: "week",
      since: "2026-12-17T00:00:00Z",
      until: "2026-12-24T00:00:00Z",
      days_played: 1,
      sessions: 1,
      rounds: 1,
      minutes: 9,
      games: [
        { ...base, exercise: "a", key: "game.a.x", points: [] },
        { ...base, exercise: "b", key: "game.b.x", points: [point({})] },
        {
          ...base,
          exercise: "c",
          key: "game.c.x",
          points: [point({ at: "never" })],
        },
      ],
    };
    expect(gamesDrawn(statistics).map((g) => g.exercise)).toEqual(["b"]);
  });
});
