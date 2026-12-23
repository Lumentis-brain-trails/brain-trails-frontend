/**
 * Pure geometry and data shaping for the Research Studio's SVG figures (OPS-0009).
 *
 * The components in `src/components/studio/charts/` only draw what these functions return,
 * so every number on a figure can be unit-tested without a DOM.
 */
import type { LabVariant } from "./types";

/** A linear map from a data domain onto a pixel range; a flat domain maps to the middle. */
export function linearScale(
  domain: readonly [number, number],
  range: readonly [number, number]
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  if (!Number.isFinite(span) || span === 0) {
    const mid = (r0 + r1) / 2;
    return () => mid;
  }
  return (value) => r0 + ((value - d0) / span) * (r1 - r0);
}

/** Smallest and largest finite value, or `[0, 1]` when there is none. */
export function extent(values: readonly number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo === Infinity ? [0, 1] : [lo, hi];
}

/** Round tick values ("1, 2, 5 × 10ⁿ" steps) covering `[min, max]`. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const raw = (max - min) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 1e-9; v += step) {
    ticks.push(Number(v.toPrecision(12)));
  }
  return ticks;
}

/** Linear-interpolated quantile of an already sorted array. */
function quantileSorted(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface BoxStats {
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
}

/** Five-number summary plus mean of the finite values. */
export function boxStats(values: readonly number[]): BoxStats | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  return {
    n: sorted.length,
    min: sorted[0],
    q1: quantileSorted(sorted, 0.25),
    median: quantileSorted(sorted, 0.5),
    q3: quantileSorted(sorted, 0.75),
    max: sorted[sorted.length - 1],
    mean,
  };
}

/**
 * Gaussian kernel density at `points` evaluation positions across the values' extent,
 * with Silverman's rule-of-thumb bandwidth. Densities are normalised to a peak of 1 so a
 * half-violin can be scaled to any width.
 */
export function kernelDensity(
  values: readonly number[],
  points = 40
): { x: number; density: number }[] {
  const finite = values.filter(Number.isFinite);
  if (finite.length < 2) return [];
  const n = finite.length;
  const mean = finite.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(
    finite.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)
  );
  const [lo, hi] = extent(finite);
  const bandwidth = 1.06 * (sd || (hi - lo) / 4 || 1) * n ** -0.2;
  const out: { x: number; density: number }[] = [];
  for (let i = 0; i < points; i++) {
    const x = lo + ((hi - lo) * i) / (points - 1);
    let sum = 0;
    for (const v of finite) sum += Math.exp(-0.5 * ((x - v) / bandwidth) ** 2);
    out.push({ x, density: sum });
  }
  const peak = Math.max(...out.map((p) => p.density));
  return out.map((p) => ({ x: p.x, density: peak > 0 ? p.density / peak : 0 }));
}

