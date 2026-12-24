// Copied from brain-trails-app/src/features/island/flat.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The island from above, as shapes: what the flat picture is made of, with no renderer
 * and no colour. The ground is cut into rings by kind (meadow, wood, mountain with its
 * slope and snow, the lake with its sand, the mist), and what stands on it is thinned to
 * what a phone's width can show.
 *
 * The webapp's flat picture (`FlatIsland.tsx`, the one a browser without WebGL gets)
 * computes the same shapes inside its component; here they are apart, so that they are
 * tested without a device. One difference, for the phone: everything of one colour is
 * one path (all the trees of a tone, all the flowers of a tone), so a wood is two
 * shapes to draw and not a hundred and fifty.
 */
import { rings, ringsPath } from "@/lib/contours";
import { HALF_WIDTH, type Terrain, type Thing, WATER_Y } from "@/lib/island";

/** Drawing units per world unit: the island is four hundred across. */
export const UNIT = 40;
/** Grid points per side the ground is read at before it is cut into rings. */
const N = 60;
/** Room under the island for its side, in drawing units. */
const SIDE = 26;

/**
 * At most this many of each are drawn: from above, one tree in two is a wood already,
 * and a meadow is told by a few flowers, not by a pattern of dots.
 */
export const MOST = { trees: 120, flowers: 60, clouds: 70 } as const;
export const FLOWER_TONES = 3;

export interface FlatShapes {
  /** `x y width height` of the picture, and its two sides apart for the layout. */
  viewBox: string;
  width: number;
  height: number;
  /** The rim, closed. Drawn three times: the foot, the side, the ground. */
  outline: string;
  /** How far down the side and the foot are drawn. */
  side: number;
  foot: number;
  /** The ground by kind, each a path filled with the even-odd rule; "" when there is none. */
  ground: {
    meadow: string;
    wood: string;
    mountain: string;
    slope: string;
    snow: string;
    sand: string;
    water: string;
    mist: string;
  };
  /** One path per tone: the darker trees and the lighter, the flowers by colour. */
  trees: [string, string];
  flowers: string[];
  clouds: [string, string];
  /** The last session's path, one path of beads; "" without one. */
  beads: string;
  /** How many of each went into the paths above. */
  count: { trees: number; flowers: number; clouds: number; beads: number };
}

const n1 = (v: number) => v.toFixed(1);

/** Evenly thinned to at most `most`. */
export function some<T>(all: readonly T[], most: number): T[] {
  const step = Math.max(1, Math.ceil(all.length / most));
  return all.filter((_, k) => k % step === 0);
}

/** A disc, or an oval, as a closed path. */
function oval(cx: number, cy: number, rx: number, ry = rx): string {
  return `M${n1(cx - rx)} ${n1(cy)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(2 * rx)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-2 * rx)} 0Z`;
}

/** A tree seen a little from the south: a triangle standing on its place. */
function tree(t: Thing): string {
  return `M${n1(t.x * UNIT)} ${n1(t.z * UNIT - 19 * t.s)}l${n1(8.5 * t.s)} ${n1(23 * t.s)}h${n1(-17 * t.s)}Z`;
}

/**
 * The shapes, a piece of work at a time: reading the ground at every point is slow on a
 * phone (a few thousand points, each asking the terrain several things), so whoever
 * draws takes one step per turn and the screen stays alive in between. The last step
 * returns the shapes.
 */
