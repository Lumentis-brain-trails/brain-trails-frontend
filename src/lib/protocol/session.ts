/**
 * The session lifecycle: start a protocol, post its plan, finish with the capture.
 *
 * A session ties together (backend V3-0004, V3-0005) a protocol version, an EEG
 * recording captured in the browser, the plan resolved from the version's tree, and one
 * event timeline on the EEG clock. The backend owns the facts the frontend must not
 * invent: the `seed`, so a replay reproduces the run exactly, and the version's tree, so
 * what ran is what was published.
 *
 * `task_label` is deliberately never sent. It is a closed CHECK constraint in SQL;
 * sending an unlisted label would fail at the database rather than at the API.
 */

import { api, ApiRequestError, type WriteOptions } from "@/lib/api";
import type { CaptureFiles } from "@/lib/muse/captureFiles";
import { uploadToStorage } from "@/lib/upload";
import { MAX_EVENTS_PER_BATCH, type WireEvent } from "./marker";
import type { components } from "@/lib/api-types";
import type { ProtocolDefinition } from "./types";

/** A session as the app sees it (the backend's `SessionOut`, generated). */
export type StimulusSession = components["schemas"]["SessionOut"];

/** What `POST /sessions` adds: where the EEG goes, the tree, the seed, the media. */
export type StimulusSessionStart = components["schemas"]["SessionStartOut"];

export interface StartSessionOptions {
  /** An earlier published version; the current one by default. */
  version?: number;
  title?: string;
  device?: string;
  params?: Record<string, unknown>;
  /** Record someone else, in their organisation (operator mode, backend T3). */
  subjectId?: string;
  /** Run an assignment: its pinned version, counted when the run finishes (T3). */
  assignmentId?: string;
  /**
   * The warnings the person acknowledged before Start. The backend refuses a protocol
   * with visual blocks without `photosensitivity` and records it in the timeline (H4).
   */
  acknowledged?: "photosensitivity"[];
  /** The operator console on this machine drives the run (T1): labels it for the stats. */
  console?: "local";
}

/**
 * Open a session running a protocol (backend V3-0004, V3-0005).
 *
 * The EEG is captured in the browser and uploaded at finish: the response carries the
 * presigned forms for the session CSV, the extras sidecar and the raw capture.
 */
export function startSession(
  protocolId: string,
  options: StartSessionOptions = {}
): Promise<StimulusSessionStart> {
  return api.post<StimulusSessionStart>("sessions", {
    protocol_id: protocolId,
    capture: "upload",
    ...(options.version ? { version: options.version } : {}),
    ...(options.title ? { title: options.title } : {}),
    device: options.device ?? "muse-2",
    params: options.params ?? {},
    ...(options.subjectId ? { subject_id: options.subjectId } : {}),
    ...(options.assignmentId ? { assignment_id: options.assignmentId } : {}),
    ...(options.acknowledged?.length
      ? { acknowledged: options.acknowledged }
      : {}),
    ...(options.console ? { console: options.console } : {}),
  });
}

/**
 * Store the plan this run resolved, before its first block: review and analysis read
 * what was shown, not what could have been. Safe to retry with the same plan.
 */
export async function postPlan(
  sessionId: string,
  plan: ProtocolDefinition
): Promise<void> {
  await api.post(`sessions/${sessionId}/plan`, { plan });
}

export type CaptureForms = components["schemas"]["CaptureForms"];
export type CaptureKeys = components["schemas"]["CaptureKeys"];

/**
 * Upload a run's capture files through the session's forms; returns the keys `finish`
 * expects. The raw capture is left out when it exceeds its cap - the EEG still goes up.
 */
