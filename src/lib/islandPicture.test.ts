/**
 * The island's picture as this site reads it. The module is the phone app's
 * (`npm run twins`), whose own test stands on its test world; this one holds the same
 * rules on the invented person of `landscape.fixture.ts`.
 */
import { describe, expect, it } from "vitest";
import { HALF_WIDTH, WATER_Y, terrainOf } from "@/lib/island";
import { makePerson } from "@/lib/landscape.fixture";
import {
  type ModelFrame,
  landOf,
  lieOf,
  modelRatio,
  onModel,
  pictureOf,
} from "./islandPicture";

const { island } = makePerson({ sessions: 12, n: 60 });
const FRAME: ModelFrame = {
  width: 1400,
  height: 1050,
  crop: [67, 168, 1306, 961],
  camera: {
    ortho_scale: 8.9,
    elevation_deg: 40,
    target_z: 0.35,
    across: 0.6,
    up: 0.6,
  },
};
const sent = (over: Record<string, unknown> = {}) => ({
  url: "https://files.example/island.webp",
  ...FRAME,
  epoch: island.epoch,
  ...over,
});

describe("a point of the land on the picture", () => {
  it("is found by the backend's own rule", () => {
    // IslandPictureOut's docstring, worked by hand for one point
    const spot = { x: 1.5, y: 0.8, z: -2 };
    const { camera, crop, width, height } = FRAME;
    const elevation = (camera.elevation_deg * Math.PI) / 180;
    const scale = width / camera.ortho_scale;
    const px = width / 2 + spot.x * camera.across * scale;
    const py =
      height / 2 -
      (-spot.z * camera.across * Math.sin(elevation) +
        (spot.y * camera.up - camera.target_z) * Math.cos(elevation)) *
        scale;
    const found = onModel(FRAME, spot);
    expect(found.left).toBeCloseTo((px - crop[0]) / (crop[2] - crop[0]), 12);
    expect(found.top).toBeCloseTo((py - crop[1]) / (crop[3] - crop[1]), 12);
  });

  it("goes right to the east, up to the north, and up with the ground", () => {
    const at = (x: number, y: number, z: number) => onModel(FRAME, { x, y, z });
    expect(at(2, 0, 0).left).toBeGreaterThan(at(-2, 0, 0).left);
    expect(at(0, 0, -2).top).toBeLessThan(at(0, 0, 2).top);
    expect(at(0, 1, 0).top).toBeLessThan(at(0, 0, 0).top);
  });

  it("keeps every place of the island on the picture", () => {
    const terrain = terrainOf(island);
    for (const spot of Object.values(terrain.spots)) {
      const { left, top } = onModel(FRAME, spot);
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThan(1);
      expect(top).toBeGreaterThan(0);
      expect(top).toBeLessThan(1);
    }
  });

  it("says the picture's shape, and how flat the ground is seen", () => {
    expect(modelRatio(FRAME)).toBeCloseTo((1306 - 67) / (961 - 168), 12);
    expect(lieOf(FRAME)).toBeCloseTo(Math.sin((40 * Math.PI) / 180), 12);
    expect(
      lieOf({ ...FRAME, camera: { ...FRAME.camera, elevation_deg: 90 } })
    ).toBe(1);
  });
});

describe("a point of the map as a point of the land", () => {
  const terrain = terrainOf(island);
  const [x0, x1, y0, y1] = island.bounds;

  it("stands on the ground, never under the water", () => {
    for (const [fx, fy] of [
      [0.5, 0.5],
      [0.3, 0.7],
      [0.8, 0.2],
    ]) {
      const land = landOf(terrain, x0 + fx * (x1 - x0), y0 + fy * (y1 - y0));
      expect(land.y).toBeGreaterThanOrEqual(WATER_Y);
      expect(Math.hypot(land.x, land.z)).toBeLessThan(HALF_WIDTH);
    }
  });

  it("brings a point off the island to just inside its rim", () => {
    const far = landOf(terrain, x1 + 10 * (x1 - x0), y0);
    const reach = Math.hypot(far.x, far.z);
    expect(reach).toBeLessThanOrEqual(
      terrain.rim(Math.atan2(far.z, far.x)) - 0.35 + 1e-9
    );
  });
});

describe("the picture an island's answer carries", () => {
  it("is taken whole, with its numbers", () => {
    expect(
      pictureOf({ epoch: island.epoch, picture: sent() as never })
    ).toEqual(sent());
  });

  it("is no picture when the answer has none", () => {
    expect(pictureOf({ epoch: island.epoch })).toBeNull();
    expect(pictureOf({ epoch: island.epoch, picture: null })).toBeNull();
  });

  it.each([
    ["of another drawing of the map", { epoch: island.epoch + 1 }],
    ["with a link that is not one", { url: "javascript:alert(1)" }],
    ["with a link to a file of the device", { url: "file:///tmp/a.webp" }],
    ["with a size that is none", { width: 0 }],
    ["cut outside its own frame", { crop: [0, 0, 1500, 961] }],
    ["cut to nothing", { crop: [67, 168, 67, 961] }],
    ["with a number missing", { camera: { ...FRAME.camera, up: undefined } }],
    ["seen from the side", { camera: { ...FRAME.camera, elevation_deg: 0 } }],
    ["seen from below", { camera: { ...FRAME.camera, elevation_deg: -30 } }],
  ])("is no picture %s", (_why, over) => {
    expect(
      pictureOf({ epoch: island.epoch, picture: sent(over) as never })
    ).toBeNull();
  });
});
