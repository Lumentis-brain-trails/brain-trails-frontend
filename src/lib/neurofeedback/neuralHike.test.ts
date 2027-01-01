import { expect, test } from "vitest";
import { navigationField } from "./navigation";
import { NeuralHikeMeter } from "./neuralHike";

// the target's hollow at (1.2, 0) and another one in the way at (0, 0)
function map(n = 81) {
  const z: number[][] = [];
  for (let j = 0; j < n; j += 1) {
    const y = -2 + (4 * j) / (n - 1);
    const row: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const x = -2 + (4 * i) / (n - 1);
      row.push(
        0.6 * Math.exp(-((x - 1.2) ** 2 + y ** 2) / (2 * 0.25 ** 2)) +
          Math.exp(-(x ** 2 + y ** 2) / (2 * 0.35 ** 2)) +
          0.05 * Math.exp(-(x ** 2 + y ** 2) / (2 * 1.2 ** 2))
      );
    }
    z.push(row);
  }
  return { bounds: [-2, 2, -2, 2], grid: { nx: n, ny: n, z } };
}
const TARGET = [[1.2, 0]];

test("0 at the start, near 1 at the target, negative further away", () => {
  const nav = navigationField(map(), TARGET, 4)!;
  const meter = new NeuralHikeMeter(TARGET, 0.2);
  // a noisy baseline around (-1.5, 0.6): its mean is the start
  for (const [dx, dy] of [
    [0, 0],
    [0.05, -0.02],
    [-0.04, 0.03],
    [-0.01, -0.01],
  ])
    meter.add(-1.5 + dx, 0.6 + dy);
  expect(meter.read(nav, -1.5, 0.6)).toEqual({
    progress: null,
    missing: "no_start",
  });
  meter.fix();
  const start = meter.start(nav)!;
  expect(start.missing).toBeNull();
  expect(start.x).toBeCloseTo(-1.5, 1);
  expect(start.time).toBeGreaterThan(0);
  expect(meter.read(nav, start.x, start.y).progress).toBeCloseTo(0, 6);
  expect(meter.read(nav, 1.1, 0.05).progress!).toBeGreaterThan(0.9);
  // halfway in time is somewhere between, and the way is monotone along it
  const mid = meter.read(nav, 0.2, 0.8).progress!;
  expect(mid).toBeGreaterThan(0.1);
  expect(mid).toBeLessThan(0.9);
  expect(meter.read(nav, -1.9, 1.5).progress!).toBeLessThan(0);
  // after fixing, positions no longer move the start
  meter.add(1, 1);
  expect(meter.start(nav)).toBe(start);
});

test("no map, a start on the target, or a stalled line: no progress, and why", () => {
  const nav = navigationField(map(), TARGET, 4)!;
  const empty = new NeuralHikeMeter(TARGET, 0.2);
  empty.fix();
  expect(empty.read(nav, 0, 0).missing).toBe("no_start");
  const noMap = new NeuralHikeMeter(TARGET, 0.2);
  noMap.add(-1, 0);
  noMap.fix();
  expect(noMap.read(null, 0, 0)).toEqual({ progress: null, missing: "no_map" });
  const there = new NeuralHikeMeter(TARGET, 0.2);
  there.add(1.25, 0.05);
  there.fix();
  expect(there.read(nav, 1, 0)).toEqual({
    progress: null,
    missing: "start_on_target",
  });
  // straight behind the hollow is a ridge: the lines around the start stand in
  const ridge = new NeuralHikeMeter(TARGET, 0.2);
  ridge.add(-1.5, 0);
  ridge.fix();
  expect(ridge.start(nav)!.missing).toBeNull();
  expect(ridge.read(nav, -1.5, 0)).toEqual({
    progress: null,
    missing: "stalls",
  });
});

test("several targets: progress runs to whichever is reached, without a jump between them", () => {
  const two = [
    [1.2, 0],
    [-1.2, 0],
  ];
  const nav = navigationField(map(), two, 0, 0.08)!;
  const meter = new NeuralHikeMeter(two, 0.2);
  meter.add(0, 1.8);
  meter.fix();
  const across = [-0.06, -0.03, 0.03, 0.06].map(
    (x) => meter.read(nav, x, 1.2).progress
  );
  const known = across.filter((v): v is number => v !== null);
  expect(known.length).toBeGreaterThanOrEqual(2);
  expect(Math.max(...known) - Math.min(...known)).toBeLessThan(0.1);
});
