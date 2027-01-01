import { describe, expect, test } from "vitest";
import {
  type Island,
  beads,
  clearOf,
  newsOf,
  placesByKind,
  readSeen,
  seenOf,
  terrainOf,
  WATER_Y,
  writeSeen,
} from "./island";
import { makePerson } from "./landscape.fixture";

const person = makePerson({ sessions: 40, n: 80 });
const island = person.island;
const terrain = terrainOf(island);

const inBiome = (biome: string) => {
  const cells = new Set(
    island.places
      .filter((p) => p.biome === biome)
      .flatMap((p) => p.cells.map(([i, j]) => `${i},${j}`))
  );
  // within a cell and a half: the edges are softened
  return (x: number, z: number) => {
    const i = Math.round(((x / 5 + 1) / 2) * (island.nx - 1));
    const j = Math.round(((1 - z / terrain.halfDepth) / 2) * (island.ny - 1));
    for (let a = -2; a <= 2; a += 1)
      for (let b = -2; b <= 2; b += 1)
        if (cells.has(`${i + a},${j + b}`)) return true;
    return false;
  };
};

describe("the terrain", () => {
  test("is the same every time", () => {
    const again = terrainOf(island);
    expect(again.trees).toEqual(terrain.trees);
    expect(again.height(1, 1)).toBe(terrain.height(1, 1));
  });

  test("trees stand only in woods and flowers only in meadows", () => {
    expect(terrain.trees.length).toBeGreaterThan(30);
    expect(terrain.flowers.length).toBeGreaterThan(30);
    const [wood, meadow] = [inBiome("wood"), inBiome("meadow")];
    expect(terrain.trees.every((t) => wood(t.x, t.z))).toBe(true);
    expect(terrain.flowers.every((t) => meadow(t.x, t.z))).toBe(true);
  });

  test("a lake is under its water, a mountain is the highest place", () => {
    const spot = (biome: string) =>
      terrain.spots[island.places.find((p) => p.biome === biome)!.id];
    const [lake, mountain] = [spot("lake"), spot("mountain")];
    expect(terrain.height(lake.x, lake.z)).toBeLessThan(WATER_Y);
    expect(lake.y).toBe(WATER_Y);
    const wood = spot("wood");
    expect(mountain.y).toBeGreaterThan(wood.y + 0.5);
  });

  test("everything stands on the island", () => {
    for (const kind of ["trees", "flowers", "clouds", "rocks"] as const)
      for (const t of terrain[kind])
        expect(Math.hypot(t.x, t.z)).toBeLessThan(
          terrain.rim(Math.atan2(t.z, t.x))
        );
    for (const s of Object.values(terrain.spots))
      expect(Math.hypot(s.x, s.z)).toBeLessThan(
        terrain.rim(Math.atan2(s.z, s.x))
      );
  });

  test("less data, more mist; none at all is only mist", () => {
    const young = terrainOf(makePerson({ sessions: 3, n: 80 }).island);
    expect(young.clouds.length).toBeGreaterThan(terrain.clouds.length);
    const empty: Island = { ...island, places: [], mixed: [], mist: 1 };
    const mist = terrainOf(empty);
    expect(mist.trees).toEqual([]);
    expect(mist.spots).toEqual({});
    expect(mist.share("mist", 0, 0)).toBeCloseTo(1);
  });

  test("a biome this version does not know stays ground, not an error", () => {
    const odd = {
      ...island,
      places: island.places.map((p) => ({ ...p, biome: "desert" })),
    } as Island;
    expect(terrainOf(odd).trees).toEqual([]);
    expect(placesByKind(odd)).toEqual([]);
  });
});

describe("the path", () => {
  const trails = person.landscape.trails!;
  const trail = trails[Object.keys(trails).at(-1)!];
  const way = beads(terrain, trail);

  test("lies on the ground, inside the rim, in even steps", () => {
    expect(way.length).toBeGreaterThan(10);
    for (const b of way) {
      expect(Math.hypot(b.x, b.z)).toBeLessThan(
        terrain.rim(Math.atan2(b.z, b.x))
      );
      expect(b.y).toBeGreaterThanOrEqual(WATER_Y);
    }
  });

  test("the trees on it step aside; too short a session has none", () => {
    const left = clearOf(terrain.trees, way, 0.3);
    expect(left.length).toBeLessThanOrEqual(terrain.trees.length);
    for (const t of left)
      for (const b of way)
        expect(Math.hypot(t.x - b.x, t.z - b.z)).toBeGreaterThan(0.3);
    expect(beads(terrain, { x: [0], y: [0] })).toEqual([]);
  });
});

describe("what is new", () => {
  const now = seenOf(island);

  test("the first visit, the same island, one more session", () => {
    expect(newsOf(island, null)).toEqual({ kind: "first" });
    expect(newsOf(island, now)).toEqual({ kind: "same" });
    expect(newsOf(island, { ...now, sessions: now.sessions - 2 })).toEqual({
      kind: "sessions",
      count: 2,
    });
  });

  test("a place comes before a count", () => {
    const { lake, ...rest } = now.places;
    expect(lake).toBeGreaterThan(0);
    expect(newsOf(island, { ...now, sessions: 1, places: rest })).toEqual({
      kind: "place",
      biome: "lake",
    });
    const twoWoods = {
      ...island,
      places: [
        ...island.places,
        { ...island.places.find((p) => p.biome === "wood")!, id: "wood-9" },
      ],
    };
    expect(newsOf(twoWoods, now)).toEqual({ kind: "another", biome: "wood" });
  });

  test("a map drawn again is never compared with the old one", () => {
    expect(
      newsOf(island, { ...now, epoch: now.epoch - 1, places: {} })
    ).toEqual({ kind: "redrawn" });
  });

  test("fewer places than last time is never news", () => {
    expect(
      newsOf(island, { ...now, places: { ...now.places, meadow: 5 } })
    ).toEqual({ kind: "same" });
  });

  test("is remembered per person, and a broken memory is a first visit", () => {
    localStorage.clear();
    writeSeen("a", localStorage, now);
    expect(readSeen("a", localStorage)).toEqual(now);
    expect(readSeen("b", localStorage)).toBeNull();
    for (const bad of ["{", "3", '{"epoch":1}']) {
      localStorage.setItem("bt:island:seen:a", bad);
      expect(readSeen("a", localStorage)).toBeNull();
    }
    expect(readSeen("a", undefined)).toBeNull();
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => writeSeen("a", full, now)).not.toThrow();
  });
});
