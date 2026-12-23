/**
 * The carer's map of a patient, before anything is drawn (backend plan V6, guide 05 §2).
 *
 * One layer at a time over one ground, read like a topographic map: a value in its unit
 * at every place, contours at round values, and nothing at all where too few windows went
 * to say something. Two periods are two selections of the same person's windows on their
 * current map (gap L26), so they share the frame, the scale and the legend; this module
 * refuses to put two different drawings of the map side by side.
 *
 * The backend counts windows (`period`) and hands over the rest of the windows' values
 * (`layers`); the blurring is `landscapeLayers.ts`'s, the same the 3D views use. Nothing
 * here judges a value: it has a unit and a place.
 */
import type { components } from "@/lib/api-types";
import { type BrainLandscape, onMap } from "@/lib/brainLandscape";
import {
  type ContinuousField,
  type LayerSource,
  type ScoreMetric,
  computeMeasure,
  layerTasks,
  measure,
  taskMetrics,
} from "@/lib/landscapeLayers";
import { roundLevels } from "@/lib/contours";

export type PeriodMap = components["schemas"]["LandscapePeriodOut"];
export type SubjectSession = components["schemas"]["SessionOut"];

/** What the ground can show, one at a time. */
export const LAYERS = ["time", "band", "game", "score"] as const;
export type LayerName = (typeof LAYERS)[number];

/** The layer the reader is looking at, with what it needs. */
export type LayerChoice =
  | { layer: "time" }
  | { layer: "band"; band: string }
  | { layer: "game" }
  | { layer: "score"; task: string; metric: ScoreMetric };

/** What a value is counted in; the page writes it after the number. */
export type MapUnit = "timeShare" | "bandShare" | "accuracy" | "dprime" | "ms";

/** A number at every place, and how many windows it stands on. */
export interface ValueField {
  type: "value";
  /** `[row][column]`; null where the layer has nothing at all. */
  value: (number | null)[][];
  /** Windows around each place, one counting 1 on the spot. */
  support: number[][];
  unit: MapUnit;
}

/** Which game was played most around each place. */
export interface AreaField {
  type: "area";
  names: string[];
  /**
   * For each name, `[row][column]`: how far its share of the time is above (or below)
   * the largest of the others. Its ground is where this is at least 0.
   */
  lead: number[][][];
  support: number[][];
}

export type MapField = ValueField | AreaField;

/** How many cells the map's own blur covers: what "around here" is worth. */
function blurCells(landscape: BrainLandscape): number {
  const [x0, x1, y0, y1] = landscape.bounds;
  const { nx, ny } = landscape.grid;
  const sigma = landscape.sigma ?? 0;
  const sx = (sigma * (nx - 1)) / (x1 - x0);
  const sy = (sigma * (ny - 1)) / (y1 - y0);
  return 2 * Math.PI * sx * sy;
}

/**
 * The time spent around each place, as a percentage of the period's time.
 *
 * The backend's density is a share per cell of the grid, a number nobody can picture and
 * that would change with the grid. Spread over the map's own blur it becomes "of a
 * hundred seconds, how many were spent around here", which is what the page says.
 */
export function timeField(
  period: PeriodMap,
  landscape: BrainLandscape
): ValueField {
  const around = blurCells(landscape) * 100;
  return {
    type: "value",
    value: period.density.map((row) => row.map((v) => v * around)),
    support: period.near,
    unit: "timeShare",
  };
}

const UNIT_OF: Record<string, MapUnit> = {
  band: "bandShare",
  accuracy: "accuracy",
  dprime: "dprime",
  ms: "ms",
};

/**
 * One of the other layers for a period, or null when the period has nothing for it (a
 * band never measured, a game never scored). Shares become percentages.
 */
export function layerField(
  source: LayerSource,
  choice: Exclude<LayerChoice, { layer: "time" }>
): MapField | null {
  const flat: number[][] = [];
  if (choice.layer === "game") {
    const field = computeMeasure(source, flat, measure("main"));
    if (!field || field.type !== "categorical") return null;
    const { weights, categories, support } = field;
    return {
      type: "area",
      names: categories,
      lead: weights.map((own, k) =>
        own.map((row, j) =>
          row.map((v, i) => {
            let other = 0;
            weights.forEach((w, m) => {
              if (m !== k && w[j][i] > other) other = w[j][i];
            });
            return v - other;
          })
        )
      ),
      support,
    };
  }
  const field = computeMeasure(
    source,
    flat,
    choice.layer === "band"
      ? measure("band", { band: choice.band })
      : measure("score", { task: choice.task, metric: choice.metric })
  ) as ContinuousField | null;
  if (!field?.support) return null;
  const unit = UNIT_OF[field.unit];
  const scale = unit === "bandShare" || unit === "accuracy" ? 100 : 1;
  return {
    type: "value",
    value: field.value.map((row) =>
      row.map((v) => (v === null ? null : v * scale))
    ),
    support: field.support,
    unit,
  };
}

