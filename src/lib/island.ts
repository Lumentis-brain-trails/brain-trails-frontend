/**
 * The person's island, before it is drawn: ground, places and what grows on them
 * (backend plan V6, guide 05 §3).
 *
 * The backend says how high the ground is and which cells are a lake, a wood, a mountain
 * or a meadow, by one rule on data (`pipeline/neurometrics/places.py`). This turns that
 * into a landscape: the same rule every time, seeded by the island's own drawing, so it
 * does not change while it is looked at. Nothing is added that the data does not say:
 * trees stand in a wood's cells, water lies in a lake's, and where there is not enough to
 * say there is mist.
 *
 * World units: the island is ten wide, `x` to the east, `z` to the south, `y` up.
 */
import type { components } from "@/lib/api-types";
import { depths } from "@/lib/contours";
import { blurGrid } from "@/lib/landscapeLayers";
import { mulberry32 } from "@/lib/protocol/rng";
import { trailCurve } from "@/lib/trailPath";

export type Island = components["schemas"]["IslandOut"];
export type IslandPlace = components["schemas"]["IslandPlaceOut"];

export const BIOMES = ["meadow", "wood", "mountain", "lake"] as const;
export type Biome = (typeof BIOMES)[number];
/** What a cell of the ground is: a biome, ground of no single kind, or mist. */
export type Ground = Biome | "mixed" | "mist";

export const HALF_WIDTH = 5;
/** Where the lakes' water lies. */
export const WATER_Y = -0.12;

/** Something that stands on the ground. */
export interface Thing {
  x: number;
  z: number;
  y: number;
  /** Its size against the usual one, and how it is turned. */
  s: number;
  turn: number;
  /** Which of its few colours, 0 to 1. */
  tone: number;
}

export interface Terrain {
  /** Half the island's depth, in world units. */
  halfDepth: number;
  /** The rim's distance from the centre at an angle (0 east, turning south). */
  rim(angle: number): number;
  /** The ground's height, and how much of each kind of ground is there (sums to 1). */
  height(x: number, z: number): number;
  share(kind: Ground, x: number, z: number): number;
  /** How far inside its lake a point is, in world units; 0 elsewhere. */
  shore(x: number, z: number): number;
  trees: Thing[];
  bushes: Thing[];
  flowers: Thing[];
  rocks: Thing[];
  clouds: Thing[];
  boats: Thing[];
  /** Where a place's flag stands, by the place's id. */
  spots: Record<string, { x: number; y: number; z: number }>;
  /** A point of the map in the world. */
  toWorld(x: number, y: number): { x: number; z: number };
}

