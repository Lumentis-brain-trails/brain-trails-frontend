import { expect, test } from "vitest";
import { laneOpenByDefault } from "./DagCanvasTab";

test("a lane starts open only when it holds a recommended step, or Clean when empty", () => {
  expect(laneOpenByDefault("clean", false, 0)).toBe(true);
  expect(laneOpenByDefault("describe", false, 0)).toBe(false);
  expect(laneOpenByDefault("clean", false, 3)).toBe(false);
  expect(laneOpenByDefault("map", true, 3)).toBe(true);
});