/** Whether a place stands on enough windows for anything to be said about it. */
export const isKnown = (field: MapField, min: number, i: number, j: number) =>
  field.support[j][i] >= min;

/** The lowest and highest value on known ground, over every period shown. */
export function commonRange(
  fields: readonly (MapField | null)[],
  min: number
): [number, number] | null {
  let low = Infinity;
  let high = -Infinity;
  for (const field of fields) {
    if (field?.type !== "value") continue;
    field.value.forEach((row, j) =>
      row.forEach((v, i) => {
        if (v === null || !isKnown(field, min, i, j)) return;
        low = Math.min(low, v);
        high = Math.max(high, v);
      })
    );
  }
  return low <= high ? [low, high] : null;
}

/**
 * The least two lines may be apart. The colours always run from the palest to the darkest,
 * so without it a map where every round scored about the same would show peaks made of
 * fractions of a point.
 */
const LEAST_STEP: Record<MapUnit, number> = {
  timeShare: 0,
  bandShare: 1,
  accuracy: 5,
  dprime: 0.2,
  ms: 20,
};

/**
 * The round values the contours are drawn at: one set for every period shown. Time
 * starts from nothing, so its lines count up from zero; the others from their lowest.
 */
export function commonLevels(
  fields: readonly (MapField | null)[],
  min: number
): number[] {
  const range = commonRange(fields, min);
  if (!range) return [];
  const time = fields.some(
    (f) => f?.type === "value" && f.unit === "timeShare"
  );
  const unit = fields.find((f) => f?.type === "value")?.unit;
  return roundLevels(
    time ? 0 : range[0],
    range[1],
    6,
    unit ? LEAST_STEP[unit] : 0
  );
}

/** The names that have ground of their own in some period, in first-seen order. */
export function namedAreas(
  fields: readonly (MapField | null)[],
  min: number
): string[] {
  const seen: string[] = [];
  for (const field of fields) {
    if (field?.type !== "area") continue;
    field.names.forEach((name, k) => {
      if (seen.includes(name)) return;
      const has = field.lead[k].some((row, j) =>
        row.some((v, i) => v >= 0 && isKnown(field, min, i, j))
      );
      if (has) seen.push(name);
    });
  }
  return seen;
}

/** The value at a place of the map, to read under a finger; null where nothing is said. */
export function readAt(
  field: MapField,
  landscape: Pick<BrainLandscape, "bounds">,
  min: number,
  x: number,
  y: number
):
  | { known: false; windows: number }
  | { known: true; windows: number; value: number }
  | { known: true; windows: number; name: string }
  | null {
  const ny = field.support.length;
  const nx = field.support[0]?.length ?? 0;
  const [x0, x1, y0, y1] = landscape.bounds;
  const i = Math.round(((x - x0) / (x1 - x0)) * (nx - 1));
  const j = Math.round(((y - y0) / (y1 - y0)) * (ny - 1));
  if (i < 0 || j < 0 || i >= nx || j >= ny) return null;
  const windows = field.support[j][i];
  if (windows < min) return { known: false, windows };
  if (field.type === "area") {
    let best = 0;
    field.lead.forEach((grid, k) => {
      if (grid[j][i] > field.lead[best][j][i]) best = k;
    });
    return { known: true, windows, name: field.names[best] };
  }
  const value = field.value[j][i];
  return value === null
    ? { known: false, windows }
    : { known: true, windows, value };
}

/** One session's windows on the map: when each started and where it is. */
export interface MapTrail {
  t: readonly number[];
  x: readonly number[];
  y: readonly number[];
}

/**
 * The window of the trail nearest to a place, or null when none is within `reach` (map
 * units): what a finger on the map points at.
 */
