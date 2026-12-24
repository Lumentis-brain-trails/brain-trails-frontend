// Copied from brain-trails-app/src/lib/hike/walk.test.ts by `npm run twins`: the app is the source.
// Never edited here.
import { describe, expect, test } from "vitest";
import { MAX_LUMINANCE_RATE, maxFlashesPerSecond } from "@/lib/neurofeedback/picture";

import { MAX_PLACE_RATE, TAU_S, Walk, ease, placeOf } from "./walk";

describe("where a reading puts the walker", () => {
  test("the progress is the place, between the start and the flag", () => {
    expect(placeOf(0, 0.5)).toBe(0);
    expect(placeOf(0.37, 0)).toBe(0.37);
    expect(placeOf(1, 0)).toBe(1);
  });

  test("past the flag is the flag", () => {
    expect(placeOf(1.4, 0.2)).toBe(1);
  });

  test("further away than the start is the start: the walker waits there", () => {
    expect(placeOf(-0.01, 0.6)).toBe(0);
    expect(placeOf(-3, 0.6)).toBe(0);
  });

  test("no reading holds the last place", () => {
    expect(placeOf(null, 0.42)).toBe(0.42);
    expect(placeOf(undefined, 0.42)).toBe(0.42);
    expect(placeOf(Number.NaN, 0.42)).toBe(0.42);
    expect(placeOf(Number.POSITIVE_INFINITY, 0.42)).toBe(0.42);
  });
});

/** The walker's place every quarter second, a reading a second. */
function walked(readings: (number | null)[], dt = 0.25): number[] {
  const walk = new Walk();
  const places: number[] = [];
  for (const reading of readings) {
    walk.read(reading);
    for (let t = 0; t < 1 - 1e-9; t += dt) places.push(walk.step(dt));
  }
  return places;
}

describe("the walker's pace", () => {
  test("it glides to a place a little ahead, as the plane does", () => {
    const walk = new Walk();
    walk.read(0.03);
    // a small change is covered by the easing alone, well inside the limit
    expect(walk.step(0.25)).toBeCloseTo(ease(0, 0.03, 0.25, TAU_S), 12);
    for (let k = 0; k < 40; k += 1) walk.step(0.25);
    expect(walk.place).toBeCloseTo(0.03, 5);
  });

  test("a far place is walked to, never jumped to", () => {
    const places = walked(Array(30).fill(1));
    // a second in: no further than the limit allows
    expect(places[3]).toBeCloseTo(MAX_PLACE_RATE, 10);
    expect(places[3]).toBeLessThan(0.06);
    // the whole trail takes twenty seconds, and then the walker is at the flag
    expect(places[4 * 19]).toBeLessThan(1);
    expect(places.at(-1)).toBeCloseTo(1, 2);
  });

  test("it never moves faster than its limit, whatever the readings do", () => {
    const wild = Array.from({ length: 120 }, (_, k) => (k % 2 === 0 ? 1 : 0));
    const places = walked(wild, 0.25);
    let fastest = 0;
    for (let k = 1; k < places.length; k += 1)
      fastest = Math.max(fastest, Math.abs(places[k] - places[k - 1]) / 0.25);
    expect(fastest).toBeLessThanOrEqual(MAX_PLACE_RATE + 1e-12);
    // well under the picture's luminance limit: a sixth of it
    expect(MAX_PLACE_RATE).toBeLessThanOrEqual(MAX_LUMINANCE_RATE / 6 + 1e-12);
  });

  test("nothing flashes: even were the place the picture's own light", () => {
    // the hardest case for the eyes: a reading that flips every second, for two
    // minutes, taken as if the whole picture's luminance followed the walker
    const flipping = Array.from({ length: 120 }, (_, k) => (k % 2 === 0 ? 1 : 0));
    expect(maxFlashesPerSecond(walked(flipping, 0.25), 0.25)).toBe(0);
    // and a slower swing, the whole trail up and down
    const swinging = Array.from({ length: 240 }, (_, k) =>
      Math.floor(k / 30) % 2 === 0 ? 1 : 0
    );
    expect(maxFlashesPerSecond(walked(swinging, 0.25), 0.25)).toBeLessThanOrEqual(1);
  });

  test("a missing reading holds the walker; a reading below the start sends them back to it, no further", () => {
    const walk = new Walk();
    walk.read(0.3);
    for (let k = 0; k < 80; k += 1) walk.step(0.25);
    expect(walk.place).toBeCloseTo(0.3, 4);
    walk.read(null);
    for (let k = 0; k < 40; k += 1) walk.step(0.25);
    expect(walk.goal).toBe(0.3);
    expect(walk.place).toBeCloseTo(0.3, 4);
    walk.read(-0.8);
    for (let k = 0; k < 80; k += 1) walk.step(0.25);
    expect(walk.goal).toBe(0);
    expect(walk.place).toBeGreaterThanOrEqual(0);
    expect(walk.place).toBeCloseTo(0, 4);
  });

  test("no time, no move", () => {
    const walk = new Walk();
    walk.read(1);
    expect(walk.step(0)).toBe(0);
    expect(walk.step(-1)).toBe(0);
  });
});