const clamp = (v: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A smooth surface of bumps about `size` units wide, between -1 and 1. */
function noise(seed: number, size: number) {
  const rng = mulberry32(seed);
  const waves = Array.from({ length: 7 }, () => {
    const a = rng() * Math.PI * 2;
    const k = ((0.6 + rng() * 0.9) * Math.PI) / size;
    return { x: Math.cos(a) * k, z: Math.sin(a) * k, p: rng() * Math.PI * 2 };
  });
  return (x: number, z: number) =>
    waves.reduce((sum, w) => sum + Math.sin(x * w.x + z * w.z + w.p), 0) / 4;
}

export function isBiome(value: string): value is Biome {
  return (BIOMES as readonly string[]).includes(value);
}

/** The landscape of one island. A few milliseconds; the same input, the same landscape. */
export function terrainOf(island: Island): Terrain {
  const { nx, ny, heights } = island;
  const [x0, x1, y0, y1] = island.bounds;
  // very long maps are squeezed: an island, not a road
  const halfDepth = HALF_WIDTH * clamp((y1 - y0) / (x1 - x0), 0.7, 1.05);
  const seed = island.epoch * 7919 + 17;
  const cellW = (2 * HALF_WIDTH) / Math.max(1, nx - 1);

  // ---- what each cell is
  const kinds: Ground[] = new Array(nx * ny).fill("mist");
  for (const place of island.places) {
    if (!isBiome(place.biome)) continue;
    for (const [i, j] of place.cells) kinds[j * nx + i] = place.biome;
  }
  for (const [i, j] of island.mixed) kinds[j * nx + i] = "mixed";
  const inside: Record<Biome, Float64Array> = {} as never;
  for (const b of BIOMES)
    // smoothed, or a shore would show the squares of the grid
    inside[b] = blurGrid(
      depths(nx, ny, (i, j) => kinds[j * nx + i] === b),
      nx,
      ny,
      nx * 0.011,
      nx * 0.011,
      false
    );
  const soft = (kind: Ground) => {
    const mask = new Float64Array(nx * ny);
    kinds.forEach((k, c) => (mask[c] = k === kind ? 1 : 0));
    const sigma = nx * 0.012;
    return blurGrid(mask, nx, ny, sigma, sigma, false);
  };
  const shares = {} as Record<Ground, Float64Array>;
  for (const kind of [...BIOMES, "mixed", "mist"] as Ground[])
    shares[kind] = soft(kind);

  // ---- the rim: a round-cornered slab with a slow wobble
  const wobble = noise(seed + 1, 3.2);
  const rim = (angle: number) => {
    const c = Math.abs(Math.cos(angle)) / (HALF_WIDTH * 1.04);
    const s = Math.abs(Math.sin(angle)) / (halfDepth * 1.04);
    const r = (c ** 2.9 + s ** 2.9) ** (-1 / 2.9);
    return r * (1 + 0.035 * wobble(Math.cos(angle) * 4, Math.sin(angle) * 4));
  };

  // ---- reading the grid at a place of the world (north is the map's top)
  const column = (x: number) => clamp((x / HALF_WIDTH + 1) / 2) * (nx - 1);
  const row = (z: number) => clamp((1 - z / halfDepth) / 2) * (ny - 1);
  const read = (at: (c: number) => number, x: number, z: number) => {
    const u = column(x);
    const v = row(z);
    const i = Math.min(nx - 2, Math.floor(u));
    const j = Math.min(ny - 2, Math.floor(v));
    const fu = u - i;
    const fv = v - j;
    const c = j * nx + i;
    return (
      at(c) * (1 - fu) * (1 - fv) +
      at(c + 1) * fu * (1 - fv) +
      at(c + nx) * (1 - fu) * fv +
      at(c + nx + 1) * fu * fv
    );
  };
  const flat = heights.flat();
  const total = (x: number, z: number) =>
    Math.max(
      1e-6,
      BIOMES.reduce((sum, b) => sum + read((c) => shares[b][c], x, z), 0) +
        read((c) => shares.mixed[c], x, z) +
        read((c) => shares.mist[c], x, z)
    );
  const share = (kind: Ground, x: number, z: number) =>
    read((c) => shares[kind][c], x, z) / total(x, z);
  const shore = (x: number, z: number) =>
    read((c) => inside.lake[c], x, z) * cellW;

  // ---- the ground's height
  const roll = noise(seed + 2, 4);
  const crag = noise(seed + 3, 0.95);
  const fine = noise(seed + 4, 0.42);
  // a mountain is as high as it is wide, within reason
  const widest = Math.max(1, ...inside.mountain) * cellW;
  const height = (x: number, z: number) => {
    const edge = smooth(0, 0.9, rim(Math.atan2(z, x)) - Math.hypot(x, z));
    const spent = read((c) => flat[c], x, z);
    const rock = share("mountain", x, z);
    const deep = read((c) => inside.mountain[c], x, z) * cellW;
    const rise = clamp(deep / widest) ** 0.85;
    const peak = Math.min(2.7, 0.7 + widest * 1.15) * (0.75 + 0.25 * spent);
    const mountain =
      rise * peak * (1 + 0.16 * crag(x, z) + 0.07 * fine(x, z) * rise);
    const hills =
      0.1 + 0.08 * roll(x, z) + 0.5 * spent * (1 - share("mist", x, z));
    const lake = smooth(0.12, 0.5, shore(x, z));
    const dry = hills * (1 - 0.6 * rock) + mountain;
    // near a lake the hills come down to the beach
    const calm = 1 - 0.85 * clamp(share("lake", x, z) * 2.1);
    return edge * (dry * calm * (1 - lake) - 0.4 * lake) + (1 - edge) * 0.02;
  };

  // ---- what stands on it
  const rng = mulberry32(seed + 5);
  const onIsland = (x: number, z: number, margin: number) =>
    Math.hypot(x, z) < rim(Math.atan2(z, x)) - margin;
  /** Points no closer than `gap`, where `where` allows it, in a fixed random order. */
  const scatter = (
    gap: number,
    most: number,
    margin: number,
    where: (x: number, z: number) => number
  ): Thing[] => {
    const out: Thing[] = [];
    const steps = Math.ceil((2 * HALF_WIDTH) / gap);
    const rows = Math.ceil((2 * halfDepth) / gap);
    for (let r = 0; r <= rows; r += 1)
      for (let c = 0; c <= steps; c += 1) {
        const x = -HALF_WIDTH + (c + 0.15 + rng() * 0.7) * gap;
        const z = -halfDepth + (r + 0.15 + rng() * 0.7) * gap;
        const [luck, s, turn, tone] = [rng(), rng(), rng(), rng()];
        if (!onIsland(x, z, margin) || luck > where(x, z)) continue;
        out.push({
          x,
          z,
          y: height(x, z),
          s: 0.8 + 0.45 * s,
          turn: turn * Math.PI * 2,
          tone,
        });
      }
    // too many: thinned evenly, not cut at one end
    const keep = most / out.length;
    return keep >= 1
      ? out
      : out.filter(
          (_, k) => Math.floor(k * keep) !== Math.floor((k - 1) * keep)
        );
  };
  const mostly =
    (kind: Ground, from = 0.55) =>
    (x: number, z: number) =>
      share(kind, x, z) > from ? 1 : 0;

  const trees = scatter(0.31, 420, 0.35, mostly("wood"));
  const flowers = scatter(0.145, 1100, 0.25, mostly("meadow", 0.6));
  const bushes = scatter(0.8, 26, 0.5, (x, z) =>
    share("mixed", x, z) > 0.7 ? 0.5 : 0
  );
  const rocks = scatter(0.5, 24, 0.4, (x, z) => {
    const s = share("mountain", x, z);
    return s > 0.25 && s < 0.6 ? 0.5 : 0;
  });
  const clouds = scatter(0.5, 420, 0.3, mostly("mist", 0.8));

  const spots: Terrain["spots"] = {};
  const boats: Thing[] = [];
  for (const place of island.places) {
    const own = new Set(place.cells.map(([i, j]) => j * nx + i));
    if (own.size === 0) continue;
    const d = depths(nx, ny, (i, j) => own.has(j * nx + i));
    let best = place.cells[0][1] * nx + place.cells[0][0];
    // the place's middle, on the island and not under its rim
    for (const [i, j] of place.cells) {
      const c = j * nx + i;
      const p = cellAt(i, j);
      if (d[c] > d[best] && onIsland(p.x, p.z, 0.4)) best = c;
    }
    const p = cellAt(best % nx, Math.floor(best / nx));
    const y = Math.max(WATER_Y, height(p.x, p.z));
    spots[place.id] = { ...p, y };
    if (place.biome === "lake" && d[best] * cellW > 0.6)
      boats.push({
        x: p.x + 0.25,
        z: p.z + 0.1,
        y: WATER_Y,
        s: 1,
        turn: 0.5,
        tone: 0,
      });
  }
  function cellAt(i: number, j: number) {
    return {
      x: (i / (nx - 1)) * 2 * HALF_WIDTH - HALF_WIDTH,
      z: halfDepth - (j / (ny - 1)) * 2 * halfDepth,
    };
  }

  return {
    halfDepth,
    rim,
    height,
    share,
    shore,
    trees,
    bushes,
    flowers,
    rocks,
    clouds,
    boats,
    spots,
    toWorld: (x, y) => ({
      x: ((x - x0) / (x1 - x0)) * 2 * HALF_WIDTH - HALF_WIDTH,
      z: halfDepth - ((y - y0) / (y1 - y0)) * 2 * halfDepth,
    }),
  };
}

/** The last session's path over the island: beads an even step apart. */
export function beads(
  terrain: Terrain,
  trail: { x: readonly number[]; y: readonly number[] },
  gap = 0.21
): { x: number; y: number; z: number }[] {
  // half a minute at a time: the way that was gone, not its tremor
  const span = Math.max(10, Math.min(40, Math.round(trail.x.length / 16)));
  const mean = (v: readonly number[]) =>
    v.reduce((a, b) => a + b, 0) / v.length;
  const stops: { x: number; z: number }[] = [];
  for (let k = 0; k < trail.x.length; k += span) {
    const p = terrain.toWorld(
      mean(trail.x.slice(k, k + span)),
      mean(trail.y.slice(k, k + span))
    );
    const far = Math.hypot(p.x, p.z);
    const most = terrain.rim(Math.atan2(p.z, p.x)) - 0.35;
    const pull = far > most ? most / far : 1; // off the map: along its rim
    stops.push({ x: p.x * pull, z: p.z * pull });
  }
  if (stops.length < 2) return [];
  const way = trailCurve(
    stops.map(({ x, z }, k) => ({ x, y: z, u: k / (stops.length - 1) })),
    stops.length * 14
  );
  const out: { x: number; y: number; z: number }[] = [];
  let since = gap;
  for (let k = 1; k < way.length; k += 1) {
    const [a, b] = [way[k - 1], way[k]];
    since += Math.hypot(b.x - a.x, b.y - a.y);
    if (since < gap) continue;
    since = 0;
    out.push({
      x: b.x,
      z: b.y,
      y: Math.max(WATER_Y, terrain.height(b.x, b.y)) + 0.09,
    });
  }
  return out;
}

/** What stands on the path steps aside, so the path is seen through a wood. */
export function clearOf(
  things: readonly Thing[],
  way: readonly { x: number; z: number }[],
  room = 0.3
): Thing[] {
  return things.filter((t) =>
    way.every((p) => (p.x - t.x) ** 2 + (p.z - t.z) ** 2 > room * room)
  );
}

// ---- what is new ----------------------------------------------------------

/** What the person saw last time, kept on this device. */
export interface Seen {
  epoch: number;
  sessions: number;
  places: Partial<Record<Biome, number>>;
}

export type IslandNews =
  /** The first time on the island. */
  | { kind: "first" }
  /** Drawn again from scratch: places may have moved, so nothing is compared. */
  | { kind: "redrawn" }
  /** A kind of place that was not there. */
  | { kind: "place"; biome: Biome }
  /** Another one of a kind that was. */
  | { kind: "another"; biome: Biome }
  | { kind: "sessions"; count: number }
  | { kind: "same" };

export function seenOf(island: Island): Seen {
  const places: Seen["places"] = {};
  for (const { biome } of island.places)
    if (isBiome(biome)) places[biome] = (places[biome] ?? 0) + 1;
  return { epoch: island.epoch, sessions: island.sessions, places };
}

/** The one thing worth saying, the newest first. */
export function newsOf(island: Island, before: Seen | null): IslandNews {
  if (!before) return { kind: "first" };
  if (before.epoch !== island.epoch) return { kind: "redrawn" };
  const now = seenOf(island);
  for (const biome of BIOMES)
    if ((now.places[biome] ?? 0) > 0 && (before.places[biome] ?? 0) === 0)
      return { kind: "place", biome };
  for (const biome of BIOMES)
    if ((now.places[biome] ?? 0) > (before.places[biome] ?? 0))
      return { kind: "another", biome };
  const count = island.sessions - before.sessions;
  return count > 0 ? { kind: "sessions", count } : { kind: "same" };
}

const SEEN_KEY = "bt:island:seen";
type Store = Pick<Storage, "getItem" | "setItem">;

export function readSeen(
  person: string,
  store: Store | undefined
): Seen | null {
  try {
    const raw: unknown = JSON.parse(
      store?.getItem(`${SEEN_KEY}:${person}`) ?? "null"
    );
    const seen = raw as Seen | null;
    return seen &&
      typeof seen.epoch === "number" &&
      typeof seen.sessions === "number" &&
      typeof seen.places === "object" &&
      seen.places !== null
      ? seen
      : null;
  } catch {
    return null;
  }
}

export function writeSeen(
  person: string,
  store: Store | undefined,
  seen: Seen
): void {
  try {
    store?.setItem(`${SEEN_KEY}:${person}`, JSON.stringify(seen));
  } catch {
    // without storage every visit is a first one: nothing is lost
  }
}

/** Places of the same kind, together, in the order the words list them. */
export function placesByKind(
  island: Island
): { biome: Biome; places: IslandPlace[] }[] {
  return BIOMES.map((biome) => ({
    biome,
    places: island.places.filter((p) => p.biome === biome),
  })).filter(({ places }) => places.length > 0);
}