export function nearestWindow(
  trail: MapTrail,
  x: number,
  y: number,
  reach: number
): number | null {
  let best: number | null = null;
  let closest = reach * reach;
  for (let k = 0; k < trail.t.length; k += 1) {
    const d = (trail.x[k] - x) ** 2 + (trail.y[k] - y) ** 2;
    if (d <= closest) {
      closest = d;
      best = k;
    }
  }
  return best;
}

/** The window a second of the recording belongs to: the last one started by then. */
export function windowAtTime(trail: MapTrail, t: number): number {
  let low = 0;
  let high = trail.t.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (trail.t[mid] <= t) low = mid;
    else high = mid - 1;
  }
  return Math.max(0, low);
}

/**
 * The way a session went over the map, a point every `every` windows (their mean: the
 * path, not its tremor), in pieces that stay on the map: a line stops at the frame and
 * never runs along it. The mean comes first, or a restless signal that steps over the
 * frame every other second would leave no line at all.
 */
export function trailPath(
  trail: MapTrail,
  landscape: BrainLandscape,
  every = 5
): { x: number; y: number }[][] {
  const mean = (v: readonly number[]) =>
    v.reduce((a, b) => a + b, 0) / v.length;
  const pieces: { x: number; y: number }[][] = [];
  let open: { x: number; y: number }[] | null = null;
  for (let k = 0; k < trail.t.length; k += every) {
    const x = mean(trail.x.slice(k, k + every));
    const y = mean(trail.y.slice(k, k + every));
    if (!onMap(landscape, x, y)) {
      open = null;
      continue;
    }
    if (!open) pieces.push((open = []));
    open.push({ x, y });
  }
  return pieces;
}

/** A stretch of days, both ends included, as `YYYY-MM-DD`; an open end is null. */
export interface DayRange {
  from: string | null;
  to: string | null;
}

/** The day of an instant on the reader's own calendar. */
export function dayOf(iso: string | Date): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** `YYYY-MM-DD` moved by whole days. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  // noon, so a change of clock never lands on the day before
  return dayOf(new Date(y, m - 1, d + n, 12));
}

/**
 * A range as the API's `since` and `until`: from the first midnight to the one after the
 * last day, on the reader's own clock (`until` is not included there).
 */
export function rangeQuery(range: DayRange): string {
  const midnight = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d).toISOString();
  };
  const query = new URLSearchParams();
  if (range.from) query.set("since", midnight(range.from));
  if (range.to) query.set("until", midnight(addDays(range.to, 1)));
  const text = query.toString();
  return text ? `?${text}` : "";
}

/**
 * Two periods to start from: the sessions cut in half by number, on a day's edge, each
 * range from its first session to its last. Null with fewer than two days of sessions.
 */
export function halves(days: readonly string[]): [DayRange, DayRange] | null {
  const sorted = [...days].sort();
  if (sorted.length < 2 || sorted[0] === sorted.at(-1)) return null;
  let cut = Math.floor(sorted.length / 2);
  // sessions of one day stay in one period
  while (cut < sorted.length && sorted[cut] === sorted[cut - 1]) cut += 1;
  if (cut === sorted.length) {
    cut = Math.floor(sorted.length / 2);
    while (cut > 0 && sorted[cut] === sorted[cut - 1]) cut -= 1;
  }
  return [
    { from: sorted[0], to: sorted[cut - 1] },
    { from: sorted[cut], to: sorted.at(-1)! },
  ];
}

/** Whether two answers are drawn on the same map, so they can stand side by side. */
export function sameMap(
  a: Pick<PeriodMap, "version" | "epoch">,
  b: Pick<PeriodMap, "version" | "epoch">
): boolean {
  return a.version === b.version && a.epoch === b.epoch;
}

/** The first layer choice of each kind the data allows; absent when it has nothing. */
export function defaultChoice(
  layer: LayerName,
  source: LayerSource | undefined
): LayerChoice | null {
  if (layer === "time") return { layer };
  if (!source) return null;
  if (layer === "band") {
    const names = source.bands?.names ?? [];
    const band = names.includes("alpha") ? "alpha" : names[0];
    return band ? { layer, band } : null;
  }
  if (layer === "game") return layerTasks(source).length > 0 ? { layer } : null;
  for (const task of layerTasks(source)) {
    const [metric] = taskMetrics(source, task);
    if (metric) return { layer, task, metric };
  }
  return null;
}
