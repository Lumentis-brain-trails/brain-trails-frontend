// Copied from brain-trails-app/src/features/hike/scene.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The trail to the flag as shapes on the picture of the person's island: where the
 * flag stands, the dots of the trail, and the places the walker passes through. No
 * renderer and no colour, so that it is tested without a device.
 *
 * The picture is one of two grounds, and a `Stage` is what both have in common: a box
 * of drawing units and the rule that puts a point of the map in it.
 *
 * - **The model** (`modelStage`): the picture of the island's 3D model. A point of the
 *   map is a point of the land (`landOf`: the island's own transform, and the ground's
 *   height there) seen by the picture's camera (`onModel`). So the trail follows the
 *   relief, the flag stands on its place, and what lies on the ground is seen as flat
 *   as the camera sees it (`lie`).
 * - **The flat island** (`flatStage`): the island from straight above, when there is no
 *   picture of its model. A point of the map is drawn with the island's own transform
 *   (`onPicture`), where the island draws its places.
 */
import { type FlatShapes, onPicture } from "@/components/island/flat";
import type { GroundKind } from "@/lib/hike/ground";
import { type Trail, alongTrail } from "@/lib/hike/trail";
import type { Terrain } from "@/lib/island";
import { type ModelFrame, landOf, lieOf, modelRatio, onModel } from "@/lib/islandPicture";

/** Drawing units between two dots of the trail, and a dot's radius. */
export const DOT_GAP = 17;
export const DOT_RADIUS = 4.4;
/** How near the flag's foot the walker comes, in drawing units: beside it, not on it. */
export const BESIDE_FLAG = 24;
/** Places along the trail the walker's glide is drawn through. */
export const WALK_STEPS = 48;
/**
 * The model's picture is this many drawing units wide: its island then fills about the
 * four hundred the flat island is across, so a dot, the flag and the walker are the
 * same size on either ground.
 */
export const MODEL_WIDTH = 420;

/** The walker's height on the picture, in points: small on their own island. */
export const WALKER = 62;
/** The cast's own frame (`Character`): 260 by 322, the feet six units above its foot. */
export const FIGURE = { width: 260, height: 322, feet: 6 } as const;

/** The flag, its foot at the origin: the pole, and the cloth flying to the right. */
export const FLAG = { pole: "M0 0 V-46", cloth: "M1 -46 L30 -36 L1 -26 Z" } as const;

/**
 * The soft shadow on the land under whoever stands on the model: an oval, darkest in
 * its middle and gone at its rim. `rx` is its half width as a share of the figure's
 * height, and it is `lie` times as high; it leans a little to the east (`lean`, a share
 * of the figure's height), where the model's sun throws every shadow. The flag's foot
 * has a small one, in drawing units.
 */
export const SHADOW = { rx: 0.27, lean: 0.07, opacity: 0.55, flag: 8 } as const;

/**
 * Room kept round the model's picture for what is drawn on it, in drawing units: a
 * flag on the highest ground reaches above the picture's own box.
 */
export const ROOM = 60;

export interface Stage {
  ground: GroundKind;
  /** `x y width height` of the picture, and its two sides apart for the layout. */
  viewBox: string;
  width: number;
  height: number;
  /** How flat a disc that lies on the ground is seen: 1 from straight above. */
  lie: number;
  /** A point of the map on the picture, in drawing units. */
  at(x: number, y: number): { x: number; y: number };
}

export interface TrailShapes {
  /** The trail's dots, one path; they stop short of the flag's foot. */
  dots: string;
  count: number;
  /** Where the flag stands, in drawing units. */
  flag: { x: number; y: number };
  /** Where the walker's feet are at each of `WALK_STEPS + 1` even shares of the way. */
  steps: { x: number; y: number }[];
  /** The flag is to the walker's left: they are drawn facing it. */
  leftward: boolean;
}

const n1 = (v: number) => v.toFixed(1);

/** A dot lying on the ground: a disc from above, an oval from the model's camera. */
function dot(cx: number, cy: number, rx: number, ry: number): string {
  return `M${n1(cx - rx)} ${n1(cy)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(2 * rx)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-2 * rx)} 0Z`;
}

/** The flat island as the trail's ground: its own box and its own transform. */
export function flatStage(
  terrain: Terrain,
  shapes: Pick<FlatShapes, "viewBox" | "width" | "height">
): Stage {
  return {
    ground: "flat",
    viewBox: shapes.viewBox,
    width: shapes.width,
    height: shapes.height,
    lie: 1,
    at: (x, y) => onPicture(terrain, x, y),
  };
}

/**
 * The picture of the island's model as the trail's ground: a point of the map is the
 * land there, height and all, seen by the camera that took the picture.
 */
export function modelStage(terrain: Terrain, frame: ModelFrame): Stage {
  const width = MODEL_WIDTH;
  const height = MODEL_WIDTH / modelRatio(frame);
  return {
    ground: "model",
    viewBox: `0 0 ${n1(width)} ${n1(height)}`,
    width,
    height,
    lie: lieOf(frame),
    at: (x, y) => {
      const seen = onModel(frame, landOf(terrain, x, y));
      return { x: seen.left * width, y: seen.top * height };
    },
  };
}

/** Where a point of the map is on the picture, in drawing units. */
export function flagOnPicture(
  stage: Stage,
  point: readonly number[]
): { x: number; y: number } {
  return stage.at(point[0], point[1]);
}

/** The trail on the picture: its dots an even step apart, and the walker's way. */
export function trailShapes(stage: Stage, trail: Trail): TrailShapes {
  const way = trail.points.map((p) => stage.at(p.x, p.y));
  const flag = way[way.length - 1];
  const dots: string[] = [];
  let since = DOT_GAP; // the first dot is where the walker starts
  for (let k = 0; k < way.length; k += 1) {
    if (k > 0) since += Math.hypot(way[k].x - way[k - 1].x, way[k].y - way[k - 1].y);
    if (since < DOT_GAP) continue;
    // the flag's own foot says where the trail ends
    if (Math.hypot(way[k].x - flag.x, way[k].y - flag.y) < DOT_GAP * 0.8) continue;
    since = 0;
    dots.push(dot(way[k].x, way[k].y, DOT_RADIUS, DOT_RADIUS * stage.lie));
  }
  const steps = alongTrail(trail, WALK_STEPS).map((p) => stage.at(p.x, p.y));
  // at the flag the walker stands beside it, not on it: the last of the way is not
  // stepped onto, so the flag is still seen when it is reached
  let stop = steps.length - 1;
  while (
    stop > 0 &&
    Math.hypot(steps[stop].x - flag.x, steps[stop].y - flag.y) < BESIDE_FLAG
  )
    stop -= 1;
  for (let k = stop + 1; k < steps.length; k += 1) steps[k] = steps[stop];
  return {
    dots: dots.join(""),
    count: dots.length,
    flag,
    steps,
    leftward: flag.x < way[0].x,
  };
}

/** A drawing point as a share of the picture's box, 0 to 1 from its left and its top. */
export function shareOf(
  shapes: Pick<Stage, "viewBox">,
  point: { x: number; y: number }
): { left: number; top: number } {
  const [x, y, width, height] = shapes.viewBox.split(" ").map(Number);
  return { left: (point.x - x) / width, top: (point.y - y) / height };
}
