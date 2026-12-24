/**
 * The Task and Protocol contract.
 *
 * A **task** is one self-contained thing that runs for a while and emits a stream of
 * markers. A **protocol** is an ordered juxtaposition of tasks and prompts. Task *kinds*
 * are code - a renderer plus a config schema, registered by name. Protocols are data, so
 * a new protocol is a new object and not a new component.
 *
 * This mirrors decision V2-0002's stimulus contract (manifest, lifecycle, event stream,
 * deterministic seed) at the granularity of a single protocol step.
 */

import type { ComponentType } from "react";
import type { ZodType } from "zod";
import type { EegPacket } from "@/lib/neurofeedback/engine";
import type { LandscapePoint } from "@/lib/neurofeedback/landscape";
import type { RunCarry } from "@/lib/neurofeedback/rounds";
import type { MotionSample } from "@/lib/neurofeedback/stillness";
import type { Marker, MarkerDraft, MarkerMeta } from "./marker";
import type { TrialRecord } from "./metrics";

/**
 * The live EEG, packet by packet, for the one kind allowed to read it during a run
 * (`neurofeedback`, backend V4-0009). Play hands the runner `useMuse`'s packets; the
 * participant's window, the packets the console forwards over the channel.
 */
export interface EegFeed {
  /** Call `listener` with every packet from now on; returns the unsubscribe. */
  subscribe(listener: (packet: EegPacket) => void): () => void;
}

/**
 * Where the person is on their own landscape, window by window, from the live service
 * (V4-0010): what a `landscape_region` neurofeedback block trains on.
 */
export interface PositionFeed {
  /** Call `listener` with every window placed from now on; returns the unsubscribe. */
  subscribe(listener: (point: LandscapePoint) => void): () => void;
}

/**
 * The headband's gyroscope, reading by reading, for the neurofeedback games' stillness
 * (V4-0013). Handed to `neurofeedback` only, as `signal` is.
 */
export interface MotionFeed {
  /** Call `listener` with every reading from now on; returns the unsubscribe. */
  subscribe(listener: (sample: MotionSample) => void): () => void;
}

/** An operator's adjustment of the kind on screen: `nudge_threshold` (V4-0009). */
export interface Adjustment {
  steps: number;
  commandId: string;
}

/**
 * Where a kind hears the operator's adjustments. A listener returns whether it applied
 * the adjustment, which is what the runner logs as the command's effect.
 */
export interface AdjustmentPort {
  subscribe(listener: (adjustment: Adjustment) => boolean): () => void;
}

/**
 * Report that something happened.
 *
 * `atHostMs` lets a task offer the timestamp it actually observed - a rAF frame time or
 * an input event's `timeStamp` - rather than the moment the handler happened to run. The
 * runner converts it and returns the stamped `Marker` (unit tests may pass a mock that
 * returns void); a task never reads a clock itself (decision V2-0002).
 */
export type Emit = (draft: MarkerDraft, atHostMs?: number) => Marker | void;

export interface TaskResult {
  stepId: string;
  taskKind: string;
  /** Merged into the session summary at finish. */
  summary: Record<string, unknown>;
  /** Trial-level rows for the game kinds; absent for prompts and video. */
  trials?: TrialRecord[];
}

export interface TaskContext<C = unknown> {
  config: C;
  stepId: string;
  phase: string;
  /** Derived per step, so reordering steps cannot change a block's sequence. */
  seed: number;
  emit: Emit;
  onComplete: (result: TaskResult) => void;
  /** True when the participant asked for less motion, or the OS did. */
  reducedMotion: boolean;
  /**
   * The ground a drawn task uses. Absent in a protocol run: the black stage, as every
   * EEG task. The training app passes the person's own appearance (V5 ux.md, UQ2).
   */
  appearance?: "light" | "dark";
  /**
   * True where the person plays on their own and may pause the task and leave it (the
   * training app). Absent in a protocol run, which the runner or an operator holds. Only
   * `exercise` reads it: it shows a pause control and pauses when the page is hidden.
   */
  pausable?: boolean;
  /**
   * What the pause's way out is called, when leaving the task ends more than the task
   * (a session of several exercises: "Stop for today"). The exercise's own words
   * ("Leave the game") when absent.
   */
  leaveLabel?: string;
  /**
   * What an exercise's button after a round says when the host opens something next
   * (today's next game on the trail: "Avanti: Il pranzo per dodici"). Only `exercise`
   * reads it; the exercise's own way back when absent.
   */
  nextLabel?: string;
  /**
   * A measurement round (backend L6): the step ends with its first finished round, so
   * the exercise's own "another round" is never reached. Only `exercise` reads it.
   */
  singleRound?: boolean;
  /**
   * A program's training game: though the server set its level, it is handed the
   * person's rounds, so that it starts near where they last got to and not from the
   * easiest value, and its rounds are kept for the next time. Not set for a
   * measurement round (it starts from scratch, to compare with itself over time) nor
   * for a carer's own protocol (V5-0003). Only `exercise` reads it.
   */
  warm?: boolean;
  /**
   * The live EEG; absent when no headband streams. Only `neurofeedback` reads it: no
   * other kind may show anything derived from the signal during a run (V3-0007), save
   * `artefact-check`, the calibration block that draws the raw traces for the operator.
   */
  signal?: EegFeed;
  /**
   * Where the person is on their landscape (V4-0010); absent when the run is not
   * published to the live service. Only `neurofeedback` reads it, as `signal`.
   */
  position?: PositionFeed;
  /** The operator's adjustments of this step; absent without a console. */
  adjustments?: AdjustmentPort;
  /** The head's movement (V4-0013); absent without motion packets (`neurofeedback`, `artefact-check`). */
  motion?: MotionFeed;
  /**
   * What the run's earlier neurofeedback blocks leave the next one: a carried threshold,
   * the stillness limit, a game's level (V4-0013). `neurofeedback` only.
   */
  carry?: RunCarry;
}

