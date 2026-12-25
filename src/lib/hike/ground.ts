// Copied from brain-trails-app/src/lib/hike/ground.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The ground the trail to the flag is drawn on: the person's island.
 *
 * The island (`GET /landscape/island`) and the map the mathematics runs on (`GET
 * /landscape`) are made by the backend from one stored map: the same `bounds`, the
 * same grid, the same `epoch`. That is all it takes to draw a point of the map on the
 * island (`onPicture` in `features/island/flat.ts`), and it is checked here before it
 * is trusted (`sameDrawing`): an island of another epoch is another drawing, on which
 * the flag would stand somewhere else.
 *
 * When the island is not there, or is not the same drawing, the scene is still the
 * person's own landscape: an island made from the map's grid alone (`islandOfMap`), in
 * the island's flat style. It has the map's shape and its mist, and no places: which
 * ground is a wood or a lake is the island's own answer, and nothing is made up for it.
 *
 * The island is shown as the picture of its 3D model (`lib/islandPicture.ts`) whenever
 * there is one of this very drawing (`modelFor`): the island is the map's, and the
 * picture is the island's. With no picture, or one of another drawing, the island is
 * drawn flat; the block says which ground it showed (`nf_start`, `ground`).
 */
import type { BrainLandscape } from "@/lib/brainLandscape";
import type { Island } from "@/lib/island";
import type { ModelPicture } from "@/lib/islandPicture";
import { wellsOf } from "@/lib/landscape";

/** Which picture of the island the trail is drawn on: its 3D model's, or the flat one. */
export type GroundKind = "model" | "flat";

/** Whether an island and a map are one drawing of the same landscape. */
export function sameDrawing(island: Island, map: BrainLandscape): boolean {
  return (
    island.epoch === map.epoch &&
    island.nx === map.grid.nx &&
    island.ny === map.grid.ny &&
    island.bounds.length === 4 &&
    island.bounds.every((v, k) => Math.abs(v - map.bounds[k]) < 1e-6)
  );
}

/**
 * The map as an island with no places: open ground where the person has been (the
 * explored part of the map, as the navigation field reads it) and mist elsewhere.
 */
export function islandOfMap(map: BrainLandscape): Island {
  const { nx, ny, z } = map.grid;
  const { explored } = wellsOf(z);
  const mixed: number[][] = [];
  for (let j = 0; j < ny; j += 1)
    for (let i = 0; i < nx; i += 1) if (explored[j]?.[i]) mixed.push([i, j]);
  return {
    epoch: map.epoch,
    version: map.version,
    sessions: map.n_recordings,
    pending: false,
    stale: false,
    mist: 1 - mixed.length / Math.max(1, nx * ny),
    nx,
    ny,
    bounds: map.bounds,
    heights: z,
    mixed,
    places: [],
  };
}

/** The island to draw the trail on: the person's own when it is this map's drawing. */
export function groundOf(map: BrainLandscape, island: Island | null | undefined): Island {
  return island && sameDrawing(island, map) ? island : islandOfMap(map);
}

/**
 * The picture of the island's model the trail is drawn on, or null for the flat
 * island: the island must be this map's own drawing, and the picture that drawing's.
 * A picture of another `epoch` shows land that is no longer where the map says, on
 * which the flag would stand somewhere else.
 */
export function modelFor(
  map: BrainLandscape,
  island: Island | null | undefined,
  model: ModelPicture | null | undefined
): ModelPicture | null {
  return island && model && sameDrawing(island, map) && model.epoch === map.epoch
    ? model
    : null;
}