export function* flatSteps(
  terrain: Terrain,
  beads: readonly { x: number; z: number }[] = []
): Generator<void, FlatShapes> {
  const wide = HALF_WIDTH * 1.12;
  const deep = terrain.halfDepth * 1.12;
  const at = (k: number, half: number) => -half + (2 * half * k) / (N - 1);
  const field = (f: (x: number, z: number) => number) =>
    Array.from({ length: N }, (_, j) =>
      Array.from({ length: N }, (_, i) => f(at(i, wide), at(j, deep)))
    );
  const path = (grid: number[][], level: number) =>
    ringsPath(rings(grid, level), (i, j) => [at(i, wide) * UNIT, at(j, deep) * UNIT]);
  const share = (kind: "meadow" | "wood" | "mist") =>
    path(
      field((x, z) => terrain.share(kind, x, z)),
      0.5
    );
  const meadow = share("meadow");
  yield;
  const wood = share("wood");
  yield;
  const mist = share("mist");
  yield;
  const rock = field((x, z) => terrain.share("mountain", x, z));
  const shore = field((x, z) => terrain.shore(x, z));
  yield;
  // the ground's height is the costly reading: asked only on a mountain and in a lake
  const height = rock.map((row, j) =>
    row.map((r, i) => (r > 0.4 ? terrain.height(at(i, wide), at(j, deep)) : -1))
  );
  const top = Math.max(0.01, ...height.map((row) => Math.max(...row)));
  const water = shore.map((row, j) =>
    row.map((s, i) => (s > 0 ? WATER_Y - terrain.height(at(i, wide), at(j, deep)) : -1))
  );
  yield;
  const outline = Array.from({ length: 180 }, (_, k) => {
    const a = (k / 180) * Math.PI * 2;
    const r = terrain.rim(a) * UNIT;
    return `${k === 0 ? "M" : "L"}${n1(Math.cos(a) * r)} ${n1(Math.sin(a) * r)}`;
  }).join("");

  // the far trees first: a nearer one stands in front
  const trees = some(
    [...terrain.trees].sort((a, b) => a.z - b.z),
    MOST.trees
  );
  const flowers = some(terrain.flowers, MOST.flowers);
  const clouds = some(terrain.clouds, MOST.clouds);
  const flowerTone = (tone: number) => Math.floor(tone * FLOWER_TONES) % FLOWER_TONES;
  const all = (things: readonly Thing[], draw: (t: Thing) => string) =>
    things.map(draw).join("");
  const cloud = (c: Thing) => oval(c.x * UNIT, c.z * UNIT, 21 * c.s, 13 * c.s);
  const width = 2 * wide * UNIT;
  const tall = 2 * deep * UNIT + SIDE;
  return {
    viewBox: `${n1(-wide * UNIT)} ${n1(-deep * UNIT)} ${n1(width)} ${n1(tall)}`,
    width,
    height: tall,
    outline: `${outline}Z`,
    side: 14,
    foot: 24,
    ground: {
      meadow,
      wood,
      mountain: path(rock, 0.5),
      slope: path(height, top * 0.35),
      snow: top > 0.9 ? path(height, top * 0.66) : "",
      sand: path(shore, 0.04),
      water: path(water, 0),
      mist,
    },
    trees: [
      all(
        trees.filter((t) => t.tone <= 0.5),
        tree
      ),
      all(
        trees.filter((t) => t.tone > 0.5),
        tree
      ),
    ],
    flowers: Array.from({ length: FLOWER_TONES }, (_, tone) =>
      all(
        flowers.filter((f) => flowerTone(f.tone) === tone),
        (f) => oval(f.x * UNIT, f.z * UNIT, 3.6)
      )
    ),
    clouds: [
      all(
        clouds.filter((c) => c.tone <= 0.5),
        cloud
      ),
      all(
        clouds.filter((c) => c.tone > 0.5),
        cloud
      ),
    ],
    beads: beads.map((b) => oval(b.x * UNIT, b.z * UNIT, 3)).join(""),
    count: {
      trees: trees.length,
      flowers: flowers.length,
      clouds: clouds.length,
      beads: beads.length,
    },
  };
}

/** The same, all at once: for tests, and for whoever can wait. */
export function flatShapes(
  terrain: Terrain,
  beads: readonly { x: number; z: number }[] = []
): FlatShapes {
  const steps = flatSteps(terrain, beads);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/**
 * The picture's width over its height, known before anything is drawn (the terrain's
 * own rule for an island's depth): the page keeps its room while the island is made.
 */
export function flatRatio(bounds: readonly number[]): number {
  const [x0, x1, y0, y1] = bounds;
  const depth = Math.min(1.05, Math.max(0.7, (y1 - y0) / (x1 - x0)));
  const wide = 2 * HALF_WIDTH * 1.12 * UNIT;
  return wide / (wide * depth + SIDE);
}

/**
 * A point of the map (`x`, `y` within the island's `bounds`) on the picture, in drawing
 * units: the island's own transform (`Terrain.toWorld`, then `UNIT`), which is what
 * puts a place's flag and a path's beads where they are. The island and `GET
 * /landscape` are the same map (the same bounds, grid and epoch), so a point of that
 * map is drawn with this and nothing else. A point off the island is brought to just
 * inside its rim, as a path's beads are (`beads` in `lib/island.ts`).
 */
export function onPicture(
  terrain: Terrain,
  x: number,
  y: number
): { x: number; y: number } {
  const p = terrain.toWorld(x, y);
  const far = Math.hypot(p.x, p.z);
  const most = terrain.rim(Math.atan2(p.z, p.x)) - 0.35;
  const pull = far > most && far > 0 ? most / far : 1;
  return { x: p.x * pull * UNIT, y: p.z * pull * UNIT };
}

/** Where the flag stands for the chosen place, in drawing units; null with none chosen. */
export function flagAt(
  terrain: Terrain,
  chosen: string | null
): { x: number; y: number } | null {
  const spot = chosen ? terrain.spots[chosen] : undefined;
  return spot ? { x: spot.x * UNIT, y: spot.z * UNIT } : null;
}