export async function uploadCapture(
  forms: CaptureForms,
  files: CaptureFiles,
  onProgress: (pct: number) => void
): Promise<CaptureKeys> {
  const plan: [CaptureForms["original"], Blob][] = [
    [forms.original, files.csv],
  ];
  if (files.extras) plan.push([forms.extras, files.extras]);
  if (files.ble && files.ble.size <= forms.max_ble_mb * 1024 * 1024)
    plan.push([forms.ble, files.ble]);
  const total = plan.reduce((n, [, blob]) => n + blob.size, 0);
  let done = 0;
  for (const [form, blob] of plan) {
    await uploadToStorage({ ...form, max_mb: forms.max_mb }, blob, (pct) =>
      onProgress(((done + (blob.size * pct) / 100) / total) * 100)
    );
    done += blob.size;
  }
  const sent = (form: CaptureForms["original"]) =>
    plan.some(([f]) => f === form) ? form.key : null;
  return {
    original: forms.original.key,
    extras: sent(forms.extras),
    ble: sent(forms.ble),
  };
}

export interface FinishOptions {
  summary: Record<string, unknown>;
  aborted: boolean;
  /** The uploaded capture; omitted only for an aborted run that captured nothing. */
  capture?: CaptureKeys;
  /**
   * The headband of a program session recorded nothing that can be sent: it closes as a
   * session without EEG, its games whole (plan V6, sprint 4).
   */
  headbandLost?: boolean;
  /**
   * Events the batches may not have delivered; the backend drops what it already has.
   * Posted through the events endpoint in batches before the finish itself, so no
   * request grows with the length of the run (the BFF caps a body at 4.5 MB).
   */
  events?: WireEvent[];
  /**
   * How each of its requests is made: a deadline, or a lost sign-in left to the caller
   * instead of a redirect that would take the unsaved run with it.
   */
  write?: WriteOptions;
}

/**
 * What a save got through, kept by the caller across retries so that a retry repeats
 * only what is left.
 */
export interface FinishProgress {
  /**
   * Set once every owed event was delivered and finish was sent. From then on a retry
   * sends finish alone: the events are in, and if the first finish closed the session
   * (its answer lost), the events endpoint would only answer 409 `session_closed`.
   */
  finishSent?: boolean;
}

/**
 * The backend's answer to anything posted to a session that has already ended. For a
 * save it means the first finish went through and only its answer was lost.
 */
export function isSessionClosed(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 409 &&
    error.error.code === "session_closed"
  );
}

/**
 * Close a session: send the events still owed, store the capture, merge the timeline,
 * start the analysis.
 *
 * Idempotent on the backend (events are de-duplicated on `(t, type, seq)` at finish, a
 * finish on a closed session returns it unchanged), so a failed call can simply be
 * retried with the same `progress`. A 409 `session_closed` from the events endpoint
 * means an earlier finish already closed the run: the remaining batches are dropped and
 * finish is asked for the closed session. Should finish itself answer `session_closed`,
 * the run is saved too and the result is `null`. Anything else throws.
 */
export async function finishSession(
  sessionId: string,
  options: FinishOptions,
  progress: FinishProgress = {}
): Promise<StimulusSession | null> {
  const events = progress.finishSent ? [] : (options.events ?? []);
  try {
    for (let i = 0; i < events.length; i += MAX_EVENTS_PER_BATCH)
      await api.post(
        `sessions/${sessionId}/events`,
        { events: events.slice(i, i + MAX_EVENTS_PER_BATCH) },
        options.write
      );
  } catch (e) {
    if (!isSessionClosed(e)) throw e;
  }
  progress.finishSent = true;
  try {
    return await api.post<StimulusSession>(
      `sessions/${sessionId}/finish`,
      {
        summary: options.summary,
        aborted: options.aborted,
        ...(options.capture ? { capture: options.capture } : {}),
        ...(options.headbandLost ? { headband_lost: true } : {}),
      },
      options.write
    );
  } catch (e) {
    if (isSessionClosed(e)) return null;
    throw e;
  }
}

export type ResolvedProtocol =
  { ok: true; protocol: ProtocolDefinition } | { ok: false; error: string };
