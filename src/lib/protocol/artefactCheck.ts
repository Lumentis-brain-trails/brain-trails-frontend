/**
 * Pure model and millisecond sequence export for the `artefact-check` block kind.
 *
 * Designed for EEG preprocessing validation: the participant triggers controlled spans
 * (`eyes_closed`, `eyes_open`, bracketed by `start` and `stop` markers) and cued brief
 * artefacts (`blink`, `eye_movement_lr`, `jaw_clench`, `nod_head`, `turn_head`,
 * `adjust_headband`, stamped at the exact end of a countdown when the participant
 * performs the action). Every stamped event records both the fitted EEG session clock
 * (`t_eeg_ms = t_session_s * 1000`) and the monotonic run clock (`t_run_ms`) so offline
 * cleaners, blink detectors and window flaggers can be audited to the millisecond.
 */

import type { Marker } from "./marker";

export const ARTEFACT_ACTION_IDS = [
  "eyes_closed",
  "eyes_open",
  "blink",
  "eye_movement_lr",
  "jaw_clench",
  "nod_head",
  "turn_head",
  "adjust_headband",
] as const;

export type ArtefactActionId = (typeof ARTEFACT_ACTION_IDS)[number];

export type ArtefactActionMode = "span" | "countdown";

export interface ArtefactActionSpec {
  id: ArtefactActionId;
  /** Letter label matching the laboratory checklist (`a`–`g`, with `D` for eye L-R). */
  code: string;
  /** Digit shortcut (`1`–`8`) so actions can be triggered without reaching for the mouse. */
  shortcut: string;
  mode: ArtefactActionMode;
}

/**
 * The eight calibration actions in checklist order:
 * a) eyes closed (1 min, then tone)
 * b) eyes open (1 min, then tone)
 * c) blink (countdown -> tracker at end)
 * D) left-right eye movement (countdown -> tracker at end)
 * d) jaw clench (countdown -> tracker at end)
 * e) nod head (countdown -> tracker at end)
 * f) turn head (countdown -> tracker at end)
 * g) adjusting the headband (countdown -> tracker at end)
 */
export const ARTEFACT_ACTIONS: readonly ArtefactActionSpec[] = [
  { id: "eyes_closed", code: "a", shortcut: "1", mode: "span" },
  { id: "eyes_open", code: "b", shortcut: "2", mode: "span" },
  { id: "blink", code: "c", shortcut: "3", mode: "countdown" },
  { id: "eye_movement_lr", code: "D", shortcut: "4", mode: "countdown" },
  { id: "jaw_clench", code: "d", shortcut: "5", mode: "countdown" },
  { id: "nod_head", code: "e", shortcut: "6", mode: "countdown" },
  { id: "turn_head", code: "f", shortcut: "7", mode: "countdown" },
  { id: "adjust_headband", code: "g", shortcut: "8", mode: "countdown" },
] as const;

export type ArtefactEventEdge = "start" | "stop" | "mark";

export interface ArtefactSequenceRow {
  /** 1-based ordinal in the recorded sequence. */
  index: number;
  /** Canonical action identifier (`eyes_closed`, `blink`, `jaw_clench`, ...). */
  action: ArtefactActionId;
  /** `"start"` / `"stop"` for 1-minute reference spans; `"mark"` at countdown end. */
  event: ArtefactEventEdge;
  /**
   * Primary millisecond timestamp for preprocessing alignment: `t_eeg_ms` whenever an
   * EEG clock fit is active, otherwise `t_run_ms`.
   */
  t_ms: number;
  /** Fitted EEG session clock in milliseconds (`t_session_s * 1000`), or null without EEG. */
  t_eeg_ms: number | null;
  /** Browser monotonic run clock in milliseconds since protocol start. */
  t_run_ms: number;
  /** Which clock `t_ms` comes from. */
  clock: "eeg" | "run";
  /** Span duration in milliseconds on `"stop"` rows; null on `"start"` and `"mark"`. */
  duration_ms: number | null;
  /** True when a timed span was stopped early by the participant. */
  early: boolean;
  /** Shared identifier pairing a span's `"start"` and `"stop"` rows; null for `"mark"`. */
  span_id: number | null;
  /** Live preprocessing detector flags observed during the event window (`blink`, `muscle_jaw`, ...). */
  live_flags: string[];
  /** ISO-8601 wall-clock timestamp corresponding to the observed frame. */
  wall_clock_iso: string;
}

const MARKER_LABELS = new Set([
  "artefact_span_start",
  "artefact_span_end",
  "artefact_mark",
]);

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function isActionId(value: unknown): value is ArtefactActionId {
  return (
    typeof value === "string" &&
    (ARTEFACT_ACTION_IDS as readonly string[]).includes(value)
  );
}

/** Wall-clock ISO string corresponding to a `performance.now()` timestamp. */
export function hostMsToIso(hostMs: number): string {
  const origin =
    typeof performance !== "undefined" &&
    Number.isFinite(performance.timeOrigin)
      ? performance.timeOrigin
      : Date.now() - hostMs;
  return new Date(origin + hostMs).toISOString();
}

/**
 * Build one millisecond sequence row from a host-stamped `Marker` (or from fallback
 * host timing in unit tests where `ctx.emit` is a bare mock returning `undefined`).
 */
