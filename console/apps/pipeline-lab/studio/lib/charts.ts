/**
 * Pure geometry and data shaping for the Research Studio's SVG figures (OPS-0009).
 *
 * The components in `src/components/studio/charts/` only draw what these functions return,
 * so every number on a figure can be unit-tested without a DOM.
 */
import type { LabStateGraph, LabVariant } from "./types";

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

/** A run value of a step, whether it was routed to the scores or the observations. */
export function runValue(
  variant: LabVariant,
  stepId: string,
  value: string
): number | null {
  const name = `${stepId}.${value}`;
  const found =
    variant.scores.find((s) => s.name === name) ??
    variant.observations.find((o) => o.name === name);
  const v = found?.value;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * How far the walk goes in a given time, for one `dynamic_states` step: the median
 * distance covered in 1 s, `lag` s (the `travel` start's radius), 16 s and 64 s, as the
 * backend reports them (means over the groups it fitted; one window a second). The
 * steps are those whose `travel_radius` the run reports. Points
 * the backend left empty are dropped; a curve with fewer than two points is not drawn.
 */
export interface TravelCurve {
  step: string;
  lag: number;
  points: { seconds: number; distance: number }[];
}

export function travelCurves(
  variant: LabVariant,
  steps: readonly { id: string; kind: string; lag?: number }[]
): TravelCurve[] {
  const curves: TravelCurve[] = [];
  // The run's own values name the steps (the experiment on screen may have changed
  // since the run); the experiment only lends each step's lag, 4 by default.
  const ids = [
    ...new Set(
      [...variant.scores, ...variant.observations]
        .map((v) => v.name)
        .filter((n) => n.endsWith(".travel_radius"))
        .map((n) => n.slice(0, -".travel_radius".length))
    ),
  ];
  for (const id of ids) {
    const step = steps.find(
      (s) => s.id === id && s.kind === "dynamic_states"
    ) ?? { id, kind: "dynamic_states" };
    const lag = step.lag ?? 4;
    const at: [number, string][] = [
      [1, "travel_1s"],
      [lag, "travel_radius"],
      [16, "travel_16s"],
      [64, "travel_64s"],
    ];
    const seen = new Set<number>();
    const points = at
      .map(([seconds, key]) => ({
        seconds,
        distance: runValue(variant, step.id, key),
      }))
      .filter((p): p is { seconds: number; distance: number } => {
        if (p.distance === null || seen.has(p.seconds)) return false;
        seen.add(p.seconds);
        return true;
      })
      .sort((a, b) => a.seconds - b.seconds);
    if (points.length >= 2) curves.push({ step: step.id, lag, points });
  }
  return curves;
}

/** One group's percolation curve (`LabPercolationOut`), checked for shape. */
export interface PercolationCurve {
  step: string;
  group: string;
  k: number;
  /** `[delta, S1, S1 apart]`, delta ascending. */
  curve: [number, number, number][];
  marks: Record<string, number | null>;
}

/** The variant's percolation curves with at least two well-formed rows. */
export function percolationCurves(variant: LabVariant): PercolationCurve[] {
  const raw: unknown[] = variant.percolations ?? [];
  const out: PercolationCurve[] = [];
  for (const item of raw) {
    const p = item as Partial<PercolationCurve> & { curve?: unknown };
    if (typeof p.step !== "string" || !Array.isArray(p.curve)) continue;
    const rows = p.curve
      .filter(
        (r): r is [number, number, number] =>
          Array.isArray(r) &&
          r.length >= 3 &&
          r.every((x) => typeof x === "number" && Number.isFinite(x)) &&
          (r[0] as number) > 0
      )
      .sort((a, b) => a[0] - b[0]);
    if (rows.length < 2) continue;
    out.push({
      step: p.step,
      group: String(p.group ?? ""),
      k: Number(p.k ?? 0),
      curve: rows,
      marks: (p.marks ?? {}) as Record<string, number | null>,
    });
  }
  return out;
}

/** A log10 scale from a positive domain onto a pixel range. */
export function logScale(
  [d0, d1]: [number, number],
  [r0, r1]: [number, number]
): (v: number) => number {
  const l0 = Math.log10(d0);
  const l1 = Math.log10(d1);
  const span = l1 - l0 || 1;
  return (v) => r0 + ((Math.log10(v) - l0) / span) * (r1 - r0);
}

/**
 * The graphs between `dynamic_states`'s final states (`LabStateGraphOut`, backend PR
 * 292): one per group, states placed on `xy` (already in -1..1), edges
 * `P(target | leaving source)`. Edges naming a state the step left out are dropped.
 */
export function stateGraphs(variant: LabVariant): LabStateGraph[] {
  const raw = variant.state_graphs ?? [];
  return raw
    .filter((g) => Array.isArray(g.states) && g.states.length > 0)
    .map((g) => {
      const ids = new Set(g.states.map((s) => s.id));
      return {
        ...g,
        edges: (g.edges ?? []).filter(
          (e) => e.source !== e.target && ids.has(e.source) && ids.has(e.target)
        ),
      };
    });
}

/**
 * An arrow from `a` to `b` bowed to its left, so the two directions of a pair do not
 * overlap, stopped short of both circles (`ra`, `rb`). Returns the path and the point
 * and angle of its head.
 */
export function bowedArrow(
  a: { x: number; y: number },
  b: { x: number; y: number },
  ra: number,
  rb: number,
  bow = 0.18
): { d: string; hx: number; hy: number; angle: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (a.x + b.x) / 2 + nx * len * bow;
  const cy = (a.y + b.y) / 2 + ny * len * bow;
  const toward = (
    p: { x: number; y: number },
    q: { x: number; y: number },
    r: number
  ) => {
    const vx = q.x - p.x;
    const vy = q.y - p.y;
    const l = Math.hypot(vx, vy) || 1;
    return { x: p.x + (vx / l) * r, y: p.y + (vy / l) * r };
  };
  const s = toward(a, { x: cx, y: cy }, ra);
  const e = toward(b, { x: cx, y: cy }, rb);
  const angle = (Math.atan2(e.y - cy, e.x - cx) * 180) / Math.PI;
  return {
    d: `M ${s.x} ${s.y} Q ${cx} ${cy} ${e.x} ${e.y}`,
    hx: e.x,
    hy: e.y,
    angle,
  };
}

// --- Decoding ROC, Feature Importances, Correlations & Head Synchrony Chords ---

export interface RocSeries {
  name: string;
  scheme: "new_person" | "personalized";
  classifier: string;
  auc: number;
  ciLow: number | null;
  ciHigh: number | null;
  balancedAccuracy: number | null;
  f1: number | null;
  shuffledNull: number | null;
  timeOnlyNull: number | null;
  fpr: number[];
  tpr: number[];
  confusion: { tn: number; fp: number; fn: number; tp: number } | null;
}

/** Extract out-of-fold ROC curves, confusion matrices, and null baselines from `classify` scores. */
export function rocCurves(variant: LabVariant): RocSeries[] {
  const byName = new Map(variant.scores.map((s) => [s.name, s]));
  const out: RocSeries[] = [];
  for (const sc of variant.scores) {
    if (
      typeof sc.value !== "number" ||
      (!sc.name.endsWith(".auc_new_person") &&
        !sc.name.endsWith(".auc_personalized"))
    ) {
      continue;
    }
    const prefix = sc.name.split(".")[0];
    const scheme = sc.name.endsWith("new_person")
      ? "new_person"
      : "personalized";
    const det = (sc.detail ?? {}) as Record<string, unknown>;
    const roc = det.roc as { fpr?: unknown; tpr?: unknown } | undefined;
    const fpr = Array.isArray(roc?.fpr)
      ? roc.fpr.filter((x): x is number => typeof x === "number")
      : [0, 1];
    const tpr = Array.isArray(roc?.tpr)
      ? roc.tpr.filter((x): x is number => typeof x === "number")
      : [0, 1];
    const cmRaw = det.confusion as
      { tn?: number; fp?: number; fn?: number; tp?: number } | undefined;
    const confusion =
      cmRaw &&
      typeof cmRaw.tp === "number" &&
      typeof cmRaw.tn === "number" &&
      typeof cmRaw.fp === "number" &&
      typeof cmRaw.fn === "number"
        ? { tn: cmRaw.tn, fp: cmRaw.fp, fn: cmRaw.fn, tp: cmRaw.tp }
        : null;
    out.push({
      name: sc.name,
      scheme,
      classifier: String(det.classifier ?? "logistic"),
      auc: sc.value,
      ciLow: typeof det.ci_low === "number" ? det.ci_low : null,
      ciHigh: typeof det.ci_high === "number" ? det.ci_high : null,
      balancedAccuracy:
        typeof det.balanced_accuracy === "number"
          ? det.balanced_accuracy
          : null,
      f1: typeof det.f1 === "number" ? det.f1 : null,
      shuffledNull:
        byName.get(`${prefix}.auc_shuffled_${scheme}`)?.value ?? null,
      timeOnlyNull:
        byName.get(`${prefix}.auc_time_only_${scheme}`)?.value ?? null,
      fpr: fpr.length >= 2 ? fpr : [0, 1],
      tpr: tpr.length >= 2 ? tpr : [0, 1],
      confusion,
    });
  }
  return out;
}

export interface FeatureImportanceItem {
  feature: string;
  importance: number;
}

/** Extract normalized top feature importances from `classify` step diagnostics. */
export function featureImportances(
  variant: LabVariant
): { step: string; classifier: string; items: FeatureImportanceItem[] }[] {
  const out: {
    step: string;
    classifier: string;
    items: FeatureImportanceItem[];
  }[] = [];
  for (const sc of variant.scores) {
    if (!sc.name.endsWith(".auc_new_person")) continue;
    const det = (sc.detail ?? {}) as Record<string, unknown>;
    if (!Array.isArray(det.top_features) || det.top_features.length === 0)
      continue;
    const items = det.top_features
      .map((f) => {
        const rec = f as { feature?: unknown; importance?: unknown };
        return {
          feature: String(rec.feature ?? ""),
          importance: Number(rec.importance ?? 0),
        };
      })
      .filter(
        (f) => f.feature && Number.isFinite(f.importance) && f.importance > 0
      );
    if (items.length > 0) {
      out.push({
        step: sc.name.split(".")[0],
        classifier: String(det.classifier ?? "logistic"),
        items,
      });
    }
  }
  return out;
}

export interface CorrelationPair {
  var_a: string;
  var_b: string;
  n: number;
  r: number;
  p_value: number;
  q_fdr: number | null;
}

export interface CorrelationGrid {
  method: string;
  variables: string[];
  pairs: CorrelationPair[];
}

/** Extract Pearson / Spearman / Partial correlation matrix from `mixed_models`. */
export function correlationGrid(variant: LabVariant): CorrelationGrid | null {
  const lmm = variant.mixed_models as
    | {
        correlation_method?: string;
        correlations?: {
          variables?: string[];
          pairs?: CorrelationPair[];
        };
      }
    | null
    | undefined;
  const vars = lmm?.correlations?.variables ?? [];
  const pairs = (lmm?.correlations?.pairs ?? []).filter(
    (p) => typeof p.r === "number" && Number.isFinite(p.r)
  );
  if (vars.length < 2 || pairs.length === 0) return null;
  return {
    method: String(lmm?.correlation_method ?? "pearson"),
    variables: vars,
    pairs,
  };
}

export interface ChordArc {
  chA: string;
  chB: string;
  weight: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  d: string;
}

/** Build quadratic Bezier chords connecting 4-sensor Muse head positions weighted by synchrony. */
export function headChordArcs(
  channels: readonly string[],
  matrix: readonly (readonly number[])[],
  cx: number,
  cy: number,
  radius: number
): ChordArc[] {
  const arcs: ChordArc[] = [];
  for (let i = 0; i < channels.length; i++) {
    for (let j = i + 1; j < channels.length; j++) {
      const w = matrix[i]?.[j];
      const posA = MUSE_POSITIONS[channels[i]];
      const posB = MUSE_POSITIONS[channels[j]];
      if (
        typeof w !== "number" ||
        !Number.isFinite(w) ||
        !posA ||
        !posB ||
        w <= 0
      ) {
        continue;
      }
      const x1 = cx + posA.x * radius;
      const y1 = cy + posA.y * radius;
      const x2 = cx + posB.x * radius;
      const y2 = cy + posB.y * radius;
      // Pull control point gently toward the scalp center so chords curve naturally
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const qx = mx * 0.65 + cx * 0.35;
      const qy = my * 0.65 + cy * 0.35;
      arcs.push({
        chA: channels[i],
        chB: channels[j],
        weight: Math.max(0, Math.min(1, w)),
        x1,
        y1,
        x2,
        y2,
        d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      });
    }
  }
  return arcs.sort((a, b) => a.weight - b.weight);
}
