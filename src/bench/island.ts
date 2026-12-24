// Copied from brain-trails-app/src/bench/island.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * An invented person's island, for the test world and for tests.
 *
 * The same invented person as the webapp's `lib/landscape.fixture.ts` (same seed,
 * same blocks, same draws), cut down to what `GET /landscape/island` answers: windows
 * of a few sessions wander around where the person rests, plays, does a task or is
 * guided; they are blurred at the map's width, a cell is a place of the activity that
 * fills at least half of the time around it, and where fewer than twenty windows went
 * there is mist (the backend's rule, `pipeline/neurometrics/places.py`). Seeded, so
 * the island is the same every time. Not real data, nor a model of anybody.
 *
 * It imports nothing from React or the device, like the rest of the world.
 */
import type { Island } from "../lib/island";
import { blurGrid } from "../lib/landscapeLayers";
import { mulberry32 } from "../lib/protocol/rng";

type Activity = "rest" | "game" | "task" | "guided";

const BIOME: Record<Activity, string> = {
  rest: "lake",
  game: "wood",
  task: "mountain",
  guided: "meadow",
};
const ACTIVITIES: Activity[] = ["rest", "game", "task", "guided"];
const MIN_WINDOWS = 20;
const BOUNDS = [-3, 3, -2.6, 2.6];
/** The blur's width, in the map's units. */
const SIGMA = 0.2;

/** The blocks of a session: what the person was doing, how long, where on the map. */
const BLOCKS: {
  activity: Activity;
  seconds: number;
  at: [number, number];
  /** The webapp's fixture gives these blocks a score; here only its draws are kept. */
  scored: boolean;
}[] = [
  { activity: "rest", seconds: 60, at: [-1.5, -0.9], scored: false },
  { activity: "rest", seconds: 60, at: [-1.9, -1.5], scored: false },
  { activity: "game", seconds: 170, at: [1.1, -1], scored: true },
  { activity: "game", seconds: 170, at: [0.4, -0.1], scored: true },
  { activity: "task", seconds: 150, at: [1.2, 1.4], scored: true },
  { activity: "guided", seconds: 110, at: [-1.2, 1.2], scored: false },
];

export interface IslandSpec {
  /** Sessions with the headband: few leave most of the island under mist. */
  sessions: number;
  /** Grid points per side: the backend's is 160. */
  n?: number;
  seed?: number;
}

interface Run {
  activity: Activity;
  x: number[];
  y: number[];
}

export interface InventedIsland {
  island: Island;
  /** The last session's path on the map, a window a second. */
  trail: { x: number[]; y: number[] };
}

export function makeIsland(spec: IslandSpec): InventedIsland {
  const n = spec.n ?? 160;
  const rng = mulberry32(spec.seed ?? 11);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const [x0, x1, y0, y1] = BOUNDS;

  const runs: Run[] = [];
  let trail = { x: [] as number[], y: [] as number[] };
  for (let s = 0; s < spec.sessions; s += 1) {
    trail = { x: [], y: [] };
    let [px, py] = BLOCKS[0].at;
    for (const block of BLOCKS) {
      // a protocol's task and the breathing do not come every session
      if (block.activity === "task" && s % 3 !== 0) continue;
      if (block.activity === "guided" && s % 2 !== 0) continue;
      if (block.scored) {
        // the score's draws, so that this island is the webapp's fixture's
        rng();
        gauss();
        if (block.activity === "task") gauss();
      }
      const run: Run = { activity: block.activity, x: [], y: [] };
      const cx = block.at[0] + 0.22 * gauss();
      const cy = block.at[1] + 0.22 * gauss();
      for (let k = 0; k < block.seconds; k += 1) {
        px += (cx - px) * 0.09 + 0.13 * gauss();
        py += (cy - py) * 0.09 + 0.13 * gauss();
        run.x.push(px);
        run.y.push(py);
        trail.x.push(px);
        trail.y.push(py);
      }
      runs.push(run);
    }
  }

  const cell = (v: number, low: number, high: number) =>
    Math.round(((v - low) / (high - low)) * (n - 1));
  /** Windows within about one width of each cell. */
  const near = (own: Run[]) => {
    const bins = new Float64Array(n * n);
    for (const run of own)
      run.x.forEach((x, k) => {
        const i = cell(x, x0, x1);
        const j = cell(run.y[k], y0, y1);
        if (i >= 0 && j >= 0 && i < n && j < n) bins[j * n + i] += 1;
      });
    const sx = (SIGMA * (n - 1)) / (x1 - x0);
    const sy = (SIGMA * (n - 1)) / (y1 - y0);
    return blurGrid(bins, n, n, sx, sy);
  };
  const all = near(runs);
  const peak = Math.max(...all, 1e-9);
  const heights = Array.from({ length: n }, (_, j) =>
    Array.from({ length: n }, (_, i) => all[j * n + i] / peak)
  );

  // ---- the places, by the backend's rule
  const spent = ACTIVITIES.map((a) => near(runs.filter((r) => r.activity === a)));
  const winner = new Int8Array(n * n).fill(-1); // -1 mist, -2 mixed
  for (let c = 0; c < n * n; c += 1) {
    const total = spent.reduce((sum, s) => sum + s[c], 0);
    if (total < MIN_WINDOWS) continue;
    let best = 0;
    spent.forEach((s, k) => {
      if (s[c] > spent[best][c]) best = k;
    });
    winner[c] = spent[best][c] >= 0.5 * total ? best : -2;
  }
  const places: Island["places"] = [];
  const mixed: number[][] = [];
  const seen = new Uint8Array(n * n);
  let misty = 0;
  for (let c = 0; c < n * n; c += 1) {
    if (winner[c] === -1) misty += 1;
    if (winner[c] === -2) mixed.push([c % n, Math.floor(c / n)]);
    if (seen[c] || winner[c] < 0) continue;
    const stack = [c];
    const cells: number[][] = [];
    seen[c] = 1;
    while (stack.length > 0) {
      const at = stack.pop()!;
      const i = at % n;
      const j = Math.floor(at / n);
      cells.push([i, j]);
      for (let dj = -1; dj <= 1; dj += 1)
        for (let di = -1; di <= 1; di += 1) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
          const to = jj * n + ii;
          if (seen[to] || winner[to] !== winner[c]) continue;
          seen[to] = 1;
          stack.push(to);
        }
    }
    const activity = ACTIVITIES[winner[c]];
    // too small to have a name: ground of no single kind
    if (cells.length < n * n * 0.004) {
      mixed.push(...cells);
      continue;
    }
    const px = (i: number) => x0 + ((x1 - x0) * i) / (n - 1);
    const py = (j: number) => y0 + ((y1 - y0) * j) / (n - 1);
    const is = cells.map(([i]) => i);
    const js = cells.map(([, j]) => j);
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    places.push({
      id: "",
      biome: BIOME[activity],
      activity,
      x: px(mean(is)),
      y: py(mean(js)),
      extent: [
        px(Math.min(...is)),
        px(Math.max(...is)),
        py(Math.min(...js)),
        py(Math.max(...js)),
      ],
      cells,
    });
  }
  places.sort((a, b) => b.cells.length - a.cells.length);
  const count: Record<string, number> = {};
  return {
    trail,
    island: {
      version: 7,
      epoch: 3,
      pending: false,
      stale: false,
      bounds: BOUNDS,
      nx: n,
      ny: n,
      heights,
      sessions: spec.sessions,
      places: places.map((place) => {
        count[place.biome] = (count[place.biome] ?? 0) + 1;
        return { ...place, id: `${place.biome}-${count[place.biome]}` };
      }),
      mixed,
      mist: misty / (n * n),
    },
  };
}

let kept: Island | null = null;

/**
 * The island of the world's Premium person: forty sessions, a place or two of each
 * kind and some mist left at the rim. Made once; an answer is a copy of it.
 */
export function benchIsland(): Island {
  kept ??= makeIsland({ sessions: 40, n: 72 }).island;
  return kept;
}
