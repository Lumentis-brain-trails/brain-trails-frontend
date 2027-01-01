/**
 * An invented person whose landscape grows session by session, for tests and pictures.
 *
 * It answers what the API answers (`/subjects/{id}/landscape`, `/period`, `/layers`,
 * `/landscape/island`), computed from one set of windows the way the backend computes
 * them: windows blurred at the map's width, places by the activity that fills at least
 * half of the time around a cell, mist where fewer than twenty windows went. Seeded, so
 * a picture taken twice is the same picture. Not real data, nor a model of anybody.
 */
import type { components } from "@/lib/api-types";
import type { BrainLandscape } from "@/lib/brainLandscape";
import { type LayerSource, blurGrid } from "@/lib/landscapeLayers";
import { mulberry32 } from "@/lib/protocol/rng";

type S = components["schemas"];
type Island = S["IslandOut"];
type Activity = "rest" | "game" | "task" | "guided";

const BIOME: Record<Activity, string> = {
  rest: "lake",
  game: "wood",
  task: "mountain",
  guided: "meadow",
};
const ACTIVITIES: Activity[] = ["rest", "game", "task", "guided"];
const BANDS = ["delta", "theta", "alpha", "beta", "gamma"];
const MIN_WINDOWS = 20;

/** The blocks of a session: how long, where on the map, what the person was doing. */
const BLOCKS: {
  task: string;
  activity: Activity;
  seconds: number;
  at: [number, number];
}[] = [
  { task: "Eyes open", activity: "rest", seconds: 60, at: [-1.5, -0.9] },
  { task: "Eyes closed", activity: "rest", seconds: 60, at: [-1.9, -1.5] },
  { task: "Il banco", activity: "game", seconds: 170, at: [1.1, -1] },
  { task: "La cucina", activity: "game", seconds: 170, at: [0.4, -0.1] },
  { task: "Signal Navigator", activity: "task", seconds: 150, at: [1.2, 1.4] },
  { task: "Breathing", activity: "guided", seconds: 110, at: [-1.2, 1.2] },
];

export interface PersonSpec {
  sessions: number;
  /** Grid points per side: the backend's is 160. */
  n?: number;
  seed?: number;
  /** The day of the last session, `YYYY-MM-DD`; one every three days before it. */
  last?: string;
}

export interface Person {
  landscape: S["SubjectLandscapeOut"];
  sessions: S["SessionOut"][];
  /** `GET /period`, for the recordings from `since` to `until` (not included). */
  period(since?: string | null, until?: string | null): S["LandscapePeriodOut"];
  layers(since?: string | null, until?: string | null): LayerSource;
  island: Island;
  /** `GET /recordings/{id}/signal`. */
  signal(recording: string, start: number, seconds: number): S["SignalOut"];
}

interface Run {
  recording: number;
  task: string;
  activity: Activity;
  x: number[];
  y: number[];
  score: S["BrainLandscapeScoreOut"] | null;
}

