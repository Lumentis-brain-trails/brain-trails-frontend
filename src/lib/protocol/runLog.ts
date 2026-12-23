/**
 * The timeline of a run the person drives themselves, without React.
 *
 * `ProtocolRunner` stamps a session with EEG: it owns the black stage, the stop prompt
 * and an operator's commands. A session without a headband (capture `none`, backend
 * V5-0007) is led by the training app's own calm screens, so it cannot mount that
 * runner; what it must share with it is the timeline. `createRunLog` writes the markers
 * the runner writes for the same moments (the plan's start and end markers,
 * `block_start`/`block_end` around every step resolved from a block, each marker with
 * its step's provenance, a tab hidden and shown again, `run_aborted`), because the
 * backend scores such a session from them alone (`app.scores`).
 *
 * As in the runner, only this reads a clock: a step describes what happened and may
 * offer the host time it observed (decision V2-0002). No headband means no EEG clock:
 * every marker is on the run clock and says so on the wire (`t_session_estimated`). With
 * one (plan V6, sprint 4) the caller hands its anchor and the markers carry EEG seconds.
 */

import type { ClockAnchor } from "./clock";
import {
  type Marker,
  type MarkerDraft,
  UI_UNCERTAINTY_MS,
  timingMeta,
} from "./marker";
import type { MarkerSink } from "./sink";
import { type ProtocolDefinition, protocolMeta } from "./types";

export interface RunLogOptions {
  /** The person, or their system, asked for less motion: `motion_profile` on each marker. */
  reducedMotion?: boolean;
  /** The EEG clock of a session with a headband (`eegAnchor`). */
  anchor?: ClockAnchor | null;
  /** The host clock, `performance.now()` unless a test brings its own. */
  now?: () => number;
}

export interface RunLog {
  /** The run begins now: the run clock starts and the plan's start marker is stamped. */
  begin(): void;
  /** Step `index` is on screen: `block_start`, then the step's own start marker. */
  startStep(index: number): void;
  /**
   * A marker of step `index`, with the step's provenance. Dropped unless that step is
   * the one on screen: a renderer still unmounting must not write into the next block.
   */
  emit(index: number, draft: MarkerDraft, atHostMs?: number): void;
  /**
   * A marker of what happens **between** two steps (the moment with Frank): it belongs to
   * no step of the plan and brings its own block, if it has one. Dropped while a step is
   * on screen, whose markers go through `emit`.
   */
  between(draft: MarkerDraft, atHostMs?: number): void;
  /**
   * Step `index` ended: its own end marker, then `block_end` with the block's
   * `duration` in seconds and `endMeta` (`ended_by: "user"` when the person left it).
   */
  endStep(index: number, endMeta?: Record<string, unknown>): void;
  /** The page was hidden, or is back: both edges, and how long it lasted. */
  visibility(hidden: boolean): void;
  /** The plan ran to its end: its end marker. Nothing is stamped afterwards. */
  end(): void;
  /**
   * The person stopped before the end: `run_aborted`, with the step on screen, or the
   * step that would have come next when they stopped between two. Nothing is stamped
   * afterwards.
   */
  abort(at: { stepIndex: number; between?: boolean }): void;
  /** True once the run ended or was stopped. */
  readonly closed: boolean;
}

/** A log for one run of `plan`, writing into `sink`. */
export function createRunLog(
  plan: ProtocolDefinition,
  sink: MarkerSink,
  options: RunLogOptions = {}
): RunLog {
  const now = options.now ?? (() => performance.now());
  const motion = options.reducedMotion ? "reduced" : "full";
  let t0: number | null = null;
  let seq = 0;
  let closed = false;
  let open: { index: number; startedAt: number } | null = null;
  let hiddenAt: number | null = null;

  const stamp = (
    draft: MarkerDraft,
    atHostMs?: number,
    extraMeta: Record<string, unknown> = {}
  ): Marker => {
    const host = atHostMs ?? now();
    return {
      label: draft.label,
      kind: draft.kind,
      tMonotonicMs: host,
      tRunMs: host - (t0 ?? host),
      tSessionS: options.anchor?.toSessionS(host) ?? null,
      seq: seq++,
      meta: {
        protocol_id: plan.id,
        protocol_version: plan.version,
        motion_profile: motion,
        ...extraMeta,
        ...draft.meta,
      },
    };
  };
  const running = () => t0 !== null && !closed;
  const pushForStep = (index: number, draft: MarkerDraft, atHostMs?: number) =>
    sink.push(stamp(draft, atHostMs, protocolMeta(plan, plan.steps[index])));

  return {
    begin() {
      if (t0 !== null) return;
      t0 = now();
      if (plan.startMarker)
        sink.push(
          stamp(
            {
              label: plan.startMarker,
              kind: "system",
              meta: {
                wall_clock_iso: new Date().toISOString(),
                host_ms: t0,
                anchor_kind: options.anchor?.kind ?? "run",
              },
            },
            t0
          )
        );
    },
    startStep(index) {
      const step = plan.steps[index];
      if (!running() || !step || open) return;
      const at = now();
      open = { index, startedAt: at };
      if (step.block)
        pushForStep(index, { label: "block_start", kind: "stage" }, at);
      if (step.startMarker)
        pushForStep(index, { label: step.startMarker, kind: "stage" });
    },
    emit(index, draft, atHostMs) {
      if (!running() || open?.index !== index) return;
      // A stimulus that did not say how its onset was observed was a timer or a
      // handler (V3-0004): say so, rather than let it pass for frame-accurate.
      const timing =
        draft.kind === "stimulus" && draft.meta?.timing_source === undefined
          ? timingMeta("ui", UI_UNCERTAINTY_MS)
          : {};
      sink.push(
        stamp(draft, atHostMs, {
          ...protocolMeta(plan, plan.steps[index]),
          ...timing,
        })
      );
    },
    between(draft, atHostMs) {
      if (!running() || open) return;
      sink.push(stamp(draft, atHostMs));
    },
    endStep(index, endMeta = {}) {
      const step = plan.steps[index];
      if (!running() || !step || open?.index !== index) return;
      if (step.endMarker)
        pushForStep(index, { label: step.endMarker, kind: "stage" });
      if (step.block) {
        const at = now();
        pushForStep(
          index,
          {
            label: "block_end",
            kind: "stage",
            meta: {
              duration: Math.round(at - open.startedAt) / 1000,
              ...endMeta,
            },
          },
          at
        );
      }
      open = null;
    },
    visibility(hidden) {
      if (!running()) return;
      const at = now();
      if (hidden) {
        hiddenAt = at;
        sink.push(stamp({ label: "visibility_hidden", kind: "system" }, at));
        return;
      }
      const hiddenMs = hiddenAt === null ? null : at - hiddenAt;
      hiddenAt = null;
      sink.push(
        stamp(
          {
            label: "visibility_visible",
            kind: "system",
            meta: { hidden_ms: hiddenMs },
          },
          at
        )
      );
    },
    end() {
      if (!running()) return;
      if (plan.endMarker)
        sink.push(stamp({ label: plan.endMarker, kind: "system" }));
      closed = true;
    },
    abort({ stepIndex, between = false }) {
      if (!running()) return;
      const stepId = plan.steps[stepIndex]?.id;
      sink.push(
        stamp({
          label: "run_aborted",
          kind: "system",
          meta: {
            // between two steps none is on screen: the one that would have come is named
            ...(between ? { next_step_id: stepId } : { step_id: stepId }),
            step_index: stepIndex,
            reason: "user",
          },
        })
      );
      closed = true;
    },
    get closed() {
      return closed;
    },
  };
}