/** SVG path through `(xs[i], ys[i])`, skipping non-finite points by starting a new segment. */
export function linePath(
  xs: readonly number[],
  ys: readonly number[],
  sx: (v: number) => number,
  sy: (v: number) => number
): string {
  let d = "";
  let pen = false;
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${sx(xs[i]).toFixed(2)},${sy(ys[i]).toFixed(2)}`;
    pen = true;
  }
  return d;
}

/** Closed SVG area between `lo` and `hi` (a ±SEM ribbon). */
export function ribbonPath(
  xs: readonly number[],
  lo: readonly number[],
  hi: readonly number[],
  sx: (v: number) => number,
  sy: (v: number) => number
): string {
  const n = Math.min(xs.length, lo.length, hi.length);
  if (n === 0) return "";
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i < n; i++) {
    top.push(`${sx(xs[i]).toFixed(2)},${sy(hi[i]).toFixed(2)}`);
    bottom.push(`${sx(xs[i]).toFixed(2)},${sy(lo[i]).toFixed(2)}`);
  }
  return `M${top.join("L")}L${bottom.reverse().join("L")}Z`;
}

/** Diverging blue-white-red colour for a value scaled to `[-1, 1]` (clamped). */
export function divergingColor(t: number): string {
  const v = Math.max(-1, Math.min(1, Number.isFinite(t) ? t : 0));
  const mix = (a: number, b: number, f: number) => Math.round(a + (b - a) * f);
  const white = [245, 245, 245];
  const end = v < 0 ? [59, 110, 220] : [220, 70, 60];
  const f = Math.abs(v);
  return `rgb(${mix(white[0], end[0], f)},${mix(white[1], end[1], f)},${mix(white[2], end[2], f)})`;
}

/** Sequential dark-to-bright colour for a value in `[0, 1]` (clamped). */
export function sequentialColor(t: number): string {
  const v = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const stops = [
    [24, 30, 64],
    [40, 110, 160],
    [70, 190, 150],
    [250, 230, 90],
  ];
  const pos = v * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const c = stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Head-plot positions of the four Muse electrodes on a unit circle (nose up). */
export const MUSE_POSITIONS: Record<string, { x: number; y: number }> = {
  TP9: { x: -0.82, y: 0.25 },
  AF7: { x: -0.42, y: -0.72 },
  AF8: { x: 0.42, y: -0.72 },
  TP10: { x: 0.82, y: 0.25 },
};

/** Per-label values of one measure column, read from a variant's unit rows. */
export function measureByLabel(
  variant: LabVariant,
  column: string
): { label: string; values: number[]; persons: string[] }[] {
  const index = variant.columns.findIndex((c) => c.name === column);
  if (index < 0) return [];
  const groups = new Map<string, { values: number[]; persons: string[] }>();
  for (const row of variant.rows) {
    const value = row.values[index];
    if (value === null || value === undefined || !Number.isFinite(value))
      continue;
    const label = row.label ?? "—";
    const group = groups.get(label) ?? { values: [], persons: [] };
    group.values.push(value);
    group.persons.push(row.person);
    groups.set(label, group);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, g]) => ({ label, ...g }));
}

/**
 * Person means of one measure in two labels, for the paired-subject lines of a raincloud:
 * only people seen in both labels are returned.
 */
export function pairedPersonMeans(
  groups: readonly { label: string; values: number[]; persons: string[] }[],
  a: string,
  b: string
): { person: string; a: number; b: number }[] {
  const meanBy = (label: string) => {
    const group = groups.find((g) => g.label === label);
    const sums = new Map<string, { sum: number; n: number }>();
    group?.values.forEach((v, i) => {
      const s = sums.get(group.persons[i]) ?? { sum: 0, n: 0 };
      s.sum += v;
      s.n += 1;
      sums.set(group.persons[i], s);
    });
    return new Map([...sums].map(([p, s]) => [p, s.sum / s.n]));
  };
  const ma = meanBy(a);
  const mb = meanBy(b);
  return [...ma.keys()]
    .filter((p) => mb.has(p))
    .sort()
    .map((person) => ({ person, a: ma.get(person)!, b: mb.get(person)! }));
}

/** Untyped figure payloads of a variant, narrowed to the shapes `neuro.py` emits. */
export interface PsdCurve {
  label: string;
  n_windows: number;
  freqs_hz: number[];
  log_power_mean: number[];
  log_power_sem: number[];
  aperiodic_fit: number[] | null;
}

export interface Topography {
  label: string;
  channels: string[];
  bands: Record<string, number[]>;
}

export interface ConnectivityMatrix {
  label: string;
  band: string;
  metric: string;
  n_windows: number;
  channels: string[];
  matrix: number[][];
}

export interface ErpWave {
  label: string;
  n_epochs: number;
  times_ms: number[];
  channels: string[];
  mean_uv: number[][];
  sem_uv: number[][];
  window_ms: [number, number];
}

const isNumArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((x) => typeof x === "number");

/** Keep only well-formed PSD curves. */
export function psdCurves(variant: LabVariant): PsdCurve[] {
  return (variant.psds ?? []).filter(
    (p): p is PsdCurve & Record<string, unknown> =>
      typeof p.label === "string" &&
      isNumArray(p.freqs_hz) &&
      isNumArray(p.log_power_mean) &&
      isNumArray(p.log_power_sem)
  );
}

/** Keep only well-formed scalp topographies. */
export function topographies(variant: LabVariant): Topography[] {
  return (variant.topographies ?? []).filter(
    (t): t is Topography & Record<string, unknown> =>
      typeof t.label === "string" &&
      Array.isArray(t.channels) &&
      typeof t.bands === "object" &&
      t.bands !== null
  );
}

/** Keep only well-formed square connectivity matrices. */
export function connectivities(variant: LabVariant): ConnectivityMatrix[] {
  return (variant.connectivities ?? []).filter(
    (c): c is ConnectivityMatrix & Record<string, unknown> =>
      typeof c.label === "string" &&
      Array.isArray(c.channels) &&
      Array.isArray(c.matrix) &&
      c.matrix.length === c.channels.length
  );
}

/** Keep only well-formed ERP grand averages. */
export function erpWaves(variant: LabVariant): ErpWave[] {
  return (variant.erps ?? []).filter(
    (e): e is ErpWave & Record<string, unknown> =>
      typeof e.label === "string" &&
      isNumArray(e.times_ms) &&
      Array.isArray(e.mean_uv) &&
      Array.isArray(e.channels)
  );
}
