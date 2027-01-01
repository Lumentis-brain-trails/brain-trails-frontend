import { describe, expect, test } from "vitest";
import type { StepPoint } from "@/lib/statistics";
import { type ChartBox, lineShapes, star } from "./shapes";

const BOX: ChartBox = { width: 320, height: 120, pad: 10 };
const WINDOW = { since: "2026-12-01T00:00:00Z", until: "2026-12-11T00:00:00Z" };
const TOP = 25;

const point = (day: number, step: number): StepPoint => ({
  at: `2026-12-${String(day).padStart(2, "0")}T00:00:00Z`,
  step,
});

/** The corners of a path made of `M`/`L` steps. */
function corners(path: string): [number, number][] {
  return [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
}

describe("a game's line", () => {
  test("time runs across the whole window, edge to edge inside the padding", () => {
    const { spots } = lineShapes(
      [point(1, 5), point(6, 10), point(11, 15)],
      WINDOW,
      BOX,
      TOP
    );
    expect(spots.map((spot) => spot.x)).toEqual([10, 160, 310]);
  });

  test("the scale starts at nought on the ground line and ends at its top", () => {
    const { spots, ground } = lineShapes(
      [point(1, 0), point(4, 5), point(8, 12.5), point(11, 25)],
      WINDOW,
      BOX,
      TOP
    );
    expect(ground).toBe(110);
    expect(spots.map((spot) => spot.y)).toEqual([110, 90, 60, 10]);
  });

  test("the same step stands at the same height in every chart", () => {
    const one = lineShapes([point(2, 18)], WINDOW, BOX, TOP);
    const other = lineShapes([point(1, 3), point(9, 18)], WINDOW, BOX, TOP);
    expect(one.spots[0].y).toBe(other.spots[1].y);
    // and lower on a taller scale
    expect(
      lineShapes([point(2, 18)], WINDOW, BOX, 30).spots[0].y
    ).toBeGreaterThan(one.spots[0].y);
  });

  test("one line from the first point to the last, through each in order", () => {
    const { path, spots, last } = lineShapes(
      [point(1, 5), point(6, 15), point(11, 10)],
      WINDOW,
      BOX,
      TOP
    );
    expect(path).toBe("M10 90 L160 50 L310 70");
    expect(corners(path!)).toEqual(spots.map((spot) => [spot.x, spot.y]));
    // the dot is on the last point
    expect(last).toEqual(spots[2]);
    expect(last).toMatchObject({ x: 310, y: 70, step: 10 });
  });

  test("one point alone is a dot, with no line", () => {
    const { path, spots, last } = lineShapes(
      [point(6, 12.5)],
      WINDOW,
      BOX,
      TOP
    );
    expect(path).toBeNull();
    expect(spots).toHaveLength(1);
    expect(last).toMatchObject({ x: 160, y: 60 });
  });

  test("a point outside the window stands at its nearer edge, one above the top at the top", () => {
    const { spots } = lineShapes(
      [point(1, 5), point(20, 40)],
      WINDOW,
      BOX,
      TOP
    );
    expect(spots.map((spot) => spot.x)).toEqual([10, 310]);
    expect(spots[1].y).toBe(10);
  });

  test("with no window to stand on the points are spread evenly in order", () => {
    const none = { since: "never", until: "never" };
    const { spots } = lineShapes(
      [point(1, 5), point(2, 6), point(3, 7)],
      none,
      BOX,
      TOP
    );
    expect(spots.map((spot) => spot.x)).toEqual([10, 160, 310]);
    expect(lineShapes([point(1, 5)], none, BOX, TOP).spots[0].x).toBe(160);
  });

  test("every point is inside the room, whatever the steps", () => {
    const points = Array.from({ length: 30 }, (_, i) =>
      point(1 + (i % 28), (i * 7) % 31)
    );
    const { spots } = lineShapes(points, WINDOW, BOX, TOP);
    expect(spots).toHaveLength(30);
    for (const spot of spots) {
      expect(spot.x).toBeGreaterThanOrEqual(BOX.pad);
      expect(spot.x).toBeLessThanOrEqual(BOX.width - BOX.pad);
      expect(spot.y).toBeGreaterThanOrEqual(BOX.pad);
      expect(spot.y).toBeLessThanOrEqual(BOX.height - BOX.pad);
    }
  });

  test("an empty window draws nothing but knows where its ground is", () => {
    expect(lineShapes([], WINDOW, BOX, TOP)).toEqual({
      spots: [],
      path: null,
      last: null,
      ground: 110,
    });
    expect(
      lineShapes([point(1, 5)], WINDOW, { ...BOX, width: 0 }, TOP).spots
    ).toEqual([]);
    expect(lineShapes([point(1, 5)], WINDOW, BOX, 0).last).toBeNull();
  });
});

describe("a round's star", () => {
  test("a star has five tips, the first straight up, and five hollows between", () => {
    const path = star(50, 50, 10);
    const found = corners(path);
    expect(found).toHaveLength(10);
    expect(found[0]).toEqual([50, 40]);
    const reach = found.map(([x, y]) => Math.hypot(x - 50, y - 50));
    for (const [index, distance] of reach.entries())
      expect(distance).toBeCloseTo(index % 2 === 0 ? 10 : 4.5, 0);
    expect(path.endsWith("Z")).toBe(true);
  });
});
