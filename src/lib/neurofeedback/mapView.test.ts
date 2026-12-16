import { expect, test } from "vitest";
import { neurofeedbackConfigSchema } from "@/lib/protocol/blocks";
import { TrailBuffer, fitMap, glide, wellPixels } from "./mapView";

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
