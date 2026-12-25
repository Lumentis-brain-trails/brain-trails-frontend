import type {
  ArchiveBlock,
  ArchiveRecording,
  ArchiveTrail,
} from "@console/lib/client";

/**
 * The EEG archive's pure helpers (backend OPS-0007): the list's filters and paths, the
 * address's keys, the signal's span and traces, the trail's colours. Pages draw; this
 * module decides.
 */

/** A recording's or a person's key, as bt-ops issues them: 16 lowercase hex. */
export function keyParam(value: string | null): string | null {
  return value && /^[0-9a-f]{16}$/.test(value) ? value : null;
}

/** The list's filters, as the controls hold them (empty: any). */
export interface ArchiveFilters {
  protocol: string;
  device: string;
  quality: "" | "good" | "usable" | "poor";
  reve: "" | "yes" | "no";
}

export function noFilters(): ArchiveFilters {
  return { protocol: "", device: "", quality: "", reve: "" };
}

/** Rows per page of the list. */
export const PAGE = 50;

/** The list's path for `filters` and the page after `cursor`. */
export function listPath(
  filters: ArchiveFilters,
  cursor: string | null = null
): string {
  const params = new URLSearchParams();
  if (filters.protocol) params.set("protocol", filters.protocol);
  if (filters.device) params.set("device", filters.device);
  if (filters.quality) params.set("quality", filters.quality);
  if (filters.reve) params.set("has_reve", String(filters.reve === "yes"));
  params.set("limit", String(PAGE));
  if (cursor) params.set("cursor", cursor);
  return `archive/recordings?${params.toString()}`;
}

/** The derivatives a recording has, in the order the table shows them. */
export const DERIVATIVES = ["raw", "clean", "reve", "features"] as const;
export type Derivative = (typeof DERIVATIVES)[number];

export function derivatives(row: ArchiveRecording): Derivative[] {
  return DERIVATIVES.filter((d) => row.derivatives[d]);
}

/** Span lengths the signal view offers, in seconds (bt-ops draws at most 600). */
export const SPANS = [10, 30, 60, 120, 300, 600] as const;

/**
 * A span `[start, start + duration)` kept inside a recording of `total` seconds: a
 * start past the end moves back so the span still shows `duration`, never below 0.
 */
export function clampSpan(
  start: number,
  duration: number,
  total: number | null
): number {
  const end = total ?? Infinity;
  const latest = Math.max(0, end - duration);
  return Math.min(Math.max(0, start), latest);
}

/** The start of the span after (`+1`) or before (`-1`) this one. */
export function stepSpan(
  start: number,
  duration: number,
  total: number | null,
  direction: 1 | -1
): number {
  return clampSpan(start + direction * duration, duration, total);
}

/** The lowest and highest finite value of a trace; a flat or empty one gets ±1. */
export function range(values: readonly (number | null)[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return [-1, 1];
  if (lo === hi) return [lo - 1, hi + 1];
  return [lo, hi];
}

/** A linear map of [lo, hi] onto [a, b]. */
export function scale(lo: number, hi: number, a: number, b: number) {
  const span = hi - lo;
  return (v: number) =>
    span === 0 ? (a + b) / 2 : a + ((v - lo) / span) * (b - a);
}

/**
 * One channel as an SVG path in a lane `[top, top + height]`, time on `[t0, t1]` mapped
 * onto `[0, width]`, values scaled to the lane (higher up). A missing sample breaks the
 * line rather than joining across it.
 */
export function tracePath(
  t: readonly number[],
  values: readonly (number | null)[],
  t0: number,
  t1: number,
  width: number,
  top: number,
  height: number,
  bounds: [number, number] = range(values)
): string {
  const x = scale(t0, t1, 0, width);
  const y = scale(bounds[0], bounds[1], top + height, top);
  const parts: string[] = [];
  let open = false;
  for (let i = 0; i < t.length; i++) {
    const v = values[i];
    if (v === null || v === undefined || !Number.isFinite(v)) {
      open = false;
      continue;
    }
    parts.push(`${open ? "L" : "M"}${x(t[i]).toFixed(1)} ${y(v).toFixed(1)}`);
    open = true;
  }
  return parts.join("");
}

/** A block's span clipped to the drawn window, in pixels; null when outside it. */
export function blockBox(
  block: ArchiveBlock,
  t0: number,
  t1: number,
  width: number
): { x: number; w: number } | null {
  const a = Math.max(block.t_start_s, t0);
  const b = Math.min(block.t_end_s, t1);
  if (b <= a) return null;
  const x = scale(t0, t1, 0, width);
  return { x: x(a), w: x(b) - x(a) };
}

/**
 * Twelve label colours, legible on the light and the dark ground (the Pipeline lab's
 * palette: a block coloured here is coloured there). Unlabelled windows are grey.
 */
export const PALETTE = [
  "#e8a02a",
  "#1bafc4",
  "#7c5ce6",
  "#e2569c",
  "#3f9b55",
  "#d4572c",
  "#3b74d9",
  "#a8872a",
  "#2a9d8f",
  "#b04fc4",
  "#c43b52",
  "#6f8f2e",
] as const;
export const GREY = "#8a8f98";

export type ColourBy = "block" | "trial";

/**
 * The trail's labels and each window's index into them: by block (its label, else its
 * kind) or by trial label. Labels come in order of first appearance, so the first
 * block is always the first colour; -1 is a window without a label.
 */
export function trailLabels(
  trail: ArchiveTrail,
  by: ColourBy
): { labels: string[]; index: number[] } {
  const labels: string[] = [];
  const index = trail.t.map((_, i) => {
    let label: string | null = null;
    if (by === "trial") label = trail.trial[i] ?? null;
    else {
      const b = trail.block[i];
      const block = b === null || b === undefined ? null : trail.blocks[b];
      label = block ? (block.label ?? block.kind ?? null) : null;
    }
    if (label === null) return -1;
    let at = labels.indexOf(label);
    if (at < 0) {
      labels.push(label);
      at = labels.length - 1;
    }
    return at;
  });
  return { labels, index };
}

export function colourOf(index: number): string {
  return index < 0 ? GREY : PALETTE[index % PALETTE.length];
}

/** The trail's points in an SVG box (y up), with their colour, in time order. */
export function trailPoints(
  trail: ArchiveTrail,
  by: ColourBy,
  size: number,
  pad = 10
) {
  const { labels, index } = trailLabels(trail, by);
  const [xlo, xhi] = range(trail.x);
  const [ylo, yhi] = range(trail.y);
  const sx = scale(xlo, xhi, pad, size - pad);
  const sy = scale(ylo, yhi, size - pad, pad);
  return {
    labels,
    points: trail.x.map((x, i) => ({
      x: sx(x),
      y: sy(trail.y[i]),
      colour: colourOf(index[i]),
      labelled: index[i] >= 0,
    })),
  };
}

/** A share (0-1) as a percentage, a dash when unknown. */
export function percent(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "–"
    : `${Math.round(value * 100)}%`;
}

/** Seconds as `m:ss` (or `h:mm:ss`), for span labels and durations. */
export function clock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds))
    return "–";
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
