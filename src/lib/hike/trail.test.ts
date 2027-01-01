// Copied from brain-trails-app/src/lib/hike/trail.test.ts by `npm run twins`: the app is the source.
// Never edited here.
import { describe, expect, test } from "vitest";
import {
  type NavigationMap,
  flowDistance,
  navigationField,
} from "@/lib/neurofeedback/navigation";
import { NeuralHikeMeter, neuralHikeProgress } from "@/lib/neurofeedback/neuralHike";

import { alongTrail, pointAt, trailOf } from "./trail";

/**
 * The webapp's test map (`navigation.test.ts`): the target's hollow at (1.2, 0) and a
 * deeper one in the way, at (0, 0), on a 41 x 41 grid over [-2, 2]^2.
 */
function twoHollows(n = 41): NavigationMap {
  const z: number[][] = [];
  for (let j = 0; j < n; j += 1) {
    const row: number[] = [];
    const y = -2 + (4 * j) / (n - 1);
    for (let i = 0; i < n; i += 1) {
      const x = -2 + (4 * i) / (n - 1);
      const target = 0.6 * Math.exp(-((x - 1.2) ** 2 + y ** 2) / (2 * 0.25 ** 2));
      const wrong = Math.exp(-(x ** 2 + y ** 2) / (2 * 0.35 ** 2));
      const floor = 0.05 * Math.exp(-(x ** 2 + y ** 2) / (2 * 1.2 ** 2));
      row.push(Number((target + wrong + floor).toFixed(4)));
    }
    z.push(row);
  }
  return { bounds: [-2, 2, -2, 2], grid: { nx: n, ny: n, z } };
}

const TARGET = [[1.2, 0]];
const RADIUS = 0.3;

function startAt(
  nav: NonNullable<ReturnType<typeof navigationField>>,
  x: number,
  y: number
) {
  const meter = new NeuralHikeMeter(nav.points, RADIUS);
  meter.add(x, y);
  meter.fix();
  return meter.start(nav)!;
}

describe("the trail to the flag", () => {
  const nav = navigationField(twoHollows(), TARGET, 4)!;

  test.each([
    [-1.5, 0.3],
    [-1.2, -1.1],
    [0.4, 1.3],
    [1.6, 1.2],
  ])("from (%s, %s) its time is the meter's own, to the last digit", (x, y) => {
    const start = startAt(nav, x, y);
    const trail = trailOf(nav, start)!;
    const measured = flowDistance(nav, x, y)!;
    expect(measured.along).toBe(true);
    expect(trail.time).toBeCloseTo(measured.distance, 12);
    expect(trail.time).toBeCloseTo(start.time!, 12);
  });

  test("it starts where the run began and ends on the flag", () => {
    const trail = trailOf(nav, startAt(nav, -1.5, 0.3))!;
    expect(trail.points[0]).toEqual({ x: -1.5, y: 0.3 });
    expect(trail.points.at(-1)).toEqual({ x: 1.2, y: 0 });
    expect(trail.flag).toEqual({ x: 1.2, y: 0 });
    expect(trail.left[0]).toBeCloseTo(trail.time, 12);
    expect(trail.left.at(-1)).toBe(0);
    // the time still to go only falls along the way
    for (let k = 1; k < trail.left.length; k += 1)
      expect(trail.left[k]).toBeLessThan(trail.left[k - 1]);
  });

  test("it goes around the hollow that is not the flag's", () => {
    const trail = trailOf(nav, startAt(nav, -1.5, 0.05))!;
    const nearest = Math.min(...trail.points.map((p) => Math.hypot(p.x, p.y)));
    // the straight way would cross (0, 0); the trail keeps clear of its floor
    expect(nearest).toBeGreaterThan(0.25);
  });

  test("the walker's place is the progress: a point of the trail reads its own place back", () => {
    const start = startAt(nav, -1.5, 0.3);
    const trail = trailOf(nav, start)!;
    for (const place of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const p = pointAt(trail, place);
      const read = neuralHikeProgress(nav, start, p, RADIUS);
      // the line from a point of the trail is the rest of the trail, retraced from
      // there: the same time, up to the tracing's step
      expect(read.progress!).toBeCloseTo(place, 2);
    }
  });

  test("0 is the start, 1 the flag, and beyond either end is that end", () => {
    const trail = trailOf(nav, startAt(nav, -1.5, 0.3))!;
    expect(pointAt(trail, 0)).toEqual(trail.points[0]);
    expect(pointAt(trail, -2)).toEqual(trail.points[0]);
    expect(pointAt(trail, 1)).toEqual(trail.flag);
    expect(pointAt(trail, 7)).toEqual(trail.flag);
    const along = alongTrail(trail, 20);
    expect(along).toHaveLength(21);
    expect(along[0]).toEqual(trail.points[0]);
    expect(along[20]).toEqual(trail.flag);
  });

  test("with two flags the trail ends on the one its line reaches", () => {
    const two = navigationField(twoHollows(), [...TARGET, [-1.2, 1.2]], 4)!;
    const near = trailOf(two, startAt(two, -1.6, 1.5))!;
    expect(near.flag).toEqual({ x: -1.2, y: 1.2 });
    const far = trailOf(two, startAt(two, 1.7, -0.6))!;
    expect(far.flag).toEqual({ x: 1.2, y: 0 });
  });

  test("a start already at the flag has no trail", () => {
    const start = startAt(nav, 1.25, 0.05);
    expect(start.missing).toBe("start_on_target");
    expect(trailOf(nav, start)).toBeNull();
  });

  test("a start no line leaves has no trail", () => {
    expect(trailOf(nav, { x: 0, y: 0, time: null, missing: "start_stalls" })).toBeNull();
  });

  test("a start on a ridge takes a line from beside it, told on the meter's own time", () => {
    // no line of its own, by decree: the place is off the grid, its surroundings on it
    const edge = 2 + 0.05;
    const start = { x: edge, y: 0.4, time: 2.5, missing: null };
    const trail = trailOf(nav, start);
    expect(trail).not.toBeNull();
    expect(trail!.points[0]).toEqual({ x: edge, y: 0.4 });
    expect(trail!.left[0]).toBe(2.5);
    expect(trail!.time).toBe(2.5);
    expect(trail!.left.at(-1)).toBe(0);
    for (let k = 1; k < trail!.left.length; k += 1)
      expect(trail!.left[k]).toBeLessThanOrEqual(trail!.left[k - 1]);
  });
});
