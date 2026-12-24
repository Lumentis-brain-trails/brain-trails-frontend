import { describe, expect, test } from "vitest";
import { PALETTE } from "@/components/glass/tokens";
import { type PackLevel, packAt } from "@/lib/streak";

import {
  FAMILY_BOX,
  FINE_FROM,
  GROUND,
  LINE,
  LINE_MIN_POINTS,
  PACK_LEVELS,
  type PackArt,
  SCENE,
  TENT_ART,
  WIDEST_FOR_HEIGHT,
  gearArt,
  lineAt,
  packArt,
  paintOf,
  sceneLayout,
  shapesAt,
} from "./shapes";

const paint = {
  colour: (tone: keyof typeof PALETTE) => PALETTE[tone],
  ink: "INK",
  paper: "PAPER",
};
const everyArt: [string, PackArt][] = [
  ...PACK_LEVELS.map((level): [string, PackArt] => [
    `pack ${level}`,
    packArt(level),
  ]),
  ["the tent", TENT_ART],
  ...packAt(8).gear.map((gear): [string, PackArt] => [gear, gearArt(gear)]),
];

describe("the eight packs", () => {
  test("one for each level, each a drawing of its own", () => {
    expect(PACK_LEVELS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const drawings = PACK_LEVELS.map((level) =>
      packArt(level)
        .shapes.map((shape) => shape.d)
        .join("|")
    );
    expect(new Set(drawings).size).toBe(8);
  });

  test("each is richer than the one before: more is drawn", () => {
    // the sack is a thing of its own; from the day pack on, every level adds shapes
    for (const level of [3, 4, 5, 6, 7, 8] as PackLevel[])
      expect(packArt(level).shapes.length).toBeGreaterThan(
        packArt((level - 1) as PackLevel).shapes.length
      );
  });

  test("a pack of the same size holds every shape of the one before it", () => {
    // 2 to 4 are the day pack, 5 and 6 the hiking pack, 7 and 8 the trekking pack
    for (const [before, after] of [
      [2, 3],
      [3, 4],
      [5, 6],
      [7, 8],
    ] as [PackLevel, PackLevel][]) {
      const held = new Set(packArt(after).shapes.map((shape) => shape.d));
      for (const shape of packArt(before).shapes)
        expect(held.has(shape.d)).toBe(true);
    }
  });

  test("a larger pack is never lower or narrower than the one before", () => {
    for (const level of [2, 3, 4, 5, 6, 7, 8] as PackLevel[]) {
      const now = packArt(level).box;
      const before = packArt((level - 1) as PackLevel).box;
      expect(now.h).toBeGreaterThanOrEqual(before.h);
      if (level > 2) expect(now.w).toBeGreaterThanOrEqual(before.w);
    }
  });

  test("all stand on one ground, inside the family's box", () => {
    for (const level of PACK_LEVELS) {
      const box = packArt(level).box;
      expect(box.y + box.h).toBeGreaterThanOrEqual(GROUND);
      expect(box.y + box.h).toBeLessThanOrEqual(GROUND + 3);
      expect(box.x).toBeGreaterThanOrEqual(FAMILY_BOX.x);
      expect(box.y).toBeGreaterThanOrEqual(FAMILY_BOX.y);
      expect(box.x + box.w).toBeLessThanOrEqual(
        FAMILY_BOX.x + FAMILY_BOX.w + 0.11
      );
      expect(box.y + box.h).toBeLessThanOrEqual(
        FAMILY_BOX.y + FAMILY_BOX.h + 0.11
      );
      expect(box.w / box.h).toBeLessThanOrEqual(WIDEST_FOR_HEIGHT);
    }
  });
});

describe("how a pack is painted", () => {
  test.each(everyArt)(
    "%s: only the palette's colours, by name",
    (_name, art) => {
      expect(art.shapes.length).toBeGreaterThan(0);
      for (const shape of art.shapes) {
        // a shape is closed (a fill) or a line, never both and never neither
        expect(shape.fill === undefined).not.toBe(shape.line === undefined);
        for (const tone of [shape.fill, shape.line])
          if (tone !== undefined && tone !== "ink")
            expect(PALETTE[tone]).toMatch(/^#/);
        // the palette has no red, and a pack does not use its two ambers of warning
        expect(["warm", "alarm"]).not.toContain(shape.fill);
        // path data, and nothing that is not a number
        expect(shape.d).toMatch(/^M[\d\s.,\-MLHVCQAZ]+$/);
      }
    }
  );

  test.each(everyArt)(
    "%s in outline: the ink's line and the paper, nothing else",
    (_n, art) => {
      for (const shape of art.shapes) {
        const painted = paintOf(shape, "outline", LINE, paint);
        expect(painted.stroke).toBe("INK");
        expect(painted.fill).toBe(shape.fill ? "PAPER" : "none");
      }
    }
  );

  test.each(everyArt)(
    "%s in colour: every closed shape filled, outlined in the ink",
    (_n, art) => {
      for (const shape of art.shapes) {
        const painted = paintOf(shape, "full", LINE, paint);
        if (shape.fill) {
          expect(painted.fill).toBe(PALETTE[shape.fill]);
          expect(painted.stroke).toBe("INK");
        } else {
          expect(painted.fill).toBe("none");
          expect(painted.stroke).toBe(
            shape.line && shape.line !== "ink" ? PALETTE[shape.line] : "INK"
          );
        }
      }
    }
  );

  test("the two states differ by more than a colour: the same lines, the paper inside", () => {
    for (const level of PACK_LEVELS) {
      const art = packArt(level);
      const full = art.shapes.map((shape) =>
        paintOf(shape, "full", LINE, paint)
      );
      const outline = art.shapes.map((shape) =>
        paintOf(shape, "outline", LINE, paint)
      );
      expect(outline.map((p) => p.d)).toEqual(full.map((p) => p.d));
      expect(
        outline.every((p) => p.fill === "PAPER" || p.fill === "none")
      ).toBe(true);
      expect(full.some((p) => p.fill !== "none" && p.fill !== "PAPER")).toBe(
        true
      );
    }
  });

  test("the outline keeps a weight that is seen, however small the pack", () => {
    // beside the bell a pack is about 32 points high, in a line of text about 24
    for (const level of PACK_LEVELS)
      for (const height of [24, 32, 92, 220]) {
        const scale = height / packArt(level).box.h;
        expect(lineAt(scale) * scale).toBeGreaterThanOrEqual(
          LINE_MIN_POINTS - 1e-9
        );
        expect(lineAt(scale)).toBeGreaterThanOrEqual(LINE);
      }
    expect(lineAt(3)).toBe(LINE);
  });

  test("small, a pack leaves out its fine details and keeps the rest", () => {
    for (const level of PACK_LEVELS) {
      const art = packArt(level);
      const bold = art.shapes.filter((shape) => !shape.fine);
      expect(shapesAt(art, FINE_FROM)).toEqual(art.shapes);
      expect(shapesAt(art, FINE_FROM - 0.01)).toEqual(bold);
      // what tells one level from the one before is never a fine detail
      if (level > 2)
        expect(bold.length).toBeGreaterThan(
          packArt((level - 1) as PackLevel).shapes.filter(
            (shape) => !shape.fine
          ).length
        );
    }
  });
});

describe("the pack on the land", () => {
  test("it stands on the scene's ground, inside the picture, and grows with the level", () => {
    let before = 0;
    for (const level of PACK_LEVELS) {
      const art = packArt(level);
      const { pack } = sceneLayout(level);
      const high = art.box.h * pack.scale;
      expect(pack.y + high).toBeCloseTo(SCENE.foot, 0);
      expect(pack.y).toBeGreaterThanOrEqual(0);
      expect(pack.x).toBeGreaterThanOrEqual(0);
      expect(pack.x + art.box.w * pack.scale).toBeLessThanOrEqual(SCENE.width);
      // large: at least half the picture's height
      expect(high).toBeGreaterThanOrEqual(SCENE.height / 2);
      // each taller than the one before, but the last, which leaves room to its tent
      if (level < 8) expect(high).toBeGreaterThanOrEqual(before);
      before = high;
    }
  });

  test("the tent stands beside the last pack only, on the same land", () => {
    for (const level of PACK_LEVELS) {
      const { tent } = sceneLayout(level);
      if (level < 8) expect(tent).toBeNull();
      else {
        expect(tent).not.toBeNull();
        if (!tent) continue;
        expect(tent.art).toBe(TENT_ART);
        expect(tent.x + TENT_ART.box.w * tent.scale).toBeLessThanOrEqual(
          SCENE.width
        );
        expect(tent.y).toBeGreaterThanOrEqual(0);
        expect(tent.y + TENT_ART.box.h * tent.scale).toBeLessThanOrEqual(
          SCENE.height
        );
      }
    }
  });
});
