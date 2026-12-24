import { expect, test } from "vitest";
import type { QualityLevel } from "@/lib/muse/quality";
import { pointToFix, restIsPoor, touching } from "./restContact";

const levels = (over: Record<string, QualityLevel> = {}) =>
  Object.fromEntries(
    ["TP9", "AF7", "AF8", "TP10"].map((c) => [c, { level: over[c] ?? "good" }])
  ) as Parameters<typeof touching>[0];

test("a blink on the forehead is not a headband off, with the eyes open", () => {
  expect(touching(levels(), "closed")).toBe(true);
  expect(touching(levels({ AF7: "noisy" }), "open")).toBe(true);
  expect(touching(levels({ AF7: "noisy" }), "closed")).toBe(false);
  expect(touching(levels({ TP9: "noisy" }), "open")).toBe(false);
  expect(touching(levels({ AF8: "flat" }), "open")).toBe(false);
});

test("a rest is poor when less than thirty seconds of it touched", () => {
  expect(restIsPoor(0, 60)).toBe(false);
  expect(restIsPoor(30, 60)).toBe(false);
  expect(restIsPoor(31, 60)).toBe(true);
  // a short one, on our own builds: half of it
  expect(restIsPoor(4, 10)).toBe(false);
  expect(restIsPoor(6, 10)).toBe(true);
});

test("one point is seen to at a time, the forehead first", () => {
  expect(pointToFix(levels())).toBeNull();
  expect(pointToFix(levels({ TP10: "flat", AF8: "unknown" }))).toEqual({
    channel: "AF8",
    level: "unknown",
  });
  expect(pointToFix(levels({ TP10: "flat" }))?.channel).toBe("TP10");
});
