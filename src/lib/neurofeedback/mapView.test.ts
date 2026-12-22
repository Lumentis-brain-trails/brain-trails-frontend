import { expect, test } from "vitest";
import { neurofeedbackConfigSchema } from "@/lib/protocol/blocks";
import {
  TrailBuffer,
  exploredBounds,
  fitMap,
  glide,
  wellPixels,
} from "./mapView";

test("the map fills the largest centred square, y up", () => {
  const frame = fitMap([0, 10, 0, 10], 400, 300, 10);
  expect(frame.size).toBe(280);
  expect(frame.left).toBe(60);
  expect(frame.toPx(0, 0)).toEqual([60, 290]);
  expect(frame.toPx(10, 10)).toEqual([340, 10]);
  expect(frame.scale(1)).toBeCloseTo(28);
});

test("explored ground is coloured, darker when deeper, and the plateau left clear", () => {
  const ground = {
    bounds: [0, 1, 0, 1],
    grid: {
      nx: 3,
      ny: 2,
      z: [
        [1, 0.2, 0],
        [0.05, 0.6, 0.001],
      ],
    },
  };
  const { width, height, data } = wellPixels(ground, 1);
  expect([width, height]).toEqual([3, 2]);
  // drawn sharp: each cell is upsampled, not stretched by the browser
  const big = wellPixels(ground, 4);
  expect([big.width, big.height]).toEqual([9, 5]);
  const px = (i: number, j: number) => {
    const o = ((1 - j) * 3 + i) * 4; // row 0 of the image is the grid's top row
    return Array.from(data.slice(o, o + 4));
  };
  expect(px(2, 0)[3]).toBe(0); // never reached
  expect(px(0, 0)[3]).toBe(255);
  const brightness = (p: number[]) => p[0] + p[1] + p[2];
  // the peak (the deepest well) is darker than shallow ground
  expect(brightness(px(0, 0))).toBeLessThan(brightness(px(0, 1)));
});

test("the point glides: most of the way in a second, never past the goal", () => {
  let at: [number, number] = [0, 0];
  for (let i = 0; i < 60; i += 1) at = glide(at, [1, 2], 1 / 60);
  expect(at[0]).toBeGreaterThan(0.7);
  expect(at[0]).toBeLessThan(1);
  expect(at[1]).toBeCloseTo(2 * at[0], 9);
  expect(glide([0, 0], [1, 1], 0)).toEqual([0, 0]);
});

test("the trail keeps points a step apart, for its last seconds", () => {
  const trail = new TrailBuffer(0.1, 10);
  trail.add(0, 0, 0);
  trail.add(0.05, 0, 1); // too close
  trail.add(0.2, 0, 2);
  expect(trail.points.map((p) => p.x)).toEqual([0, 0.2]);
  trail.add(1, 0, 11);
  expect(trail.points.map((p) => p.t)).toEqual([2, 11]);
});

test("the map picture is a landscape block's only", () => {
  const targets = { points: [[0, 0]], radius: 1, epoch: 1 };
  expect(
    neurofeedbackConfigSchema.parse({
      signal: "landscape_region",
      feedback: "map",
      targets,
    }).feedback
  ).toBe("map");
  expect(() =>
    neurofeedbackConfigSchema.parse({ signal: "alpha", feedback: "map" })
  ).toThrow();
});

// a 41 x 41 map over [-10, 10]^2 with one explored bump around (5, 5)
function bump(): {
  bounds: number[];
  grid: { nx: number; ny: number; z: number[][] };
} {
  const n = 41;
  const z = Array.from({ length: n }, (_, j) =>
    Array.from({ length: n }, (_, i) => {
      const x = -10 + i * 0.5;
      const y = -10 + j * 0.5;
      return Math.exp(-((x - 5) ** 2 + (y - 5) ** 2) / 2);
    })
  );
  return { bounds: [-10, 10, -10, 10], grid: { nx: n, ny: n, z } };
}

test("the view frames the explored ground, not the whole map", () => {
  const [x0, x1, y0, y1] = exploredBounds(bump());
  expect(x1 - x0).toBeLessThan(12);
  expect(y1 - y0).toBeLessThan(12);
  expect(x0).toBeLessThan(5);
  expect(x1).toBeGreaterThan(5);
  expect(y0).toBeLessThan(5);
  expect(y1).toBeGreaterThan(5);
});

test("the view keeps the targets with their radius in it, clipped to the map", () => {
  const [x0, , y0] = exploredBounds(bump(), [[-6, -6]], 1);
  expect(x0).toBeLessThanOrEqual(-7);
  expect(y0).toBeLessThanOrEqual(-7);
  const whole = exploredBounds(bump(), [[-9.9, 9.9]], 3);
  expect(whole[0]).toBe(-10);
  expect(whole[3]).toBe(10);
});

test("nothing explored and no target: the whole map", () => {
  const flat = bump();
  flat.grid.z = flat.grid.z.map((r) => r.map(() => 0));
  expect(exploredBounds(flat)).toEqual([-10, 10, -10, 10]);
});
