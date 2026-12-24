import { expect, test } from "vitest";
import {
  middles,
  niceStep,
  ringArea,
  rings,
  ringsPath,
  roundLevels,
} from "./contours";

const grid = (n: number, f: (i: number, j: number) => number) =>
  Array.from({ length: n }, (_, j) =>
    Array.from({ length: n }, (_, i) => f(i, j))
  );

test("a hill's ring is where the hill is, as large as it is", () => {
  const hill = grid(41, (i, j) => 10 - Math.hypot(i - 20, j - 20));
  const all = rings(hill, 2);
  expect(all).toHaveLength(1);
  expect(ringArea(all[0])).toBeCloseTo(Math.PI * 64, -1);
  for (const [i, j] of all[0])
    expect(Math.hypot(i - 20, j - 20)).toBeCloseTo(8, 0);
});

test("two hills are two rings, a crater has its hole", () => {
  const two = grid(41, (i, j) =>
    Math.max(6 - Math.hypot(i - 10, j - 20), 6 - Math.hypot(i - 30, j - 20))
  );
  expect(rings(two, 1)).toHaveLength(2);
  const crater = grid(41, (i, j) => -Math.abs(Math.hypot(i - 20, j - 20) - 10));
  expect(rings(crater, -3)).toHaveLength(2);
});

test("ground that reaches the edge closes along it", () => {
  const [ring, ...rest] = rings(
    grid(10, () => 1),
    0
  );
  expect(rest).toEqual([]);
  expect(ringArea(ring)).toBeCloseTo(81, 0);
  const half = rings(
    grid(11, (i) => i),
    5
  );
  expect(half).toHaveLength(1);
  expect(ringArea(half[0])).toBeCloseTo(50, 0);
});

test("a saddle keeps its two corners apart; nothing is nothing", () => {
  expect(
    rings(
      [
        [1, 0],
        [0, 1],
      ],
      0.5
    )
  ).toHaveLength(2);
  expect(
    rings(
      [
        [0, 1],
        [1, 0],
      ],
      0.5
    )
  ).toHaveLength(2);
  expect(rings([], 1)).toEqual([]);
  expect(
    rings(
      grid(5, () => 0),
      1
    )
  ).toEqual([]);
});

test("a path closes every ring", () => {
  const path = ringsPath(
    [
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
    ],
    (i, j) => [i * 10, j * 10]
  );
  expect(path).toBe("M0.0 0.0L10.0 0.0L10.0 10.0Z");
});

test("levels are round numbers a constant step apart", () => {
  expect(roundLevels(0, 6.9)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(roundLevels(12.2, 29)).toEqual([14, 16, 18, 20, 22, 24, 26, 28]);
  expect(roundLevels(0, 0.63)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]);
  expect(roundLevels(3, 3)).toEqual([]);
  expect(niceStep(0, 5)).toBe(1);
  expect(niceStep(80, 1)).toBe(100);
});

test("a name goes where the ground is widest", () => {
  const [spot] = middles(21, 21, (i, j) => Math.hypot(i - 6, j - 12) < 5);
  expect(Math.hypot(spot.i - 6, spot.j - 12)).toBeLessThan(1.5);
  expect(spot.depth).toBeGreaterThan(3.5);
  expect(middles(5, 5, () => false)).toEqual([]);
});

test("each separate piece has its middle, the largest first, a speck none", () => {
  const near = (i: number, j: number, x: number, y: number, r: number) =>
    Math.hypot(i - x, j - y) < r;
  const three = (i: number, j: number) =>
    near(i, j, 5, 5, 3) || near(i, j, 20, 20, 6) || near(i, j, 5, 24, 1);
  const found = middles(30, 30, three, 10);
  expect(found.map(({ i, j }) => [i, j])).toEqual([
    [20, 20],
    [5, 5],
  ]);
  // alone, a speck keeps its number: a name in the legend is always on the map
  expect(middles(30, 30, (i, j) => i === 3 && j === 3, 10)).toHaveLength(1);
});

test("lines are never closer than what makes a difference", () => {
  expect(roundLevels(64.2, 68.4, 6, 5)).toEqual([65]);
  // no such value in between: one line at the roundest there is
  expect(roundLevels(66.1, 68.4, 6, 5)).toHaveLength(1);
  expect(roundLevels(10, 90, 6, 5)).toEqual([20, 30, 40, 50, 60, 70, 80]);
});
