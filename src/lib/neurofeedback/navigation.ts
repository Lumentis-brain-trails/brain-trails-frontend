/**
 * The navigation potential: the neurofeedback target as a field, not a point (Andrea,
 * 2026-12-12; backend V4-0010, amendment 2026-12-12).
 *
 * A carer still picks only the target points `a`. The map then gives every place `x`
 * a travel cost
 *
 *   c(x) = 1 + lambda * depth(x)
 *
 * where `depth(x)` is how far below its basin's rim `x` lies, in a basin that is not a
 * target's (zero in a target's basin and on the unexplored plateau). `Phi(x)` is the
 * cheapest cost to travel from `x` to the nearest target, and the reward of a step is
 * the cosine between the step and `-grad Phi`: the way that costs least. With
 * `lambda = 0`, `Phi` is the distance to the target and the reward is the spring's
 * (`directionCos` with the identity); as `lambda` grows, the flow lines bend around holes
 * that are not the target's, and from inside one they point out over its rim. `Phi`
 * has a single minimum, at the targets, so rolling into a wrong hole that is on the way
 * is never rewarded (a "navigation function").
 *
 * The basins are the map's wells (`wellsOf`: `z = 0` at the deepest well, 1 on the
 * plateau) flooded from the bottom: each local minimum grows a basin, and where two
 * meet the younger one ends, at that level - its rim (its spill level). A basin shallower
 * than `PERSISTENCE` (rim minus floor) is a ripple of the blur, not a hole: it is part
 * of the basin it spilled into. The deepest basin's rim is the plateau, 1.
 *
 * `Phi` is computed once a map, a target set and a lambda (milliseconds on the 160 x 160
 * grid) by fast marching: the eikonal equation `|grad Phi| = c`, solved upwind from
 * the targets (Sethian, 1996), the cells within `SOURCE_CELLS` of a target starting
 * from the straight distance times their cost. Its level sets are round, so its flow
 * lines fan out smoothly; Dijkstra on a grid (used until 2026-12-22) gives polygons, and
 * its flow lines bunched onto the polygon's corners. The gradient is read by central differences of the
 * bilinear `Phi`, one cell either way.
 *
 * Pure. Its Python twin is `pipeline/neurometrics/navigation.py` (backend), pinned by
 * `schemas/navigation-golden.json` (`npm run schemas`).
 */

import { DEFAULT_EPSILON, EXPLORED_SHARE, wellsOf } from "@/lib/landscape";

/** A basin shallower than this, rim minus floor on the wells' [0, 1] scale, is a ripple. */
export const PERSISTENCE = 0.05;

/** The default balance between heading straight (0) and going around wrong holes. */
export const DEFAULT_LAMBDA = 4;

/** The largest lambda offered: past it, the plane is all that is ever crossed. */
export const MAX_LAMBDA = 20;

/**
 * The default softening of `Phi` (Andrea, 2026-12-22), as a share of the map's wider
 * side: enough that the ways around a hole spread over its flank instead of all taking
 * its rim.
 */
export const DEFAULT_TEMPERATURE = 0.08;

/** The largest softening offered: past it, holes barely bend the way at all. */
export const MAX_TEMPERATURE = 0.25;

/** A map's ground as the API sends it: bounds `[x0, x1, y0, y1]`, `z[row][column]`. */
export interface NavigationMap {
  bounds: readonly number[];
  grid: { nx: number; ny: number; z: readonly (readonly number[])[] };
}

/** The potential on the map's grid, and what it was made of; arrays are row-major. */
export interface Navigation {
  nx: number;
  ny: number;
  bounds: [number, number, number, number];
  /** The wells' height, 0 at the deepest, 1 on the plateau. */
  z: Float64Array;
  /** Each cell's basin (an index of its floor cell), -1 on the plateau. */
  basin: Int32Array;
  /** How far below its basin's rim each cell lies; 0 in a target's basin. */
  depth: Float64Array;
  /** The cheapest cost to the nearest target, in map units. */
  phi: Float64Array;
  /** The basins the targets sit in. */
  targetBasins: number[];
  /** The targets themselves, `[[x, y], ...]` in map units. */
  points: number[][];
  lambda: number;
  /** The softening, a share of the map's wider side; 0 = the cheapest path alone. */
  temperature: number;
}

