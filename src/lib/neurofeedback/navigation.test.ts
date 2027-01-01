import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import {
  type NavigationMap,
  flowDistance,
  flowLines,
  descent,
  navigationCos,
  navigationField,
  phiAt,
} from "./navigation";

/**
 * Two hollows on a 41 x 41 map over [-2, 2]^2: the target's at (1.2, 0) and a deeper
 * one in the way, at (0, 0); the person starts at (-1.5, 0).
 */
function twoHollows(n = 41): NavigationMap {
  const z: number[][] = [];
  for (let j = 0; j < n; j += 1) {
    const row: number[] = [];
    const y = -2 + (4 * j) / (n - 1);
    for (let i = 0; i < n; i += 1) {
      const x = -2 + (4 * i) / (n - 1);
      const target =
        0.6 * Math.exp(-((x - 1.2) ** 2 + y ** 2) / (2 * 0.25 ** 2));
      const wrong = Math.exp(-(x ** 2 + y ** 2) / (2 * 0.35 ** 2));
      const floor = 0.05 * Math.exp(-(x ** 2 + y ** 2) / (2 * 1.2 ** 2));
      row.push(Number((target + wrong + floor).toFixed(4)));
    }
    z.push(row);
  }
  return { bounds: [-2, 2, -2, 2], grid: { nx: n, ny: n, z } };
}

const TARGET = [[1.2, 0]];

test("lambda 0 is the distance to the target: the spring's direction", () => {
  const nav = navigationField(twoHollows(), TARGET, 0, 0)!;
  // within fast marching's error of the straight distance
  expect(phiAt(nav, -1.5, 0)!).toBeCloseTo(2.7, 1);
  expect(phiAt(nav, 1.2, 1.5)!).toBeCloseTo(1.5, 1);
  const g = descent(nav, -1.5, 0.3)!;
  const straight = [1.2 + 1.5, -0.3];
  const cos =
    (g[0] * straight[0] + g[1] * straight[1]) /
    (Math.hypot(...g) * Math.hypot(...straight));
  expect(cos).toBeGreaterThan(0.99);
});

test("the target's hollow is free and the one in the way is not", () => {
  const nav = navigationField(twoHollows(), TARGET, 4)!;
  const cell = (x: number, y: number) =>
    Math.round(((y + 2) / 4) * 40) * 41 + Math.round(((x + 2) / 4) * 40);
  expect(nav.targetBasins).toHaveLength(1);
  expect(nav.basin[cell(1.2, 0)]).toBe(nav.targetBasins[0]);
  expect(nav.basin[cell(0, 0)]).not.toBe(nav.targetBasins[0]);
  expect(nav.depth[cell(1.2, 0)]).toBe(0);
  expect(nav.depth[cell(0, 0)]).toBeGreaterThan(0.3);
  // the plateau is no hollow
  expect(nav.basin[cell(-1.95, -1.95)]).toBe(-1);
  expect(nav.depth[cell(-1.95, -1.95)]).toBe(0);
});

test("with lambda the way bends around the wrong hollow", () => {
  const straight = navigationField(twoHollows(), TARGET, 0)!;
  const around = navigationField(twoHollows(), TARGET, 8)!;
  // just before the wrong hollow, a little off its axis: straight on is rewarded at
  // lambda 0, sideways (away from the hollow) at lambda 8
  const from = { x: -0.75, y: 0.1 };
  const ahead = { x: -0.55, y: 0.1 };
  const aside = { x: -0.75, y: 0.3 };
  expect(navigationCos(straight, from, ahead)!).toBeGreaterThan(0.95);
  expect(navigationCos(around, from, aside)!).toBeGreaterThan(
    navigationCos(around, from, ahead)!
  );
  // it costs more to reach the target from behind the hollow
  expect(phiAt(around, -1.5, 0)!).toBeGreaterThan(phiAt(straight, -1.5, 0)!);
});

test("from inside the wrong hollow, the way out is rewarded", () => {
  const nav = navigationField(twoHollows(), TARGET, 8)!;
  // at the wrong hollow's floor, stepping towards the target still pays (the way out
  // and the way to the target agree there); stepping away does not
  expect(
    navigationCos(nav, { x: 0.05, y: 0 }, { x: 0.25, y: 0 })!
  ).toBeGreaterThan(0.5);
  expect(
    navigationCos(nav, { x: 0.05, y: 0 }, { x: -0.15, y: 0 })!
  ).toBeLessThan(0);
});

test("no grid or no target: no field; off the grid: no direction", () => {
  expect(navigationField(twoHollows(), [], 4)).toBeNull();
  expect(
    navigationField(
      { bounds: [0, 1, 0, 1], grid: { nx: 1, ny: 1, z: [[1]] } },
      TARGET,
      4
    )
  ).toBeNull();
  const nav = navigationField(twoHollows(), TARGET, 4)!;
  expect(descent(nav, 5, 5)).toBeNull();
  expect(navigationCos(nav, { x: 5, y: 5 }, { x: 6, y: 5 })).toBeNull();
  expect(navigationCos(nav, { x: 0, y: 1 }, { x: 0, y: 1 })).toBeNull();
});