export interface TaskKind<C = unknown> {
  name: string;
  configSchema: ZodType<C>;
  Renderer: ComponentType<TaskContext<C>>;
  /** Shows the motion notice before this step runs. */
  motionSensitive?: boolean;
  /**
   * Flashing, high-contrast or moving stimuli (hazard H4): a protocol with such a step
   * opens on the photosensitivity warning. Exported in `blocks.schema.json`
   * (`photosensitive`), so the backend reads the same list.
   */
  photosensitive?: boolean;
}

export interface ProtocolStep {
  /** Stable id; appears in every marker this step produces. */
  id: string;
  /** Registry key of the task kind. */
  kind: string;
  /** User-facing stage label. */
  label: string;
  /** The spec's `phase` field; defaults to `id`. */
  phase?: string;
  /** Emitted on entry, e.g. "challenge_a_start". */
  startMarker?: string;
  /** Emitted on completion, e.g. "challenge_a_end". */
  endMarker?: string;
  config: unknown;
  /**
   * Where this step came from in the protocol tree, set by `resolvePlan` on the step a
   * block produced (not on the fixation or rest it inserts around it). The runner
   * brackets such a step with `block_start`/`block_end` and stamps these fields onto
   * every marker of the step, which is what per-block analysis and BIDS read.
   */
  block?: StepBlock;
}

/** Provenance of a resolved step (backend decision V3-0004, "Events"). */
export interface StepBlock {
  /** The block node's id in the tree; shared by every loop copy. */
  block_id: string;
  /** Slash-joined node ids (or child indices) from the root to the block. */
  node_path: string;
  /** Position in the innermost enclosing loop's presentation order; null outside loops. */
  iteration: number | null;
  /** The block's condition after `$var` substitution; BIDS `trial_type`. */
  condition?: string;
  /** Present (true) only on a block marked as a main segment in the builder. */
  main?: true;
}

/**
 * A soundtrack cue as the runner needs it: anchors resolved to step indices (V3-0014).
 *
 * `startStep` null is the start of the protocol. A stop at a step fires as that step
 * completes; `protocol_end` fires when the run ends; `clip_end` leaves it to the file.
 * `src` is set by `bindMedia`, exactly as a block's is.
 */
export interface PlannedCue {
  id: string;
  label?: string;
  media_id: string;
  src?: string;
  startStep: number | null;
  offsetS: number;
  stop:
    | { kind: "clip_end" }
    | { kind: "protocol_end" }
    | { kind: "step"; step: number };
  loop: boolean;
  volume: number;
  fadeS: number;
}

export interface ProtocolDefinition {
  id: string;
  version: number;
  title: string;
  /** Sounds that play over the steps rather than taking a turn; absent for most plans. */
  soundtrack?: PlannedCue[];
  /** Honoured by the host as a notice before the run (decision V2-0002). */
  contentWarning?: string;
  startMarker?: string;
  endMarker?: string;
  steps: ProtocolStep[];
}

/**
 * Provenance stamped onto every marker of a step: the protocol and step, plus, for a
 * step resolved from a tree block, the block fields analysis groups by (V3-0004).
 */
export function protocolMeta(
  protocol: ProtocolDefinition,
  step: ProtocolStep
): MarkerMeta {
  return {
    protocol_id: protocol.id,
    protocol_version: protocol.version,
    step_id: step.id,
    task_kind: step.kind,
    phase: step.phase ?? step.id,
    ...(step.block
      ? {
          block_id: step.block.block_id,
          node_path: step.block.node_path,
          iteration: step.block.iteration,
          ...(step.block.condition !== undefined
            ? { condition: step.block.condition }
            : {}),
        }
      : {}),
  };
}