const NEIGHBOURS_8: readonly [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/** Cells around a target, in grid steps, that start from the straight distance. */
const SOURCE_CELLS = 6;

/** The same for the soft potential: the target's own cell and its neighbours. */
const SOFT_SOURCE_CELLS = 1;

/**
 * Each explored cell's basin and rim, by flooding the wells from the bottom (elder
 * rule, ripples below `PERSISTENCE` merged into what they spill into). Cells are
 * flooded in order of height, ties by index, so the twin floods them alike.
 */
export function basinsOf(
  z: Float64Array,
  explored: Uint8Array,
  nx: number,
  ny: number
): { basin: Int32Array; rim: Map<number, number> } {
  const n = nx * ny;
  const order: number[] = [];
  for (let i = 0; i < n; i += 1) if (explored[i]) order.push(i);
  order.sort((a, b) => z[a] - z[b] || a - b);
  const parent = new Int32Array(n).fill(-1);
  const born = new Int32Array(n).fill(-1);
  const floor = new Map<number, number>();
  const death = new Map<number, number>();
  const absorbedBy = new Map<number, number>();
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r];
    while (parent[i] !== r) {
      const next = parent[i];
      parent[i] = r;
      i = next;
    }
    return r;
  };
  for (const c of order) {
    const cx = c % nx;
    const cy = (c - cx) / nx;
    const roots: number[] = [];
    for (const [dx, dy] of NEIGHBOURS_8) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      const m = y * nx + x;
      if (parent[m] < 0) continue;
      const r = find(m);
      if (!roots.includes(r)) roots.push(r);
    }
    if (roots.length === 0) {
      parent[c] = c;
      born[c] = c;
      floor.set(c, z[c]);
      continue;
    }
    let elder = roots[0];
    for (const r of roots)
      if (
        floor.get(r)! < floor.get(elder)! ||
        (floor.get(r) === floor.get(elder) && r < elder)
      )
        elder = r;
    for (const r of roots)
      if (r !== elder) {
        death.set(r, z[c]);
        absorbedBy.set(r, elder);
        parent[r] = elder;
      }
    parent[c] = elder;
    born[c] = elder;
  }
  // a ripple belongs to the first basin it spilled into that is a hole
  const resolved = new Map<number, number>();
  const basinOf = (root: number): number => {
    const known = resolved.get(root);
    if (known !== undefined) return known;
    let r = root;
    while (absorbedBy.has(r) && death.get(r)! - floor.get(r)! < PERSISTENCE)
      r = absorbedBy.get(r)!;
    resolved.set(root, r);
    return r;
  };
  const basin = new Int32Array(n).fill(-1);
  const rim = new Map<number, number>();
  for (const c of order) {
    const b = basinOf(born[c]);
    basin[c] = b;
    if (!rim.has(b)) rim.set(b, death.get(b) ?? 1);
  }
  return { basin, rim };
}

/** The grid cell nearest to `(x, y)`, clamped to the grid. */
function cellOf(
  nav: Pick<Navigation, "nx" | "ny" | "bounds">,
  x: number,
  y: number
): number {
  const [x0, x1, y0, y1] = nav.bounds;
  const fx = nav.nx > 1 ? ((x - x0) / (x1 - x0)) * (nav.nx - 1) : 0;
  const fy = nav.ny > 1 ? ((y - y0) / (y1 - y0)) * (nav.ny - 1) : 0;
  const i = Math.max(0, Math.min(nav.nx - 1, Math.round(fx)));
  const j = Math.max(0, Math.min(nav.ny - 1, Math.round(fy)));
  return j * nav.nx + i;
}

