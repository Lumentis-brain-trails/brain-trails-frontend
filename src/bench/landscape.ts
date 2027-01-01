// Copied from brain-trails-app/src/bench/landscape.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The invented person's map, as `GET /landscape` answers it: the same landscape as
 * their island (`./island.ts`), told as the grid the mathematics runs on.
 *
 * The backend makes both from one stored map, so they agree by construction: the same
 * `bounds`, the same grid (the island's `heights` are this grid's `z`), the same
 * `epoch`. Here they agree the same way: this is the bench's island, read again.
 *
 * Two targets stand on it, as the backend's presets would: `performance` on the wood
 * (the ground of the games, where this invented person is said to do best) and
 * `focus` on the mountain. Both are the highest point of their place, with the
 * backend's radius of a blur width and a half. Invented, like the island: no rule was
 * run on anybody's data.
 *
 * It imports nothing from React or the device, like the rest of the world.
 */
import type { BrainLandscape, LandscapePreset } from "../lib/brainLandscape";
import type { Island } from "../lib/island";
import { benchIsland } from "./island";

/** The blur's width of the invented map, in its own units (`./island.ts`). */
export const BENCH_SIGMA = 0.2;

/** The highest point of the first place of a kind, on the map; null without one. */
function summit(island: Island, biome: string): [number, number] | null {
  const place = island.places.find((p) => p.biome === biome);
  if (!place) return null;
  const [x0, x1, y0, y1] = island.bounds;
  let best = place.cells[0];
  for (const cell of place.cells)
    if (island.heights[cell[1]][cell[0]] > island.heights[best[1]][best[0]]) best = cell;
  const round = (v: number) => Math.round(v * 1e5) / 1e5;
  return [
    round(x0 + ((x1 - x0) * best[0]) / (island.nx - 1)),
    round(y0 + ((y1 - y0) * best[1]) / (island.ny - 1)),
  ];
}

function preset(point: [number, number] | null, rule: string): LandscapePreset | null {
  return point
    ? {
        rule,
        points: [point],
        radius: Math.round(1.5 * BENCH_SIGMA * 1e5) / 1e5,
        enrichment: [1.6],
        windows: 240,
      }
    : null;
}

/** Where the bench's map says the person does best in the games: on the wood. */
export function benchPerformancePoint(): [number, number] {
  return summit(benchIsland(), "wood") ?? [1.1, -1];
}

/**
 * `GET /landscape` for the world's Premium person. `performance: false` is a backend
 * from before that preset: the map then carries `focus` alone.
 */
export function benchLandscape(performance = true): BrainLandscape {
  const island = benchIsland();
  const focus = preset(summit(island, "mountain"), "frontal theta/beta, lowest fifth");
  const best = preset(summit(island, "wood"), "games, where the scores were highest");
  return {
    version: island.version,
    built_at: "2026-12-20T09:00:00Z",
    n_recordings: island.sessions,
    n_windows: island.sessions * 600,
    pending: false,
    epoch: island.epoch,
    change: null,
    bounds: island.bounds,
    grid: { nx: island.nx, ny: island.ny, z: island.heights },
    categories: [],
    cells: [],
    trail: null,
    sigma: BENCH_SIGMA,
    presets: {
      ...(focus ? { focus } : {}),
      ...(performance && best ? { performance: best } : {}),
    },
  };
}
