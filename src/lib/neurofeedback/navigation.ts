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
 * grid): Dijkstra over a 16-neighbour grid (the 8 neighbours and the knight's moves, so
 * a straight line is off by under 3% in any direction), each edge its length times the
 * mean cost of its two ends. The gradient is read by central differences of the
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
  lambda: number;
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

const STENCIL_16: readonly [number, number][] = [
  ...NEIGHBOURS_8,
  [-2, -1],
  [2, -1],
  [-2, 1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
];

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

/** A min-heap of `[cost, cell]`, enough for Dijkstra on a grid. */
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
 * The navigation potential of a map toward `points` with this `lambda`; null when the
 * map has no grid or there is no target.
 */
export function navigationField(
  map: NavigationMap,
  points: readonly (readonly number[])[],
  lambda: number,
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
  const phi = new Float64Array(n).fill(Infinity);
  const heap = new Heap();
  for (const p of points) {
    const c = cellOf(shell, p[0], p[1]);
    const ci = c % nx;
    const cj = (c - ci) / nx;
    const d =
      Math.hypot(bounds[0] + ci * hx - p[0], bounds[2] + cj * hy - p[1]) *
      cost[c];
    if (d < phi[c]) {
      phi[c] = d;
      heap.push([d, c]);
    }
  }
  const lengths = STENCIL_16.map(([dx, dy]) => Math.hypot(dx * hx, dy * hy));
  const done = new Uint8Array(n);
  while (heap.size > 0) {
    const [d, c] = heap.pop();
    if (done[c]) continue;
    done[c] = 1;
    const ci = c % nx;
    const cj = (c - ci) / nx;
    for (let k = 0; k < STENCIL_16.length; k += 1) {
      const x = ci + STENCIL_16[k][0];
      const y = cj + STENCIL_16[k][1];
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      const m = y * nx + x;
      if (done[m]) continue;
      const next = d + (lengths[k] * (cost[c] + cost[m])) / 2;
      if (next < phi[m]) {
        phi[m] = next;
        heap.push([next, m]);
      }
    }
  }
  return { nx, ny, bounds, z, basin, depth, phi, targetBasins, lambda: lam };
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

/**
 * The flow lines of `-grad Phi`: the paths the navigation reward pays for, each traced
 * from a seed down to the target and back up to where it starts, as polylines
 * `[[x, y], ...]` in map units, ordered downhill (the last point is nearest a target).
 *
 * Evenly spaced (Jobard and Lefer, 1997): seeds are tried on a lattice `spacing` apart,
 * one is skipped when a drawn line passes within `spacing` of it, and a line stops
 * where it comes within half of `spacing` of another, so the lines thin out as they
 * converge on a target instead of piling up. Integration is midpoint (RK2) on the unit
 * direction, a quarter of `spacing` per step, and stops off the grid, where the field is
 * flat or unknown (`descent` null), or where it turns back on itself. Lines shorter than
 * `spacing` are dropped. `spacing` defaults to 1/24 of the map's wider side.
 */
export function flowLines(nav: Navigation, spacing?: number): number[][][] {
  const [x0, x1, y0, y1] = nav.bounds;
  const sep = spacing ?? Math.max(x1 - x0, y1 - y0) / 24;
  if (!(sep > 0)) return [];
  const step = sep / 4;
  const stopAt = sep / 2;
  // drawn points, hashed on cells `sep` wide: a neighbour test reads 3x3 cells
  const cols = Math.max(1, Math.ceil((x1 - x0) / sep));
  const rows = Math.max(1, Math.ceil((y1 - y0) / sep));
  const cells: number[][] = Array.from({ length: cols * rows }, () => []);
  const cellOf = (x: number, y: number) => {
    const ci = Math.min(cols - 1, Math.max(0, Math.floor((x - x0) / sep)));
    const cj = Math.min(rows - 1, Math.max(0, Math.floor((y - y0) / sep)));
    return [ci, cj];
  };
  const near = (x: number, y: number, d: number) => {
    const [ci, cj] = cellOf(x, y);
    for (let b = Math.max(0, cj - 1); b <= Math.min(rows - 1, cj + 1); b += 1)
      for (
        let a = Math.max(0, ci - 1);
        a <= Math.min(cols - 1, ci + 1);
        a += 1
      ) {
        const pts = cells[b * cols + a];
        for (let k = 0; k < pts.length; k += 2)
          if (Math.hypot(pts[k] - x, pts[k + 1] - y) < d) return true;
      }
    return false;
  };
  const unit = (x: number, y: number): [number, number] | null => {
    const g = descent(nav, x, y);
    if (!g) return null;
    const n = Math.hypot(g[0], g[1]);
    return [g[0] / n, g[1] / n];
  };
  const maxSteps = Math.ceil((4 * (x1 - x0 + (y1 - y0))) / step);
  // one direction from the seed: +1 downhill, -1 uphill; the seed itself excluded
  const trace = (sx: number, sy: number, sign: number): number[][] => {
    const out: number[][] = [];
    let x = sx;
    let y = sy;
    let prev: [number, number] | null = null;
    for (let n = 0; n < maxSteps; n += 1) {
      const d0 = unit(x, y);
      if (!d0) break;
      const mx = x + (sign * d0[0] * step) / 2;
      const my = y + (sign * d0[1] * step) / 2;
      const d1 = unit(mx, my);
      if (!d1) break;
      // a sink (the target) or a ridge: the field turns back on itself
      if (prev && prev[0] * d1[0] + prev[1] * d1[1] < 0) break;
      if (d0[0] * d1[0] + d0[1] * d1[1] < 0) break;
      const nx = x + sign * d1[0] * step;
      const ny = y + sign * d1[1] * step;
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) break;
      if (near(nx, ny, stopAt)) break;
      out.push([nx, ny]);
      prev = d1;
      x = nx;
      y = ny;
    }
    return out;
  };
  const lines: number[][][] = [];
  const seeds = Math.max(2, Math.round(Math.max(x1 - x0, y1 - y0) / sep));
  for (let j = 0; j < seeds; j += 1)
    for (let i = 0; i < seeds; i += 1) {
      const sx = x0 + ((i + 0.5) / seeds) * (x1 - x0);
      const sy = y0 + ((j + 0.5) / seeds) * (y1 - y0);
      if (!unit(sx, sy) || near(sx, sy, sep)) continue;
      const line = [
        ...trace(sx, sy, -1).reverse(),
        [sx, sy],
        ...trace(sx, sy, 1),
      ];
      let length = 0;
      for (let k = 1; k < line.length; k += 1)
        length += Math.hypot(
          line[k][0] - line[k - 1][0],
          line[k][1] - line[k - 1][1]
        );
      if (length < sep) continue;
      for (const [px, py] of line) {
        const [ci, cj] = cellOf(px, py);
        cells[cj * cols + ci].push(px, py);
      }
      lines.push(line);
    }
  return lines;
}