export function buildArtefactRow(args: {
  index: number;
  action: ArtefactActionId;
  event: ArtefactEventEdge;
  hostMs: number;
  mountedHostMs: number;
  marker?: Marker | void;
  durationMs?: number | null;
  early?: boolean;
  spanId?: number | null;
  liveFlags?: readonly string[];
  wallClockIso?: string;
}): ArtefactSequenceRow {
  const {
    index,
    action,
    event,
    hostMs,
    mountedHostMs,
    marker,
    durationMs = null,
    early = false,
    spanId = null,
    liveFlags = [],
    wallClockIso,
  } = args;
  const tEegMs =
    marker && marker.tSessionS !== null
      ? roundMs(marker.tSessionS * 1000)
      : null;
  const tRunMs = marker
    ? roundMs(marker.tRunMs)
    : roundMs(Math.max(0, hostMs - mountedHostMs));
  const clock: "eeg" | "run" = tEegMs !== null ? "eeg" : "run";
  return {
    index,
    action,
    event,
    t_ms: tEegMs ?? tRunMs,
    t_eeg_ms: tEegMs,
    t_run_ms: tRunMs,
    clock,
    duration_ms: durationMs === null ? null : roundMs(durationMs),
    early,
    span_id: spanId,
    live_flags: [...liveFlags],
    wall_clock_iso: wallClockIso ?? hostMsToIso(hostMs),
  };
}

/**
 * Reconstruct the recorded millisecond sequence from the runner's `Marker` stream.
 *
 * Used on the post-run completion screen so the participant can still download the exact
 * sequence after finishing or stopping the session early.
 */
export function artefactRowsFromMarkers(
  markers: readonly Marker[]
): ArtefactSequenceRow[] {
  const rows: ArtefactSequenceRow[] = [];
  for (const marker of markers) {
    if (!MARKER_LABELS.has(marker.label)) continue;
    const action = marker.meta?.action;
    if (!isActionId(action)) continue;
    const event: ArtefactEventEdge =
      marker.label === "artefact_span_start"
        ? "start"
        : marker.label === "artefact_span_end"
          ? "stop"
          : "mark";
    const rawDuration = marker.meta?.duration_ms;
    const rawSpanId = marker.meta?.span_id;
    const rawIso = marker.meta?.wall_clock_iso;
    const rawLiveFlags = Array.isArray(marker.meta?.live_flags)
      ? marker.meta.live_flags.filter(
          (f): f is string => typeof f === "string" && f.length > 0
        )
      : [];
    rows.push(
      buildArtefactRow({
        index: rows.length + 1,
        action,
        event,
        hostMs: marker.tMonotonicMs,
        mountedHostMs: 0,
        marker,
        durationMs:
          typeof rawDuration === "number" && Number.isFinite(rawDuration)
            ? rawDuration
            : null,
        early: marker.meta?.early === true,
        spanId:
          typeof rawSpanId === "number" && Number.isFinite(rawSpanId)
            ? rawSpanId
            : null,
        liveFlags: rawLiveFlags,
        wallClockIso:
          typeof rawIso === "string" && rawIso.length > 0 ? rawIso : undefined,
      })
    );
  }
  return rows;
}

function csvCell(value: string | number | boolean | null): string {
  if (value === null) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Serialize the millisecond sequence to RFC-4180 CSV. */
export function formatArtefactCsv(
  rows: readonly ArtefactSequenceRow[]
): string {
  const header = [
    "index",
    "action",
    "event",
    "t_ms",
    "t_eeg_ms",
    "t_run_ms",
    "clock",
    "duration_ms",
    "early",
    "span_id",
    "live_flags",
    "wall_clock_iso",
  ].join(",");
  const lines = rows.map((row) =>
    [
      row.index,
      row.action,
      row.event,
      row.t_ms.toFixed(2),
      row.t_eeg_ms === null ? "" : row.t_eeg_ms.toFixed(2),
      row.t_run_ms.toFixed(2),
      row.clock,
      row.duration_ms === null ? "" : row.duration_ms.toFixed(2),
      row.early,
      row.span_id,
      row.live_flags.join(";"),
      row.wall_clock_iso,
    ]
      .map(csvCell)
      .join(",")
  );
  return `${[header, ...lines].join("\n")}\n`;
}

/** Serialize the millisecond sequence to structured JSON with metadata. */
export function formatArtefactJson(
  rows: readonly ArtefactSequenceRow[],
  meta: { sessionId?: string | null; recordingId?: string | null } = {}
): string {
  return `${JSON.stringify(
    {
      schema: "brain-trails.artefact-sequence.v1",
      exported_at_iso: new Date().toISOString(),
      session_id: meta.sessionId ?? null,
      recording_id: meta.recordingId ?? null,
      unit: "ms",
      count: rows.length,
      events: rows,
    },
    null,
    2
  )}\n`;
}

/** Filename stem carrying an ISO compact timestamp so downloads never overwrite each other. */
export function artefactFilename(
  ext: "csv" | "json",
  sessionId?: string | null
): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace(/Z$/, "");
  const suffix = sessionId ? `-${sessionId.slice(0, 8)}` : "";
  return `artefact-sequence${suffix}-${stamp}.${ext}`;
}

/** Trigger a client-side file download of `content`. */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  if (typeof document === "undefined" || typeof Blob === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
