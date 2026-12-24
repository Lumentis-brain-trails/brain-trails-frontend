// Copied from brain-trails-app/src/lib/islandPicture.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The person's island as a picture of its 3D model, and where a point of the land
 * falls on that picture.
 *
 * The model is built by `tools/blender/island.py` from the terrain the app computes
 * (`terrainOf` in `lib/island.ts`) and looked at by a camera that does not move: it
 * stands south of the island, looks north and down, and has no perspective (what is
 * further away is not smaller). So a point of the app's terrain is found on the picture
 * by five numbers of that camera and nothing else, and whatever the app draws on the
 * picture (a place's flag, the trail to the flag, who walks it) is placed by them.
 *
 * The picture comes from the backend with the island (`GET /landscape/island`,
 * `picture`), rendered there in the same look; a bench build carries the invented
 * person's (`src/bench/island3d.ts`). An island without one is drawn flat.
 *
 * World units are the terrain's: `x` to the east, `z` to the south, `y` up.
 *
 * Pure.
 */
import { type Island, type Terrain, WATER_Y } from "@/lib/island";

/** The camera that took the picture (Blender's, orthographic). */
export interface IslandCamera {
  /** How many of the model's units the picture's whole width shows. */
  ortho_scale: number;
  /** How far above the horizon the camera stands, in degrees; it looks north. */
  elevation_deg: number;
  /** The height it looks at, in the model's units. */
  target_z: number;
  /** The app's world to the model's: along the ground, and up. */
  across: number;
  up: number;
}

/** What it takes to find a point on a picture: the render's size, the part kept, the camera. */
export interface ModelFrame {
  /** The render's size in pixels, before anything was cut away. */
  width: number;
  height: number;
  /** The part of the render the picture is: `[x0, y0, x1, y1]`, in its pixels. */
  crop: readonly number[];
  camera: IslandCamera;
}

/** The picture as the backend sends it with the island (`IslandOut.picture`). */
export interface IslandPicture extends ModelFrame {
  /** Where the picture is fetched, by anybody who has the link. */
  url: string;
  /** The drawing of the map it is a picture of. */
  epoch: number;
}

/** A picture the app can show: the backend's by its link, or one a bench build carries. */
export interface ModelPicture extends ModelFrame {
  source: number | { uri: string };
  epoch: number;
}

/**
 * Where a point of the terrain falls on the picture, as shares of its width and its
 * height (0 to 1 from the left and from the top; outside that, off the picture).
 */
export function onModel(
  frame: ModelFrame,
  spot: { x: number; y: number; z: number }
): { left: number; top: number } {
  const { camera, crop } = frame;
  const elevation = (camera.elevation_deg * Math.PI) / 180;
  // the model's own axes: east, north, up from what the camera looks at
  const x = spot.x * camera.across;
  const y = -spot.z * camera.across;
  const z = spot.y * camera.up - camera.target_z;
  const scale = frame.width / camera.ortho_scale;
  const px = frame.width / 2 + x * scale;
  const py =
    frame.height / 2 - (y * Math.sin(elevation) + z * Math.cos(elevation)) * scale;
  return {
    left: (px - crop[0]) / (crop[2] - crop[0]),
    top: (py - crop[1]) / (crop[3] - crop[1]),
  };
}

/** The picture's width over its height. */
export function modelRatio(frame: ModelFrame): number {
  return (frame.crop[2] - frame.crop[0]) / (frame.crop[3] - frame.crop[1]);
}

/**
 * How flat something that lies on level ground is seen: a disc on the land is an oval
 * this many times as high as it is wide. 1 from straight above.
 */
export function lieOf(frame: ModelFrame): number {
  return Math.sin((frame.camera.elevation_deg * Math.PI) / 180);
}

/**
 * A point of the map (`x`, `y` within the island's `bounds`) as a point of the land:
 * the island's own transform, the ground's height there, and the water's where it is a
 * lake. A point off the island is brought to just inside its rim, as a path's beads are
 * (`beads` in `lib/island.ts`) and as the flat picture does (`onPicture`).
 */
export function landOf(
  terrain: Terrain,
  x: number,
  y: number
): { x: number; y: number; z: number } {
  const p = terrain.toWorld(x, y);
  const far = Math.hypot(p.x, p.z);
  const most = terrain.rim(Math.atan2(p.z, p.x)) - 0.35;
  const pull = far > most && far > 0 ? most / far : 1;
  const at = { x: p.x * pull, z: p.z * pull };
  return { ...at, y: Math.max(WATER_Y, terrain.height(at.x, at.z)) };
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * The island's own picture, when the answer carries one that can be trusted: every
 * number there, a link that can be fetched, and the island's own drawing. Anything
 * else is no picture: an older backend sends none, a picture of another `epoch` shows
 * land that is no longer the island's, and the island is then drawn flat.
 */
export function pictureOf(
  island: Pick<Island, "epoch" | "picture">
): IslandPicture | null {
  const sent: unknown = island.picture;
  if (!sent || typeof sent !== "object") return null;
  const { url, width, height, crop, camera, epoch } = sent as Record<string, unknown>;
  if (typeof url !== "string" || !/^https?:\/\/\S+$/i.test(url)) return null;
  if (!isNumber(width) || !isNumber(height) || width <= 0 || height <= 0) return null;
  if (!Array.isArray(crop) || crop.length !== 4 || !crop.every(isNumber)) return null;
  const [x0, y0, x1, y1] = crop as number[];
  if (x0 < 0 || y0 < 0 || x1 > width || y1 > height || x1 <= x0 || y1 <= y0) return null;
  if (!camera || typeof camera !== "object") return null;
  const { ortho_scale, elevation_deg, target_z, across, up } = camera as Record<
    string,
    unknown
  >;
  if (![ortho_scale, elevation_deg, target_z, across, up].every(isNumber)) return null;
  if (!((ortho_scale as number) > 0 && (across as number) > 0 && (up as number) > 0))
    return null;
  // from the side nothing lies on the ground; from below there is no ground
  if (!((elevation_deg as number) > 0 && (elevation_deg as number) <= 90)) return null;
  if (epoch !== island.epoch) return null;
  return {
    url,
    width,
    height,
    crop: [x0, y0, x1, y1],
    camera: {
      ortho_scale: ortho_scale as number,
      elevation_deg: elevation_deg as number,
      target_z: target_z as number,
      across: across as number,
      up: up as number,
    },
    epoch: epoch as number,
  };
}
