import { describe, expect, it } from "vitest";
import { historyOf, roundFromMarker, type ExerciseRound } from "./rounds";
import {
  TRAIL,
  levelOf,
  standingOf,
  todayPlan,
  trailOrder,
  weekOf,
  weekStatus,
  weeksBack,
} from "./trail";

const SLUGS = TRAIL.map((s) => s.slug);
// Wednesday 16 December 2026, 10:00 local time
const NOW = new Date(2026, 11, 16, 10, 0);

function round(
  slug: string,
  at: Date,
  over: Partial<ExerciseRound> = {}
): ExerciseRound {
  return {
    slug,
    id: `${slug}-${at.getTime()}-${over.level ?? 1}`,
    level: 1,
    stars: 2,
    at: at.toISOString(),
    cond: "larga",
    ms: 500,
    right: 18,
    total: 24,
    ...over,
  };
}

const daysAgo = (n: number, hour = 9) =>
  new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - n, hour);

describe("levelOf", () => {
  it("starts at level 1 with no stars", () => {
    expect(levelOf([], "cucina")).toEqual({
      level: 1,
      stars: 0,
      played: false,
    });
  });

  it("opens the next level with three stars and keeps the best stars", () => {
    const rounds = [
      round("cucina", daysAgo(3), { level: 1, stars: 2 }),
      round("cucina", daysAgo(2), { level: 1, stars: 3 }),
      round("cucina", daysAgo(1), { level: 2, stars: 1 }),
      round("pranzo", daysAgo(1), { level: 4, stars: 5 }),
    ];
    expect(levelOf(rounds, "cucina")).toEqual({
      level: 2,
      stars: 1,
      played: true,
    });
  });

  it("stays on the last level once every level is passed", () => {
    const rounds = [1, 2, 3, 4, 5, 6, 7].map((level) =>
      round("banco-del-mercato", daysAgo(8 - level), { level, stars: 4 })
    );
    expect(levelOf(rounds, "banco-del-mercato").level).toBe(7);
    expect(levelOf(rounds, "banco-del-mercato").stars).toBe(4);
  });
});

describe("todayPlan", () => {
  it("offers the first three of the trail to a new player", () => {
    const plan = todayPlan(SLUGS, [], NOW);
    expect(plan.games).toEqual([
      "attraversamento",
      "rotonda-amici",
      "banco-del-mercato",
    ]);
    expect(plan.next).toBe("attraversamento");
  });

  it("offers the games left alone the longest, in the trail's order, and stays stable today", () => {
    const rounds = [
      round("attraversamento", daysAgo(1)),
      round("rotonda-amici", daysAgo(1)),
      round("banco-del-mercato", daysAgo(2)),
      round("cucina", daysAgo(5)),
      round("pranzo", daysAgo(3)),
      round("montaggio", daysAgo(4)),
    ];
    const plan = todayPlan(SLUGS, rounds, NOW);
    expect(plan.games).toEqual(["cucina", "pranzo", "montaggio"]);
    // a round today does not move today's choice
    const later = [...rounds, round("cucina", daysAgo(0, 9))];
    const after = todayPlan(SLUGS, later, NOW);
    expect(after.games).toEqual(plan.games);
    expect(after.done).toEqual(["cucina"]);
    expect(after.next).toBe("pranzo");
  });

  it("has no next game once today's three are played", () => {
    const rounds = [
      "attraversamento",
      "rotonda-amici",
      "banco-del-mercato",
    ].map((slug) => round(slug, daysAgo(0, 8)));
    expect(todayPlan(SLUGS, rounds, NOW).next).toBeNull();
  });
});

describe("the week's stamp card", () => {
  it("stamps a day played, in gold with three different games", () => {
    const rounds = [
      round("cucina", daysAgo(2)), // Monday
      round("cucina", daysAgo(1, 8)), // Tuesday, three games
      round("pranzo", daysAgo(1, 9)),
      round("montaggio", daysAgo(1, 10)),
      round("pranzo", daysAgo(9)), // last week
    ];
    const week = weekOf(rounds, NOW);
    expect(week.today).toBe(2);
    expect(week.days.slice(0, 3)).toEqual([
      { played: true, gold: false },
      { played: true, gold: true },
      { played: false, gold: false },
    ]);
    expect(week.played).toBe(2);
    expect(weekStatus(week)).toEqual({ kind: "some", days: 2, missing: 2 });
    const last = weekOf(rounds, NOW, 1);
    expect(last.today).toBe(-1);
    expect(last.played).toBe(1);
    expect(weeksBack(rounds, NOW)).toBe(1);
  });

  it("says nothing missing when the goal cannot be reached before Sunday", () => {
    // Saturday with nothing played: four days cannot fit in two
    const saturday = new Date(2026, 11, 19, 10);
    expect(weekStatus(weekOf([], saturday))).toEqual({ kind: "none" });
    const one = [round("cucina", new Date(2026, 11, 14, 9))];
    expect(weekStatus(weekOf(one, saturday))).toEqual({
      kind: "some",
      days: 1,
      missing: null,
    });
  });

  it("is reached at four days", () => {
    const rounds = [0, 1, 2].map((n) => round("cucina", daysAgo(n)));
    rounds.push(round("cucina", new Date(2026, 11, 17, 9)));
    expect(weekStatus(weekOf(rounds, new Date(2026, 11, 17, 12)))).toEqual({
      kind: "reached",
      days: 4,
    });
    expect(weeksBack([], NOW)).toBe(0);
  });
});