test("a small temperature is the cheapest way; a larger one softens it", () => {
  // a fine grid: the five-point solve needs cells well below T
  const hard = navigationField(twoHollows(161), TARGET, 4, 0)!;
  const cold = navigationField(twoHollows(161), TARGET, 4, 0.01)!;
  const warm = navigationField(twoHollows(), TARGET, 4, 0.08)!;
  expect(warm.temperature).toBe(0.08);
  // Varadhan: as T goes to 0 the soft potential is the eikonal's
  for (const [x, y] of [
    [-1.5, 0],
    [0, 1.2],
    [0.6, -0.4],
  ]) {
    const h = phiAt(hard, x, y)!;
    expect(Math.abs(phiAt(cold, x, y)! - h) / h).toBeLessThan(0.08);
  }
  // still a single way down: the far side is dearer than the near side
  expect(phiAt(warm, -1.5, 0)!).toBeGreaterThan(phiAt(warm, 0.6, 0)!);
  expect(descent(warm, -1.5, 0.3)![0]).toBeGreaterThan(0);
  // a negative temperature is read as 0
  expect(navigationField(twoHollows(), TARGET, 4, -1)!.temperature).toBe(0);
  // the two solves on the 161-cell grid took 5.8 s on a busy CI runner (default limit 5 s)
}, 30_000);

test("flow lines run unbroken downhill, most of them to the target", () => {
  const nav = navigationField(twoHollows(), TARGET, 4)!;
  const lines = flowLines(nav, 4 / 24);
  expect(lines.length).toBeGreaterThan(200);
  let ending = 0;
  for (const line of lines) {
    // ordered downhill: Phi never rises along a line (up to interpolation noise)
    for (let k = 1; k < line.length; k += 1)
      expect(phiAt(nav, line[k][0], line[k][1])!).toBeLessThanOrEqual(
        phiAt(nav, line[k - 1][0], line[k - 1][1])! + 1e-6
      );
    const [ex, ey] = line[line.length - 1];
    if (Math.hypot(ex - TARGET[0][0], ey - TARGET[0][1]) < 0.3) ending += 1;
  }
  // nothing cuts a line short: every one that starts on reachable ground reaches the target
  expect(ending / lines.length).toBeGreaterThan(0.9);
  // the same map draws the same lines
  expect(flowLines(nav, 4 / 24)).toEqual(lines);
  expect(flowLines(nav, 0)).toEqual([]);
});

/**
 * The contract with the backend's twin (`pipeline/neurometrics/navigation.py`): the
 * two-hollow map, and what this module says of it at a few lambdas. `npm run schemas`
 * rewrites it; the backend's copy is checked by `make schemas-check`.
 */
test("the distance along the flow is Phi on the cheapest way, longer than straight past a hollow", () => {
  const map = twoHollows(81);
  const sharp = navigationField(map, TARGET, 6, 0)!;
  for (const [x, y] of [
    [-1.5, 0.4],
    [-1, 1.2],
    [1.0, -1.5],
    [0.6, 0.6],
  ]) {
    const d = flowDistance(sharp, x, y)!;
    expect(d.along, `${x}, ${y}`).toBe(true);
    // the eikonal's own travel time, up to the tracing's and the first-order
    // marching's error (largest near the target, where Phi starts straight)
    expect(d.distance / phiAt(sharp, x, y)!).toBeGreaterThan(0.9);
    expect(d.distance / phiAt(sharp, x, y)!).toBeLessThan(1.05);
  }
  // the hollow in the way makes the target farther than its straight distance
  const soft = navigationField(map, TARGET, 6, 0.08)!;
  // straight behind the hollow is a ridge (the ways around split): Phi there
  expect(flowDistance(soft, -1.5, 0)!.along).toBe(false);
  const behind = flowDistance(soft, -1.5, 0.05)!;
  expect(behind.along).toBe(true);
  expect(behind.distance).toBeGreaterThan(2.7 * 1.05);
  // with lambda 0 nothing costs extra: the straight distance
  const free = navigationField(map, TARGET, 0, 0)!;
  expect(flowDistance(free, -1.5, 0)!.distance).toBeCloseTo(2.7, 1);
});

test("the distance along the flow: off the grid none, at the target nothing", () => {
  const nav = navigationField(twoHollows(), TARGET, 4, 0.08)!;
  expect(flowDistance(nav, 5, 5)).toBeNull();
  expect(flowDistance(nav, 1.2, 0)!.distance).toBeCloseTo(0, 6);
});

const GOLDEN_PATH = "schemas/navigation-golden.json";

function golden() {
  const map = twoHollows();
  const probes = [
    [-1.5, 0],
    [-0.75, 0.1],
    [0.05, 0],
    [0.6, -0.4],
    [1.0, 1.0],
  ];
  const r = (v: number | null) =>
    v === null ? null : Number(v.toPrecision(10));
  return {
    version: 1,
    map,
    points: TARGET,
    cases: [
      [0, 0],
      [4, 0],
      [8, 0],
      [0, 0.08],
      [4, 0.08],
      [8, 0.2],
    ].map(([lambda, temperature]) => {
      const nav = navigationField(map, TARGET, lambda, temperature)!;
      return {
        lambda,
        temperature,
        basins: [...new Set(nav.basin)].filter((b) => b >= 0).length,
        target_basins: nav.targetBasins,
        depth_sum: r(nav.depth.reduce((s, v) => s + v, 0)),
        probes: probes.map(([x, y]) => ({
          x,
          y,
          phi: r(phiAt(nav, x, y)),
          descent: descent(nav, x, y)?.map((v) => r(v)) ?? null,
          flow: ((f) =>
            f ? { distance: r(f.distance), along: f.along } : null)(
            flowDistance(nav, x, y)
          ),
        })),
      };
    }),
  };
}

test(`${GOLDEN_PATH} is up to date`, () => {
  const target = path.resolve(process.cwd(), GOLDEN_PATH);
  const text = `${JSON.stringify(golden())}\n`;
  if (process.env.SCHEMAS_WRITE === "1") {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  expect(
    readFileSync(target, "utf8"),
    `${GOLDEN_PATH} is stale: run \`npm run schemas\` and commit the result`
  ).toBe(text);
});