export function makePerson(spec: PersonSpec): Person {
  const n = spec.n ?? 160;
  const rng = mulberry32(spec.seed ?? 11);
  const gauss = () =>
    Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const bounds = [-3, 3, -2.6, 2.6];
  const [x0, x1, y0, y1] = bounds;
  const sigma = 0.2;
  const last = new Date(`${spec.last ?? "2026-12-21"}T09:30:00Z`);

  const runs: Run[] = [];
  const trails: Record<string, { t: number[]; x: number[]; y: number[] }> = {};
  const sessions: S["SessionOut"][] = [];
  const started: Date[] = [];
  for (let s = 0; s < spec.sessions; s += 1) {
    const when = new Date(+last - (spec.sessions - 1 - s) * 3 * 86_400_000);
    started.push(when);
    const trail = { t: [] as number[], x: [] as number[], y: [] as number[] };
    let [px, py] = BLOCKS[0].at;
    for (const [b, block] of BLOCKS.entries()) {
      // a protocol's task and the breathing come every third session
      if (block.activity === "task" && s % 3 !== 0) continue;
      if (block.activity === "guided" && s % 2 !== 0) continue;
      const run: Run = {
        recording: s,
        task: block.task,
        activity: block.activity,
        x: [],
        y: [],
        score:
          b >= 2 && b <= 4
            ? {
                accuracy: Math.min(0.98, 0.72 + 0.18 * rng() + s * 0.002),
                rt_ms: Math.round(640 + 90 * gauss()),
                d_prime: block.activity === "task" ? 1.6 + 0.4 * gauss() : null,
              }
            : null,
      };
      const cx = block.at[0] + 0.22 * gauss();
      const cy = block.at[1] + 0.22 * gauss();
      for (let k = 0; k < block.seconds; k += 1) {
        px += (cx - px) * 0.09 + 0.13 * gauss();
        py += (cy - py) * 0.09 + 0.13 * gauss();
        run.x.push(px);
        run.y.push(py);
        trail.t.push(trail.t.length);
        trail.x.push(px);
        trail.y.push(py);
      }
      runs.push(run);
    }
    trails[`rec-${s + 1}`] = trail;
    sessions.push({
      id: `ses-${s + 1}`,
      status: "done",
      subject_id: "p1",
      protocol_id: null,
      protocol_version: null,
      title: s % 3 === 0 ? "Signal Navigator" : "Oggi",
      capture: "upload",
      recording_id: `rec-${s + 1}`,
      seed: s,
      params: {},
      summary: {},
      n_events: 0,
      started_at: when.toISOString(),
      ended_at: when.toISOString(),
    } as S["SessionOut"]);
  }

  const cell = (v: number, low: number, high: number) =>
    Math.round(((v - low) / (high - low)) * (n - 1));
  const near = (own: Run[]) => {
    const bins = new Float64Array(n * n);
    for (const run of own)
      run.x.forEach((x, k) => {
        const i = cell(x, x0, x1);
        const j = cell(run.y[k], y0, y1);
        if (i >= 0 && j >= 0 && i < n && j < n) bins[j * n + i] += 1;
      });
    const sx = (sigma * (n - 1)) / (x1 - x0);
    const sy = (sigma * (n - 1)) / (y1 - y0);
    return blurGrid(bins, n, n, sx, sy);
  };
  const grid = (data: ArrayLike<number>, scale = 1) =>
    Array.from({ length: n }, (_, j) =>
      Array.from({ length: n }, (_, i) => data[j * n + i] * scale)
    );
  const windows = runs.reduce((sum, r) => sum + r.x.length, 0);
  const all = near(runs);
  const peak = Math.max(...all, 1e-9);
  const heights = grid(all, 1 / peak);

  const inside = (since?: string | null, until?: string | null) =>
    runs.filter((r) => {
      const at = +started[r.recording];
      return (
        (!since || at >= +new Date(since)) && (!until || at < +new Date(until))
      );
    });

  const built = new Date(+last + 3_600_000).toISOString();
  const landscape: S["SubjectLandscapeOut"] = {
    version: 7,
    built_at: built,
    n_recordings: spec.sessions,
    n_windows: windows,
    pending: false,
    epoch: 3,
    change: null,
    bounds,
    grid: { nx: n, ny: n, z: heights },
    categories: BLOCKS.map((b) => ({ task: b.task, label: null })),
    cells: [],
    trail: null,
    sigma,
    presets: {},
    trails,
  } satisfies BrainLandscape & { trails: typeof trails };

  return {
    landscape,
    sessions: [...sessions].reverse(),
    period(since, until) {
      const own = inside(since, until);
      const count = own.reduce((sum, r) => sum + r.x.length, 0);
      const around = near(own);
      const total = around.reduce((a, b) => a + b, 0) || 1;
      const area =
        2 *
        Math.PI *
        ((sigma * (n - 1)) / (x1 - x0)) *
        ((sigma * (n - 1)) / (y1 - y0));
      return {
        version: 7,
        epoch: 3,
        built_at: built,
        since: since ?? null,
        until: until ?? null,
        bounds,
        nx: n,
        ny: n,
        sessions: new Set(own.map((r) => r.recording)).size,
        missing: 0,
        n_windows: count,
        minutes: Math.round((count / 60) * 10) / 10,
        min_windows: MIN_WINDOWS,
        density: grid(around, count ? 1 / (count * area) : 1 / total),
        near: grid(around),
      };
    },
    layers(since, until) {
      const own = inside(since, until);
      const x = own.flatMap((r) => r.x);
      const y = own.flatMap((r) => r.y);
      // smooth in space, so a band has hills and hollows of its own
      const wave = (k: number, a: number, b: number) =>
        Math.sin(a * 0.9 + k) * Math.cos(b * 0.8 - k * 0.7);
      return {
        version: 7,
        epoch: 3,
        pending: false,
        stale: false,
        bounds,
        sigma,
        nx: n,
        ny: n,
        runs: own.map((r) => ({
          task: r.task,
          dt: 1,
          x: r.x,
          y: r.y,
          score: r.score,
        })),
        labels: [],
        answers: [],
        bands: {
          names: BANDS,
          x,
          y,
          values: BANDS.map((_, k) =>
            x.map((v, m) => 0.2 + 0.09 * wave(k, v, y[m]))
          ),
        },
      };
    },
    island: islandOf(runs, near, heights, n, bounds, spec.sessions),
    signal(recording, start, seconds) {
      const noise = mulberry32(recording.length * 97 + Math.floor(start));
      const sfreq = 64;
      return {
        stage: "clean",
        sfreq,
        ch_names: ["TP9", "AF7", "AF8", "TP10"],
        t0: start,
        samples: [0, 1, 2, 3].map((c) =>
          Array.from({ length: Math.round(seconds * sfreq) }, (_, k) => {
            const t = start + k / sfreq;
            return (
              11 * Math.sin(2 * Math.PI * 10 * t + c) * Math.sin(t * 0.7 + c) +
              9 * Math.sin(2 * Math.PI * (2.3 + c * 0.4) * t) +
              7 * (noise() - 0.5)
            );
          })
        ),
      };
    },
  };
}

/** The places of the island, by the backend's rule (`pipeline/neurometrics/places.py`). */
function islandOf(
  runs: Run[],
  near: (own: Run[]) => Float64Array,
  heights: number[][],
  n: number,
  bounds: number[],
  sessions: number
): Island {
  const [x0, x1, y0, y1] = bounds;
  const spent = ACTIVITIES.map((a) =>
    near(runs.filter((r) => r.activity === a))
  );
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
    version: 7,
    epoch: 3,
    pending: false,
    stale: false,
    bounds,
    nx: n,
    ny: n,
    heights,
    sessions,
    places: places.map((place) => {
      count[place.biome] = (count[place.biome] ?? 0) + 1;
      return { ...place, id: `${place.biome}-${count[place.biome]}` };
    }),
    mixed,
    mist: misty / (n * n),
  };
}