describe("rounds", () => {
  it("orders a catalogue as the trail", () => {
    const cards = [
      { slug: "zeta" },
      { slug: "montaggio" },
      { slug: "attraversamento" },
    ];
    expect(trailOrder(cards).map((c) => c.slug)).toEqual([
      "attraversamento",
      "montaggio",
      "zeta",
    ]);
  });

  it("reads a round_result marker the game sent", () => {
    const payload = {
      round: 1,
      level: 2,
      condition: "larga",
      rule: "reversals",
      right: 18,
      total: 24,
      stars: 3,
      record: 512,
      id: "r-abc",
      game: "attraversamento",
      cond: "larga",
      ms: 512,
      at: "2026-12-15T09:30:00.000Z",
      trials: "800,560,392",
      oks: "110",
      exercise: "attraversamento@0.2.0",
    };
    const r = roundFromMarker(payload);
    expect(r).toEqual({
      id: "r-abc",
      cond: "larga",
      at: "2026-12-15T09:30:00.000Z",
      level: 2,
      stars: 3,
      ms: 512,
      right: 18,
      total: 24,
      trials: [800, 560, 392],
      oks: "110",
    });
    expect(roundFromMarker({ ...payload, id: undefined })).toBeNull();
    expect(roundFromMarker({ ...payload, at: "never" })).toBeNull();
    // trials that do not match their oks are left out, the round stays
    expect(roundFromMarker({ ...payload, oks: "11" })?.trials).toBeUndefined();
  });

  it("a round carries its threshold, the value a clinic reads for a game played on its own", () => {
    const payload = {
      id: "r-abc",
      cond: "larga",
      at: "2026-12-15T09:30:00.000Z",
      level: 2,
      stars: 3,
      ms: 512,
      right: 18,
      total: 24,
      threshold: 4.25,
    };
    expect(roundFromMarker(payload)?.threshold).toBe(4.25);
    // as the games write numbers in a payload, a string is read too
    expect(roundFromMarker({ ...payload, threshold: "338.1" })?.threshold).toBe(
      338.1
    );
    // what the backend would refuse is left out, and the round stays
    for (const threshold of [0, -3, 100000, Number.NaN, "soon", null]) {
      const r = roundFromMarker({ ...payload, threshold });
      expect(r).not.toBeNull();
      expect(r).not.toHaveProperty("threshold");
    }
    // a game that never wrote one sends none
    const old: Record<string, unknown> = { ...payload };
    delete old.threshold;
    expect(roundFromMarker(old)).not.toHaveProperty("threshold");
    // and it is the game's own history that goes back to it, without this
    expect(
      historyOf([
        { slug: "cucina", ...roundFromMarker(payload)! } as ExerciseRound,
      ])[0]
    ).not.toHaveProperty("threshold");
  });

  it("hands the rounds back as the game keeps them", () => {
    const r = round("cucina", daysAgo(1), { trials: [3, 4], oks: "10" });
    const [entry] = historyOf([r, round("cucina", daysAgo(0))]);
    expect(entry).toMatchObject({
      id: r.id,
      trials: "3,4",
      oks: "10",
      ms: 500,
    });
    expect(historyOf([round("cucina", daysAgo(0))])[0].trials).toBeUndefined();
  });
});

describe("standingOf", () => {
  const kept = [
    { slug: "cucina", level: 4 },
    { slug: "pranzo", level: 9 },
    { slug: "montaggio", level: 0 },
  ];

  it("a game played only inside sessions was played, at the level the server keeps", () => {
    expect(standingOf([], kept, "cucina")).toEqual({
      level: 4,
      stars: 0,
      played: true,
    });
    // within the game's own levels, whatever is stored: seven, five for the lunch
    expect(
      standingOf([], [{ slug: "cucina", level: 40 }], "cucina").level
    ).toBe(7);
    expect(standingOf([], kept, "pranzo").level).toBe(5);
    expect(standingOf([], kept, "montaggio").level).toBe(1);
  });

  it("the level kept is where the person is, with the stars won at it", () => {
    const rounds = [
      round("cucina", daysAgo(2), { level: 4, stars: 2 }),
      round("cucina", daysAgo(1), { level: 2, stars: 3 }),
    ];
    expect(standingOf(rounds, kept, "cucina")).toEqual({
      level: 4,
      stars: 2,
      played: true,
    });
    // a game no level is kept for is read from its rounds
    expect(standingOf(rounds, [], "cucina")).toEqual(levelOf(rounds, "cucina"));
  });

  it("with neither a round nor a level kept, a game is new", () => {
    expect(standingOf([], kept, "attraversamento")).toEqual({
      level: 1,
      stars: 0,
      played: false,
    });
    expect(standingOf([], [], "cucina").played).toBe(false);
  });
});
