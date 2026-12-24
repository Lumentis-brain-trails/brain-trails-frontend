import { describe, expect, it } from "vitest";
import { WHO } from "@/components/cast/shapes";

import {
  PLACES,
  STRETCHES,
  STRETCHES_PER_TRAIL,
  TRAILS,
  VALLEY,
  cut,
  placeOf,
} from "./valley";

describe("the valley", () => {
  it("has a house for each of the five, the village and the pass", () => {
    const houses = PLACES.filter((place) => place.kind === "house");
    expect(houses.map((place) => place.who).sort()).toEqual([...WHO].sort());
    expect(houses.every((place) => place.id === place.who)).toBe(true);
    expect(PLACES.map((place) => place.id)).toEqual(
      expect.arrayContaining(["village", "pass"])
    );
  });

  it("keeps every place and every point inside the square, each in its own spot", () => {
    const points = [
      ...PLACES.map((place) => place.at),
      ...TRAILS.flatMap((trail) => trail.points),
      VALLEY.far.at,
    ];
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    }
    for (const a of PLACES)
      for (const b of PLACES)
        if (a.id !== b.id)
          expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])).toBeGreaterThan(0.15);
  });

  it("says every name in both languages", () => {
    const names = [
      ...PLACES.flatMap((place) => [place.name, place.where]),
      ...TRAILS.map((trail) => trail.name),
      ...VALLEY.features.map((feature) => feature.name),
      VALLEY.far.name,
    ];
    for (const name of names) {
      expect(name.it.trim()).not.toBe("");
      expect(name.en.trim()).not.toBe("");
    }
  });

  it("has eight trails that start and end at their places", () => {
    expect(TRAILS).toHaveLength(8);
    for (const trail of TRAILS) {
      expect(trail.id).toBe(`trail-${trail.from}-${trail.to}`);
      expect(trail.points[0]).toEqual(placeOf(trail.from).at);
      expect(trail.points[trail.points.length - 1]).toEqual(placeOf(trail.to).at);
    }
    expect(new Set(TRAILS.map((trail) => trail.id)).size).toBe(8);
  });

  it("starts each trail from a place already reached, so the trodden trails are one network", () => {
    const reached = new Set<string>(["frank"]);
    for (const trail of TRAILS) {
      expect(reached.has(trail.from)).toBe(true);
      reached.add(trail.to);
    }
    expect([...reached].sort()).toEqual(PLACES.map((place) => place.id).sort());
  });

  it("cuts each trail into twelve stretches named as the drawing names them", () => {
    expect(STRETCHES).toHaveLength(8 * STRETCHES_PER_TRAIL);
    expect(STRETCHES.map((stretch) => stretch.page)).toEqual(
      Array.from({ length: 96 }, (_, i) => i + 1)
    );
    for (const trail of TRAILS) {
      expect(trail.stretches).toHaveLength(STRETCHES_PER_TRAIL);
      trail.stretches.forEach((stretch, i) => {
        expect(stretch.id).toBe(`trail-${trail.from}-${trail.to}-${i + 1}`);
        expect(stretch.id).toMatch(/^trail-[a-z]+-[a-z]+-(?:[1-9]|1[0-2])$/);
        expect(stretch.points.length).toBeGreaterThanOrEqual(2);
        if (i > 0) {
          const before = trail.stretches[i - 1].points;
          expect(stretch.points[0]).toEqual(before[before.length - 1]);
        }
      });
      expect(trail.stretches[0].points[0]).toEqual(trail.points[0]);
      const last = trail.stretches[STRETCHES_PER_TRAIL - 1].points;
      expect(last[last.length - 1]).toEqual(trail.points[trail.points.length - 1]);
    }
  });

  it("gives the stretches of a trail the same length", () => {
    const length = (points: readonly (readonly [number, number])[]) =>
      points
        .slice(1)
        .reduce(
          (sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]),
          0
        );
    for (const trail of TRAILS) {
      const lengths = trail.stretches.map((stretch) => length(stretch.points));
      const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
      for (const one of lengths) expect(Math.abs(one - mean)).toBeLessThan(0.004);
    }
  });
});

describe("the order of trails the bible proposes for each companion", () => {
  /** docs/STORY.md, "Another companion": notebooks 1 to 8 as from → to. */
  const ORDERS: Record<string, [string, string][]> = {
    frank: [
      ["frank", "paolo"],
      ["paolo", "maria"],
      ["frank", "rosa"],
      ["rosa", "laura"],
      ["maria", "village"],
      ["laura", "pass"],
      ["village", "rosa"],
      ["village", "frank"],
    ],
    maria: [
      ["maria", "paolo"],
      ["paolo", "frank"],
      ["frank", "rosa"],
      ["rosa", "laura"],
      ["maria", "village"],
      ["laura", "pass"],
      ["village", "rosa"],
      ["village", "frank"],
    ],
    paolo: [
      ["paolo", "frank"],
      ["paolo", "maria"],
      ["frank", "rosa"],
      ["rosa", "laura"],
      ["maria", "village"],
      ["laura", "pass"],
      ["village", "rosa"],
      ["village", "frank"],
    ],
    rosa: [
      ["rosa", "laura"],
      ["rosa", "frank"],
      ["frank", "paolo"],
      ["paolo", "maria"],
      ["maria", "village"],
      ["laura", "pass"],
      ["village", "rosa"],
      ["village", "frank"],
    ],
    laura: [
      ["laura", "rosa"],
      ["rosa", "frank"],
      ["frank", "paolo"],
      ["paolo", "maria"],
      ["maria", "village"],
      ["laura", "pass"],
      ["village", "rosa"],
      ["village", "frank"],
    ],
  };

  it.each([...WHO])(
    "%s walks every trail once, each from a place already reached",
    (who) => {
      const order = ORDERS[who];
      const reached = new Set<string>([who]);
      const walked = new Set<string>();
      const friends: string[] = [];
      for (const [from, to] of order) {
        const trail = TRAILS.find(
          (one) =>
            (one.from === from && one.to === to) || (one.from === to && one.to === from)
        );
        expect([from, to, trail !== undefined]).toEqual([from, to, true]);
        expect([from, reached.has(from)]).toEqual([from, true]);
        if (trail) walked.add(trail.id);
        if (!reached.has(to) && (WHO as readonly string[]).includes(to)) friends.push(to);
        reached.add(to);
      }
      expect(walked.size).toBe(8);
      // the four friends are reached by the first four notebooks
      expect(friends).toHaveLength(4);
      expect(
        order
          .slice(0, 4)
          .map(([, to]) => to)
          .sort()
      ).toEqual([...friends].sort());
    }
  );

  it("is Frank's order in the valley's own data", () => {
    expect(TRAILS.map((trail) => [trail.from, trail.to])).toEqual(ORDERS.frank);
  });
});

describe("cut", () => {
  it("keeps the corners of the line inside the piece they fall in", () => {
    const pieces = cut(
      [
        [0, 0],
        [0.3, 0],
        [0.3, 0.3],
      ],
      2
    );
    expect(pieces).toEqual([
      [
        [0, 0],
        [0.3, 0],
      ],
      [
        [0.3, 0],
        [0.3, 0.3],
      ],
    ]);
    expect(
      cut(
        [
          [0, 0],
          [0.1, 0],
          [0.4, 0],
        ],
        2
      )
    ).toEqual([
      [
        [0, 0],
        [0.1, 0],
        [0.2, 0],
      ],
      [
        [0.2, 0],
        [0.4, 0],
      ],
    ]);
  });
});