/** A min-heap of `[cost, cell]`, enough for fast marching on a grid. */
class Heap {
  private readonly items: [number, number][] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: [number, number]): void {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * The soft potential in place: `Phi_T = -T log u`, where `u` solves the screened
 * Poisson equation `laplacian u = (c / T)^2 u` with `u = exp(-Phi / T)` on the cells
 * `phi` already holds (the targets' discs) and no flux through the grid's edge. By
 * Varadhan's formula this is a soft minimum over every way to the target, each weighed
 * by `exp(-cost / T)`: as `T` goes to 0 it is the cheapest way alone (the eikonal's
 * `Phi`), and a larger `T` spreads the ways around a hole over its flank instead of all
 * taking the rim. Equivalently `|grad Phi|^2 - T laplacian Phi = c^2`, the eikonal with
 * viscosity `T`.
 *
 * Five-point Laplacian, solved exactly by banded Cholesky (bandwidth `nx`, row-major):
 * the far values are exponentially small, and an iterative solver would lose them.
 * `T` here is in map units. Cells where `u` underflows stay at Infinity.
 */
function softPhi(
  phi: Float64Array,
  cost: Float64Array,
  nx: number,
  ny: number,
  hx: number,
  hy: number,
  t: number
): void {
  const n = nx * ny;
  const b = nx;
  const w = b + 1;
  const wx = 1 / (hx * hx);
  const wy = 1 / (hy * hy);
  const fixed = new Uint8Array(n);
  const rhs = new Float64Array(n);
  for (let c = 0; c < n; c += 1)
    if (Number.isFinite(phi[c])) {
      fixed[c] = 1;
      rhs[c] = Math.exp(-phi[c] / t);
    }
  // the band, lower part: L[c * w + (k - c + b)] for k in [c - b, c]
  const L = new Float64Array(n * w);
  for (let c = 0; c < n; c += 1) {
    const at = c * w + b;
    if (fixed[c]) {
      L[at] = 1;
      continue;
    }
    const i = c % nx;
    const j = (c - i) / nx;
    let diag = (cost[c] / t) ** 2;
    const link = (m: number, weight: number) => {
      diag += weight;
      if (fixed[m]) rhs[c] += weight * rhs[m];
      else if (m < c) L[at - (c - m)] = -weight;
    };
    if (i > 0) link(c - 1, wx);
    if (i < nx - 1) link(c + 1, wx);
    if (j > 0) link(c - nx, wy);
    if (j < ny - 1) link(c + nx, wy);
    L[at] = diag;
  }
  // fixed cells' right-hand sides are their values; their rows are the identity
  for (let c = 0; c < n; c += 1) {
    // row c's band entry for column m sits at pc + m; row k's at pk + m
    const pc = c * w + b - c;
    const lo = c > b ? c - b : 0;
    for (let k = lo; k <= c; k += 1) {
      const pk = k * w + b - k;
      let sum = L[pc + k];
      for (let m = lo > k - b ? lo : k - b; m < k; m += 1)
        sum -= L[pc + m] * L[pk + m];
      L[pc + k] = k < c ? sum / L[pk + k] : Math.sqrt(sum);
    }
  }
  const y = new Float64Array(n);
  for (let c = 0; c < n; c += 1) {
    let s = rhs[c];
    const lo = Math.max(0, c - b);
    for (let m = lo; m < c; m += 1) s -= L[c * w + (m - c + b)] * y[m];
    y[c] = s / L[c * w + b];
  }
  const u = new Float64Array(n);
  for (let c = n - 1; c >= 0; c -= 1) {
    let s = y[c];
    const hi = Math.min(n - 1, c + b);
    for (let m = c + 1; m <= hi; m += 1) s -= L[m * w + (c - m + b)] * u[m];
    u[c] = s / L[c * w + b];
  }
  for (let c = 0; c < n; c += 1)
    phi[c] = u[c] > 0 ? -t * Math.log(u[c]) : Infinity;
}

/**
 * The navigation potential of a map toward `points` with this `lambda` and
 * `temperature` (a share of the map's wider side; 0 = fast marching, the cheapest path
 * alone); null when the map has no grid or there is no target.
 */
export function navigationField(
  map: NavigationMap,
  points: readonly (readonly number[])[],
  lambda: number,
  temperature: number = DEFAULT_TEMPERATURE,
  epsilon: number = DEFAULT_EPSILON,
  explored: number = EXPLORED_SHARE
): Navigation | null {
  const { nx, ny } = map.grid;
  if (nx < 2 || ny < 2 || points.length === 0 || map.bounds.length < 4)
    return null;
  const bounds = [
    map.bounds[0],
    map.bounds[1],
    map.bounds[2],
    map.bounds[3],
  ] as [number, number, number, number];
  const wells = wellsOf(map.grid.z, epsilon, explored);
  const n = nx * ny;
  const z = new Float64Array(n);
  const known = new Uint8Array(n);
  for (let j = 0; j < ny; j += 1)
    for (let i = 0; i < nx; i += 1) {
      z[j * nx + i] = wells.z[j][i];
      known[j * nx + i] = wells.explored[j][i] ? 1 : 0;
    }
  const { basin, rim } = basinsOf(z, known, nx, ny);
  const shell = { nx, ny, bounds };
  const targetBasins: number[] = [];
  for (const p of points) {
    const b = basin[cellOf(shell, p[0], p[1])];
    if (b >= 0 && !targetBasins.includes(b)) targetBasins.push(b);
  }
  const lam = Math.max(0, lambda);
  const depth = new Float64Array(n);
  const cost = new Float64Array(n);
  for (let c = 0; c < n; c += 1) {
    const b = basin[c];
    depth[c] =
      b < 0 || targetBasins.includes(b) ? 0 : Math.max(0, rim.get(b)! - z[c]);
    cost[c] = 1 + lam * depth[c];
  }

  const hx = (bounds[1] - bounds[0]) / (nx - 1);
  const hy = (bounds[3] - bounds[2]) / (ny - 1);
  const temp = Math.max(0, temperature);
  // the soft solve takes a point source as it is; the march needs a disc to start round
  const disc = temp > 0 ? SOFT_SOURCE_CELLS : SOURCE_CELLS;
  const phi = new Float64Array(n).fill(Infinity);
  const heap = new Heap();
  // the cells near a target start from the straight distance, so the first-order march
  // does not carry the grid's error out from a single point
  for (const p of points) {
    const c = cellOf(shell, p[0], p[1]);
    const ci = c % nx;
    const cj = (c - ci) / nx;
    for (let dj = -disc; dj <= disc; dj += 1)
      for (let di = -disc; di <= disc; di += 1) {
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        if (di * di + dj * dj > disc * disc) continue;
        const m = j * nx + i;
        const d =
          Math.hypot(bounds[0] + i * hx - p[0], bounds[2] + j * hy - p[1]) *
          cost[m];
        if (d < phi[m]) {
          phi[m] = d;
          heap.push([d, m]);
        }
      }
  }
  if (temp > 0)
    softPhi(
      phi,
      cost,
      nx,
      ny,
      hx,
      hy,
      temp * Math.max(bounds[1] - bounds[0], bounds[3] - bounds[2])
    );
  else {
    // fast marching: each cell solves the eikonal |grad Phi| = cost from its accepted
    // neighbours (Godunov upwind), so the level sets are round, not the grid's polygon
    const done = new Uint8Array(n);
    const ix = 1 / (hx * hx);
    const iy = 1 / (hy * hy);
    const solve = (m: number): number => {
      const i = m % nx;
      const j = (m - i) / nx;
      let a = Infinity;
      if (i > 0 && done[m - 1]) a = phi[m - 1];
      if (i < nx - 1 && done[m + 1] && phi[m + 1] < a) a = phi[m + 1];
      let b = Infinity;
      if (j > 0 && done[m - nx]) b = phi[m - nx];
      if (j < ny - 1 && done[m + nx] && phi[m + nx] < b) b = phi[m + nx];
      const f = cost[m];
      const one = Math.min(a + hx * f, b + hy * f);
      if (a === Infinity || b === Infinity) return one;
      const qa = ix + iy;
      const qb = -2 * (a * ix + b * iy);
      const qc = a * a * ix + b * b * iy - f * f;
      const root = qb * qb - 4 * qa * qc;
      if (root < 0) return one;
      const u = (-qb + Math.sqrt(root)) / (2 * qa);
      return u >= Math.max(a, b) ? Math.min(u, one) : one;
    };
    while (heap.size > 0) {
      const [d, c] = heap.pop();
      if (done[c] || d > phi[c]) continue;
      done[c] = 1;
      const ci = c % nx;
      const cj = (c - ci) / nx;
      const around = [
        ci > 0 ? c - 1 : -1,
        ci < nx - 1 ? c + 1 : -1,
        cj > 0 ? c - nx : -1,
        cj < ny - 1 ? c + nx : -1,
      ];
      for (const m of around) {
        if (m < 0 || done[m]) continue;
        const next = solve(m);
        if (next < phi[m]) {
          phi[m] = next;
          heap.push([next, m]);
        }
      }
    }
  }
  return {
    nx,
    ny,
    bounds,
    z,
    basin,
    depth,
    phi,
    targetBasins,
    points: points.map((p) => [p[0], p[1]]),
    lambda: lam,
    temperature: temp,
  };
}

/** `Phi` at `(x, y)`, bilinear; null outside the grid. */
export function phiAt(nav: Navigation, x: number, y: number): number | null {
  const [x0, x1, y0, y1] = nav.bounds;
  const fx = ((x - x0) / (x1 - x0)) * (nav.nx - 1);
  const fy = ((y - y0) / (y1 - y0)) * (nav.ny - 1);
  if (!(fx >= 0 && fy >= 0 && fx <= nav.nx - 1 && fy <= nav.ny - 1))
    return null;
  const i = Math.min(nav.nx - 2, Math.floor(fx));
  const j = Math.min(nav.ny - 2, Math.floor(fy));
  const u = fx - i;
  const v = fy - j;
  const at = (a: number, b: number) => nav.phi[b * nav.nx + a];
  return (
    (1 - u) * (1 - v) * at(i, j) +
    u * (1 - v) * at(i + 1, j) +
    (1 - u) * v * at(i, j + 1) +
    u * v * at(i + 1, j + 1)
  );
}

/**
 * The way down `Phi` at `(x, y)`, `-grad Phi`, by central differences one cell either
 * way; null outside the grid (or at its edge) or where it is flat.
 */
export function descent(
  nav: Navigation,
  x: number,
  y: number
): [number, number] | null {
  const hx = (nav.bounds[1] - nav.bounds[0]) / (nav.nx - 1);
  const hy = (nav.bounds[3] - nav.bounds[2]) / (nav.ny - 1);
  const e = phiAt(nav, x + hx, y);
  const w = phiAt(nav, x - hx, y);
  const s = phiAt(nav, x, y + hy);
  const nn = phiAt(nav, x, y - hy);
  if (e === null || w === null || s === null || nn === null) return null;
  const gx = -(e - w) / (2 * hx);
  const gy = -(s - nn) / (2 * hy);
  if (!(Math.hypot(gx, gy) > 0)) return null;
  return [gx, gy];
}

/**
 * The cosine between the step `from -> to` and `-grad Phi` at `from`; null when either
 * is zero or `from` is off the grid.
 */
export function navigationCos(
  nav: Navigation,
  from: { x: number; y: number },
  to: { x: number; y: number }
): number | null {
  const g = descent(nav, from.x, from.y);
  if (!g) return null;
  const sx = to.x - from.x;
  const sy = to.y - from.y;
  const norm = Math.hypot(g[0], g[1]) * Math.hypot(sx, sy);
  if (!(norm > 0)) return null;
  return Math.max(-1, Math.min(1, (g[0] * sx + g[1] * sy) / norm));
}

/** What `flowDistance` measured from one place. */
export interface FlowDistance {
  /** The travel time to the nearest target, in map units (a cost of 1 = a unit's length). */
  distance: number;
  /**
   * True when it was measured along the flow line to a target; false when the line
   * stopped short (a ridge, the grid's edge) and `distance` is `Phi` there instead.
   */
  along: boolean;
}

/**
 * How far `(x, y)` is from the targets along the flow (Andrea, 2026-12-23): the time
 * to follow the flow line of `-grad Phi` down to a target, moving at speed `1 / cost`,
 * so a step through a hollow not the target's takes `1 + lambda * depth` times as
 * long as one on open ground. With the cheapest way alone (temperature 0) this is
 * `Phi` itself, the eikonal's travel time; with the softened potential it is the
 * time along the softened lines the map draws, which `Phi` only approximates.
 *
 * The line is traced as `flowLines` traces it (half a cell a step, midpoint rule) and
 * ends within `SOURCE_CELLS` cells of a target, the rest counted straight. A line
 * that stops short - a ridge where the field turns back, the grid's edge, flat ground
 * - falls back to `Phi` at the start (`along: false`). Null off the grid.
 */
export function flowDistance(
  nav: Navigation,
  x: number,
  y: number
): FlowDistance | null {
  const start = phiAt(nav, x, y);
  if (start === null) return null;
  const fallback = { distance: start, along: false };
  const [x0, x1, y0, y1] = nav.bounds;
  const hx = (x1 - x0) / (nav.nx - 1);
  const hy = (y1 - y0) / (nav.ny - 1);
  const step = Math.min(hx, hy) / 2;
  const reach = SOURCE_FINISH_CELLS * Math.min(hx, hy);
  const maxSteps = Math.ceil((2 * (x1 - x0 + (y1 - y0))) / step);
  const unit = (px: number, py: number): [number, number] | null => {
    const g = descent(nav, px, py);
    if (!g) return null;
    const n = Math.hypot(g[0], g[1]);
    return [g[0] / n, g[1] / n];
  };
  let px = x;
  let py = y;
  let total = 0;
  let prev: [number, number] | null = null;
  for (let k = 0; k < maxSteps; k += 1) {
    let near = Infinity;
    for (const [tx, ty] of nav.points)
      near = Math.min(near, Math.hypot(tx - px, ty - py));
    if (near <= reach)
      return { distance: total + near * costAt(nav, px, py), along: true };
    const u = unit(px, py);
    if (!u) return fallback;
    const mx = px + (u[0] * step) / 2;
    const my = py + (u[1] * step) / 2;
    const w = unit(mx, my);
    if (!w) return fallback;
    if (prev && prev[0] * w[0] + prev[1] * w[1] < 0) return fallback;
    total += costAt(nav, mx, my) * step;
    px += w[0] * step;
    py += w[1] * step;
    prev = w;
  }
  return fallback;
}

/** Cells from a target within which `flowDistance` counts the rest straight. */
const SOURCE_FINISH_CELLS = 2;

/** The travel cost `1 + lambda * depth` at `(x, y)`, bilinear; 1 off the grid. */
function costAt(nav: Navigation, x: number, y: number): number {
  const [x0, x1, y0, y1] = nav.bounds;
  const fx = ((x - x0) / (x1 - x0)) * (nav.nx - 1);
  const fy = ((y - y0) / (y1 - y0)) * (nav.ny - 1);
  if (!(fx >= 0 && fy >= 0 && fx <= nav.nx - 1 && fy <= nav.ny - 1)) return 1;
  const i = Math.min(nav.nx - 2, Math.floor(fx));
  const j = Math.min(nav.ny - 2, Math.floor(fy));
  const u = fx - i;
  const v = fy - j;
  const d = nav.depth;
  const at = (a: number, b: number) => d[b * nav.nx + a];
  const depth =
    (1 - u) * (1 - v) * at(i, j) +
    u * (1 - v) * at(i + 1, j) +
    (1 - u) * v * at(i, j + 1) +
    u * v * at(i + 1, j + 1);
  return 1 + nav.lambda * depth;
}

/**
 * How many flow lines cross the explored part of the map by default (the page's
 * density knob, 10-80): the seed spacing is that part's wider side over this.
 */
export const DEFAULT_FLOW_DENSITY = 30;

/**
 * The flow lines of `-grad Phi`: the paths the navigation reward pays for, as polylines
 * `[[x, y], ...]` in map units, each ordered downhill from its seed.
 *
 * One line starts from every seed of a lattice `spacing` apart (jittered by a fixed
 * hash, so the lattice does not show) wherever the field is known, and runs unbroken
 * down to where it ends: a target, a ridge where the field turns back on itself, the
 * grid's edge, or ground the field does not reach. Lines are never cut where they meet
 * others, so they gather into channels as they converge, the way the reward funnels
 * the trail; a view draws them faint so the gathering reads as brightness.
 * Integration is RK4 on the unit direction, half a grid cell per step. `spacing`
 * defaults to 1/30 of the map's wider side.
 */
export function flowLines(
  nav: Navigation,
  spacing?: number,
  region?: readonly number[]
): number[][][] {
  const [x0, x1, y0, y1] = nav.bounds;
  const sep = spacing ?? Math.max(x1 - x0, y1 - y0) / 30;
  // where the seeds go: the part of the map shown (lines still run out of it)
  const [rx0, rx1, ry0, ry1] = region
    ? [
        Math.max(x0, region[0]),
        Math.min(x1, region[1]),
        Math.max(y0, region[2]),
        Math.min(y1, region[3]),
      ]
    : [x0, x1, y0, y1];
  if (!(rx1 > rx0) || !(ry1 > ry0)) return [];
  if (!(sep > 0)) return [];
  const step = Math.min((x1 - x0) / (nav.nx - 1), (y1 - y0) / (nav.ny - 1)) / 2;
  const unit = (x: number, y: number): [number, number] | null => {
    const g = descent(nav, x, y);
    if (!g) return null;
    const n = Math.hypot(g[0], g[1]);
    return [g[0] / n, g[1] / n];
  };
  const maxSteps = Math.ceil((2 * (x1 - x0 + (y1 - y0))) / step);
  const trace = (sx: number, sy: number): number[][] => {
    const out: number[][] = [[sx, sy]];
    let x = sx;
    let y = sy;
    let prev = unit(x, y);
    for (let n = 0; n < maxSteps && prev; n += 1) {
      const k1 = prev;
      const k2 = unit(x + (k1[0] * step) / 2, y + (k1[1] * step) / 2);
      if (!k2) break;
      const k3 = unit(x + (k2[0] * step) / 2, y + (k2[1] * step) / 2);
      if (!k3) break;
      const k4 = unit(x + k3[0] * step, y + k3[1] * step);
      if (!k4) break;
      const dx = (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6;
      const dy = (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
      // at a sink (the target) or a ridge the stages disagree: the line is done
      if (k1[0] * k4[0] + k1[1] * k4[1] < 0 || Math.hypot(dx, dy) < 0.5) break;
      const nx = x + dx * step;
      const ny = y + dy * step;
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) break;
      out.push([nx, ny]);
      x = nx;
      y = ny;
      prev = unit(x, y);
      if (prev && prev[0] * dx + prev[1] * dy < 0) break;
    }
    return out;
  };
  const lines: number[][][] = [];
  const cols = Math.max(2, Math.round((rx1 - rx0) / sep));
  const rows = Math.max(2, Math.round((ry1 - ry0) / sep));
  for (let j = 0; j < rows; j += 1)
    for (let i = 0; i < cols; i += 1) {
      const sx = rx0 + ((i + 0.5 + jitter(i, j, 1)) / cols) * (rx1 - rx0);
      const sy = ry0 + ((j + 0.5 + jitter(i, j, 2)) / rows) * (ry1 - ry0);
      // every place the field reaches: the person can stand on the plateau too, and a
      // map explored only in a few spots would otherwise draw almost nothing
      if (!unit(sx, sy)) continue;
      const line = trace(sx, sy);
      if (line.length > 2) lines.push(line);
    }
  return lines;
}

/** A fixed offset in [-0.4, 0.4] for lattice cell `(i, j)`: the same map, the same lines. */
function jitter(i: number, j: number, salt: number): number {
  let h = (i * 374761393 + j * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967296 - 0.5) * 0.8;
}
