/**
 * Neurofeedback toward places of the person's own landscape (backend V4-0010).
 *
 * The band engine (`engine.ts`) reads a rhythm from the raw EEG, ten times a second.
 * This one reads **where the person is on their brain landscape**: every window the
 * live service embeds with REVE and places on their map (`place` frames, one a second,
 * about a second late). The reward is the closeness to the nearest target point:
 *
 *   closeness = 2^-(d / radius)^2     (1 on the point, 1/2 at `radius`, ~0 far away)
 *
 * measured at the mean of the last `MAP_SMOOTH` windows, the dot the live views draw, so
 * what the person is rewarded for is what a carer sees.
 *
 * Or (`targets.reward`, Andrea's "plane equation") the direction they are heading in:
 *
 *   direction = (1 + cos(X' - X, K (a - X))) / 2
 *
 * with `X'` the averaged position now and `X` the one `DIRECTION_LAG` windows before it,
 * `a` the target nearest to `X`
 * and `K` a symmetric positive-definite spring (the identity unless the block sets one).
 * Far from every target, where the closeness is flat at zero, it still says "this way".
 * A step shorter than `STILL_SHARE` of the radius has no direction: the closeness stands
 * in for it; within `ON_TARGET_SHARE` of the radius the person is there: 1. `blend`
 * weighs the two by the closeness itself, `alpha = 1 - closeness`, so the direction
 * leads far away and the closeness near (`rewardAt`).
 *
 * Or (`navigation`, the default for new targets since 2026-12-12, and since 2026-12-22 the
 * only mode the page offers: "heading there, then being there") the direction down the
 * navigation potential, `cos(X' - X, -grad Phi(X))`, blended with the closeness as
 * `blend` does (`alpha = 1 - closeness`: the direction far away, the closeness inside
 * the radius, a still step inside the radius read as being there), with with `Phi` the cheapest way to the
 * targets on the person's map, where crossing a hole that is not the target's costs
 * `1 + lambda * depth` (`navigation.ts`). It is read as `direction` is (still steps, on
 * the target, the threshold's floor); `Phi` needs the map, which the block loads at its
 * start (`setNavigation`): until it has it, or off the map's grid, the step is read as
 * `direction` with the identity spring, which is `Phi` at `lambda = 0` - the same
 * reward without the detours.
 *
 * After that it is the band block again, whichever the reward: a baseline at the neutral level whose clean updates set the threshold (or a
 * fixed one), in target when the closeness is above it, the picture's level ramped and
 * its luminance rate-limited (`picture.ts`, H4). Under `direction` and `navigation` the baseline hears
 * only the windows whose direction was read (a still step far away scores the
 * closeness, about 0, and would drag the threshold down until moving away paid), and
 * its threshold is their mean (below).
 *
 * Under `direction` and `navigation` the picture integrates the reward (Andrea,
 * 2026-12-12): instead of the in/out ramp, each second moves the level by
 *
 *   gain * (cos - c0) - (level - 1/2) / LEAK_S
 *
 * with `c0` the mean cosine of the baseline (the threshold is `(1 + c0) / 2`) and `gain`
 * the block's `targets.gain`. A trajectory that heads to the target on average, however
 * noisy each second is, lifts the picture over the seconds; noise alone averages to
 * nothing because its own mean is what `c0` takes away (a noisy point tends to step
 * back toward the true path, which a raw cosine counts as heading somewhere). The leak
 * brings the level back to the middle, so the picture says what the last ~10 s did.
 * Why not a longer step: a step from the averaged position several windows back
 * discriminated about as well in a simulation, but lags; the direction stays the
 * second's own (`DIRECTION_LAG` = 1), the integration does the smoothing. A gated or
 * missing window between the two positions does not reset the step: a clean position
 * up to `DIRECTION_LAG + 2` windows back still starts it.
 *
 * The gate: a window during which the EEG went over the block's artefact limits is
 * held, as a gated band update is. The browser has the raw signal the window was made
 * of, so the band engine's own gate (`windowValue`) runs on it here, hop by hop on every
 * electrode, and a window is gated when most of the hops of the second it covers were.
 *
 * Targets are points of one drawing of the map (its `epoch`); a window on a map of the
 * session's own (no stored map) or on another drawing is held too (`no_map`).
 *
 * Pure and clocked by the window index (`i`, one window a second), so the same frames
 * give the same updates in a test as in a run.
 */

import {
  IDENTITY_SPRING,
  type NeurofeedbackConfig,
} from "@/lib/protocol/blocks";
import { NUDGE_MAX_STEPS } from "@/lib/protocol/commands";
import type { EegChannel } from "@/lib/muse/protocol";
import {
  BASELINE_MIN_CLEAN,
  BASELINE_MIN_UPDATES,
  carriedThreshold,
  type EegPacket,
  type GateReason,
  NUDGE_FACTOR,
  NeurofeedbackEngine,
  type NfOutput,
  type Phase,
  quantile,
} from "./engine";
import { Picture } from "./picture";
import {
  type NeuralHikeStart,
  NeuralHikeMeter,
  NEURAL_HIKE_START_WINDOWS,
} from "./neuralHike";
import {
  DEFAULT_LAMBDA,
  DEFAULT_TEMPERATURE,
  type Navigation,
  flowDistance,
  navigationCos,
} from "./navigation";

/** Seconds between two live windows (the live service's step). */
export const STEP_S = 1;

/** Windows averaged per position: the live dot's 4 s. */
export const MAP_SMOOTH = 4;

/**
 * Windows between the two averaged positions a direction is read from: the step is
 * `X(now) - X(now - DIRECTION_LAG)`.
 */
export const DIRECTION_LAG = 1;

/** The integrated picture's gain per second when the block sets none (`targets.gain`). */
export const DEFAULT_GAIN = 0.15;
/** Seconds for the integrated level to leak 1/e of the way back to 1/2. */
export const LEAK_S = 10;
/** How much older than `DIRECTION_LAG` the step's start may be, after gated windows. */
const DIRECTION_SLACK = 2;

/** A baseline-set threshold is never below this closeness: "anywhere" is no target. */
export const MIN_THRESHOLD = 0.05;
/** ...nor above this one: a target nobody can stay in teaches nothing. */
export const MAX_THRESHOLD = 0.9;

/**
 * A step between two averaged positions shorter than this share of the radius is
 * standing still: noise, not a direction (the 4-window moving average divides a
 * one-second step by four), so the closeness stands in for the direction.
 */
export const STILL_SHARE = 0.02;

/** Closer to a target than this share of the radius is being on it: direction 1. */
export const ON_TARGET_SHARE = 0.1;

/** Fallback end-to-end live placement lag (ms) when a frame carries `lagMs: null`. */
const DEFAULT_PLACE_LAG_MS = 500;

/** Bounds on a baseline-derived direction threshold (`(1 + c0) / 2`), so net baseline drift cannot poison training. */
export const MIN_DIRECTION_THRESHOLD = 0.35;
export const MAX_DIRECTION_THRESHOLD = 0.65;

/** Every electrode: a blink at the forehead moves the whole window's embedding. */
const GATE_CHANNELS: readonly EegChannel[] = ["TP9", "AF7", "AF8", "TP10"];

/** One window on the person's landscape, as the run page hears it. */
export interface LandscapePoint {
  /** The window's index in the session (one a second). */
  i: number;
  x: number;
  y: number;
  /**
   * When the window's second ended, on this page's clock (`performance.now()`): its
   * arrival, moved back a second for each newer window that came in the same burst.
   */
  hostMs: number;
  /** `performance.now()` when the frame arrived; a burst shares one. */
  arrivalMs?: number;
  /** The worker's lag for its newest window, when it said (`window` frames). */
  lagMs: number | null;
  /** Whether the map is the person's own; false on a map this session fitted alone. */
  ownMap: boolean;
  /** The map's epoch, when the live service has sent its own grown map; else null. */
  epoch: number | null;
}

export type LandscapeTargets = NonNullable<NeurofeedbackConfig["targets"]>;

/** The closeness to the nearest target: 1 on a point, 1/2 at `radius`. */
export function closeness(
  x: number,
  y: number,
  targets: Pick<LandscapeTargets, "points" | "radius">
): { closeness: number; distance: number } {
  let best = Infinity;
  for (const [px, py] of targets.points)
    best = Math.min(best, Math.hypot(x - px, y - py));
  const r = best / targets.radius;
  return { closeness: 2 ** -(r * r), distance: best };
}

export type Reward = LandscapeTargets["reward"];
type Point = { x: number; y: number };

/** One position's reward, and what it was made of. */
export interface RewardValue {
  /** What the threshold is compared with, in [0, 1]. */
  value: number;
  /** The closeness at the position, and its distance to the nearest target. */
  closeness: number;
  distance: number;
  /**
   * `cos(step, K (a - X))`, raw in [-1, 1]; null when there is no direction to read
   * (the closeness reward, no previous position, standing still, on the target).
   */
  cos: number | null;
  /**
   * Whether the direction was read: a step's cosine, or being on the target. False
   * when the closeness stood in (no previous position, standing still) and under the
   * closeness reward. Under `direction` and `navigation` only read values feed the baseline.
   */
  read: boolean;
}

/** The target nearest to `(x, y)`; undefined without targets. */
function nearest(
  x: number,
  y: number,
  points: readonly (readonly number[])[]
): readonly number[] | undefined {
  let best: readonly number[] | undefined = points[0];
  let bestD = Infinity;
  for (const p of points) {
    const d = Math.hypot(x - p[0], y - p[1]);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * The cosine between the step `from -> to` and the spring's pull at `from`,
 * `K (a - from)`, for the target `a` nearest to `from`; null when either vector is
 * zero, or there is no target.
 */
export function directionCos(
  from: Point,
  to: Point,
  targets: Pick<LandscapeTargets, "points" | "spring">
): number | null {
  const target = nearest(from.x, from.y, targets.points);
  if (!target) return null;
  const [ax, ay] = target;
  const [[k11, k12], [k21, k22]] = targets.spring ?? IDENTITY_SPRING;
  const ux = ax - from.x;
  const uy = ay - from.y;
  const px = k11 * ux + k12 * uy;
  const py = k21 * ux + k22 * uy;
  const sx = to.x - from.x;
  const sy = to.y - from.y;
  const norm = Math.hypot(px, py) * Math.hypot(sx, sy);
  if (!(norm > 0)) return null;
  return Math.max(-1, Math.min(1, (px * sx + py * sy) / norm));
}

/**
 * The reward at the averaged position `at`, given the one before it (`previous`, null
 * for the first): closeness, direction or blend, as the module's comment says. Pure.
 *
 * `navigation` is Andrea's "penalise near other attractors, reward easily in the open",
 * which this comment once left out of scope: the potential carries it (`navigation.ts`).
 */
export function rewardAt(
  reward: Reward,
  previous: Point | null,
  at: Point,
  targets: Pick<LandscapeTargets, "points" | "radius" | "spring">,
  navigation: Navigation | null = null
): RewardValue {
  const near = closeness(at.x, at.y, targets);
  const base = { closeness: near.closeness, distance: near.distance };
  if (reward === "closeness")
    return { ...base, value: near.closeness, cos: null, read: false };
  let direction = near.closeness;
  let cos: number | null = null;
  const onTarget = near.distance < ON_TARGET_SHARE * targets.radius;
  if (onTarget) direction = 1;
  else if (
    previous &&
    Math.hypot(at.x - previous.x, at.y - previous.y) >=
      STILL_SHARE * targets.radius
  ) {
    if (reward === "navigation") {
      cos = navigation ? navigationCos(navigation, previous, at) : null;
      // no map yet, or off its grid: Phi at lambda 0, the straight way
      cos ??= directionCos(previous, at, { points: targets.points });
    } else cos = directionCos(previous, at, targets);
    if (cos !== null) direction = (1 + cos) / 2;
  }
  if (reward === "direction") {
    const read = onTarget || cos !== null;
    return { ...base, value: direction, cos, read };
  }
  // navigation (Andrea, 2026-12-22): heading there, then being there - the closeness
  // takes over as it rises, so inside the radius standing still still pays
  const read =
    onTarget ||
    cos !== null ||
    (reward === "navigation" && near.closeness >= 0.5);
  const alpha = 1 - near.closeness;
  return {
    ...base,
    value: alpha * direction + (1 - alpha) * near.closeness,
    cos,
    read,
  };
}

/** What one landscape update says; every field goes on its `nf_update`. */
export interface LandscapeUpdate {
  phase: Phase;
  /** The window this update is the closeness of. */
  window: number;
  /** The window's own closeness; null when gated. */
  value: number | null;
  /**
   * The reward at the averaged position, which the threshold is compared with: its
   * closeness, its direction or the blend (`reward`).
   */
  smoothed: number | null;
  /** Which reward `smoothed` is. */
  reward: Reward;
  /** The closeness of the averaged position, whichever the reward. */
  closeness: number | null;
  /** The raw direction cosine, `rewardAt`'s; null when there was none to read. */
  cos: number | null;
  /**
   * Under `navigation`, whether the cosine was read on the potential (true) or, with no
   * map yet or off its grid, straight at the target (false); null otherwise.
   */
  onPotential: boolean | null;
  /** The averaged position, and its distance to the nearest target. */
  x: number | null;
  y: number | null;
  distance: number | null;
  /**
   * The travel time to the nearest target along the navigation field's flow line
   * (`flowDistance`), when the block has the map and the line reaches a target; null
   * otherwise.
   */
  flowDistance: number | null;
  /**
   * The share of the way from the run's start to the target, `1 - T(now) / T(start)`
   * along the flow (`neuralHike.ts`): 0 at the start, 1 on the target, negative further
   * away; null before the start is fixed, without the map, or where the line stalls.
   */
  neuralHikeProgress: number | null;
  threshold: number | null;
  inTarget: boolean | null;
  gated: GateReason | "no_map" | null;
  level: number;
  brightness: number;
  blurPx: number;
  /** The frame's arrival, and the worker's lag before it. */
  hostMs: number;
  lagMs: number | null;
}

export type LandscapeOutput =
  | { type: "update"; update: LandscapeUpdate }
  /** The run's start fixed and its travel time known (or why it has none). */
  | ({ type: "neural_hike_start" } & NeuralHikeStart)
  | Exclude<NfOutput, { type: "update" }>;

/**
 * The artefact gate over the raw EEG, as `[arrival, gated]` per hop.
 *
 * REVE embeds all four cleaned channels together, so a single slightly loud dry ear
 * electrode should not hold every window while the other three are clean. A hop is gated
 * when at least two electrodes fail `artefact`, any electrode drops packets (`gap`), or
 * any single electrode hits a severe spike (`1.8x` the ptp ceiling).
 */
class EegGate {
  private readonly channels: Map<EegChannel, NeurofeedbackEngine>;
  private readonly severe: NeurofeedbackEngine;
  private readonly pending = new Map<
    number,
    {
      hostMs: number;
      failed: number;
      gap: boolean;
      severe: boolean;
      seen: number;
    }
  >();
  readonly hops: [number, boolean][] = [];

  constructor(artefact: NeurofeedbackConfig["artefact"]) {
    const base = {
      signal: "alpha" as const,
      feedback: "video" as const,
      effect: "brightness" as const,
      duration_s: 3600,
      baseline_s: 0,
      threshold: { mode: "fixed" as const, value: 1 },
      window_s: 1 as const,
      smoothing_s: 1,
      ramp_s: 3,
      min_level: 0.4,
    };
    this.channels = new Map(
      GATE_CHANNELS.map((c) => [
        c,
        new NeurofeedbackEngine({ ...base, channels: [c], artefact }),
      ])
    );
    this.severe = new NeurofeedbackEngine({
      ...base,
      channels: [...GATE_CHANNELS],
      artefact: {
        max_ptp_uv: Math.min(1000, artefact.max_ptp_uv * 1.8),
        max_muscle: Math.min(0.9, artefact.max_muscle * 1.6),
      },
    });
  }

  push(packet: EegPacket): void {
    const chEngine = this.channels.get(packet.channel);
    if (chEngine) {
      for (const out of chEngine.push(packet)) {
        if (out.type !== "update") continue;
        const entry = this.pending.get(out.update.sampleEnd) ?? {
          hostMs: packet.hostMs,
          failed: 0,
          gap: false,
          severe: false,
          seen: 0,
        };
        entry.hostMs = Math.max(entry.hostMs, packet.hostMs);
        entry.seen += 1;
        if (out.update.gated !== null) entry.failed += 1;
        if (out.update.gated === "gap") entry.gap = true;
        this.pending.set(out.update.sampleEnd, entry);
      }
    }
    for (const out of this.severe.push(packet)) {
      if (out.type !== "update") continue;
      const entry = this.pending.get(out.update.sampleEnd);
      if (entry && out.update.gated !== null) entry.severe = true;
      if (entry && entry.seen >= GATE_CHANNELS.length) {
        this.pending.delete(out.update.sampleEnd);
        const isGated = entry.gap || entry.severe || entry.failed >= 2;
        this.hops.push([entry.hostMs, isGated]);
        if (this.hops.length > 400) this.hops.shift();
      }
    }
    // Bound pending map if one channel never delivered
    if (this.pending.size > 64) {
      const firstKey = this.pending.keys().next().value;
      if (firstKey !== undefined) this.pending.delete(firstKey);
    }
  }

  /** Whether most hops that arrived in `[from, to]` were gated; null with none there. */
  gatedBetween(from: number, to: number): boolean | null {
    let n = 0;
    let gated = 0;
    for (const [at, g] of this.hops)
      if (at >= from && at <= to) {
        n += 1;
        if (g) gated += 1;
      }
    return n === 0 ? null : gated * 2 > n;
  }
}

export class LandscapeEngine {
  readonly direction = "up" as const;
  private readonly targets: LandscapeTargets;
  private navigation: Navigation | null = null;
  private readonly picture: Picture;
  private readonly gate: EegGate;
  private readonly recent: { x: number; y: number }[] = [];
  /**
   * The averaged positions of the last clean windows, by window index: a step starts at
   * the one `DIRECTION_LAG` windows back (`stepFrom`).
   */
  private readonly history: { i: number; at: Point }[] = [];
  private threshold: number | null = null;
  private phase: Phase;
  private firstWindow: number | null = null;
  private lastWindow: number | null = null;
  private lastArrival: number | null = null;
  private baselineEnd: number;
  private baselineCount = 0;
  /** Baseline windows that were neither noisy nor off-map (`gated === null`). */
  private baselineUngated = 0;
  /** Baseline windows under `direction` whose direction could not be read. */
  private baselineUnread = 0;
  private baselineValues: number[] = [];
  private extended = false;
  private trainingStart: number | null = null;
  private trainingEnd: number | null = null;
  private knownMapEpoch: number | null = null;
  private finished = false;
  private announced = false;
  /** How far along the way to the target (`neuralHike.ts`); its start is the baseline's. */
  private readonly meter: NeuralHikeMeter;
  private startAnnounced = false;
  private startFromBaseline = false;

  /** A carried threshold (V4-0013): the block starts training at it, no baseline. */
  private readonly carried: number | null;

  /**
   * `carried` is the threshold the run's previous block on these targets ended on, for
   * a block whose threshold mode is `carry`; ignored otherwise.
   */
  constructor(
    private readonly config: NeurofeedbackConfig,
    carried?: number | null
  ) {
    if (!config.targets) throw new Error("a landscape block needs targets");
    // a config that skipped the schema (an old record, a hand-made test) has no
    // reward: the original one
    this.targets = {
      ...config.targets,
      reward: config.targets.reward ?? "closeness",
    };
    this.picture = new Picture(config.min_level, config.ramp_s, config.effect);
    this.gate = new EegGate(config.artefact);
    this.carried = carriedThreshold(config, carried);
    this.baselineEnd = this.carried === null ? config.baseline_s / STEP_S : 0;
    this.phase = this.baselineEnd > 0 ? "baseline" : "training";
    this.meter = new NeuralHikeMeter(this.targets.points, this.targets.radius);
  }

  /** Whether the block took its threshold from the run's previous block (V4-0013). */
  get isCarried(): boolean {
    return this.carried !== null;
  }

  get currentThreshold(): number | null {
    return this.threshold;
  }

  get done(): boolean {
    return this.finished;
  }

  get restingBrightness(): number {
    return this.picture.brightness;
  }

  /** The integrated picture's gain per second (`direction`, `navigation`). */
  get gain(): number {
    return this.targets.gain ?? DEFAULT_GAIN;
  }

  /** The lambda the navigation reward is computed with. */
  get lambda(): number {
    return this.targets.lambda ?? DEFAULT_LAMBDA;
  }

  /**
   * Windows (seconds) between the two averaged positions a step is read from
   * (`targets.lag`, Andrea 2026-12-22); `DIRECTION_LAG` when the block sets none.
   */
  get lag(): number {
    return this.targets.lag ?? DIRECTION_LAG;
  }

  /** The softening the navigation potential is computed with. */
  get temperature(): number {
    return this.targets.temperature ?? DEFAULT_TEMPERATURE;
  }

  /**
   * The navigation potential on the targets' map, once loaded; ignored when it was
   * computed for other targets' epoch (the caller checks) or the reward is another.
   */
  setNavigation(navigation: Navigation | null): void {
    this.navigation = navigation;
  }

  /** Record the stored map's current epoch (`GET /landscape`) so epoch mismatches are caught before a live redraw. */
  setMapEpoch(epoch: number): void {
    this.knownMapEpoch = epoch;
  }

  /** Progress `[0, 1]` through the active phase (`baseline` or `training`). */
  get phaseProgress(): number {
    if (this.finished) return 1;
    if (this.phase === "baseline") {
      if (
        this.baselineEnd <= 0 ||
        this.firstWindow === null ||
        this.lastWindow === null
      )
        return 0;
      const elapsed = (this.lastWindow - this.firstWindow + 1) * STEP_S;
      return Math.max(0, Math.min(1, elapsed / this.baselineEnd));
    }
    if (
      this.trainingStart === null ||
      this.trainingEnd === null ||
      this.lastWindow === null
    )
      return 0;
    const span = Math.max(1, this.trainingEnd - this.trainingStart);
    return Math.max(
      0,
      Math.min(1, (this.lastWindow + 1 - this.trainingStart) / span)
    );
  }

  /** Whether the baseline was extended once due to noisy initial windows. */
  get isBaselineExtended(): boolean {
    return this.extended;
  }

  /** The raw EEG, for the artefact gate only. */
  pushEeg(packet: EegPacket): void {
    this.gate.push(packet);
  }

  /** One window on the map; returns everything that became due, in order. */
  push(point: LandscapePoint): LandscapeOutput[] {
    if (this.finished) return [];
    if (this.lastWindow !== null && point.i <= this.lastWindow) return [];
    const out: LandscapeOutput[] = [];
    if (!this.announced) {
      this.announced = true;
      if (this.config.threshold.mode === "fixed") {
        this.threshold = this.config.threshold.value;
        out.push({
          type: "threshold",
          threshold: this.threshold,
          previous: null,
          cause: "fixed",
        });
      } else if (this.carried !== null) {
        this.threshold = this.carried;
        out.push({
          type: "threshold",
          threshold: this.threshold,
          previous: null,
          cause: "carried",
        });
      }
    }
    this.firstWindow ??= point.i;
    const windowsDt =
      this.lastWindow === null ? STEP_S : (point.i - this.lastWindow) * STEP_S;
    this.lastWindow = point.i;
    // the picture moves with the clock, not with the windows: a burst (a reconnect's
    // backlog) must not spend several seconds of the luminance limit at once (H4)
    const arrival = point.arrivalMs ?? point.hostMs;
    const dt =
      this.lastArrival === null
        ? windowsDt
        : Math.max(0, Math.min(windowsDt, (arrival - this.lastArrival) / 1000));
    this.lastArrival = arrival;

    // the second of EEG this window was made of, on this page's clock
    const effectiveLag =
      point.lagMs ?? (point.hostMs >= 1500 ? DEFAULT_PLACE_LAG_MS : 0);
    const end = point.hostMs - effectiveLag;
    const eegGated = this.gate.gatedBetween(end - 1000 * STEP_S, end);
    // targets chosen on another drawing of the map are somewhere else on this one
    const mapEpoch = point.epoch ?? this.knownMapEpoch;
    const otherMap = mapEpoch !== null && mapEpoch !== this.targets.epoch;
    const gated: LandscapeUpdate["gated"] =
      !point.ownMap || otherMap ? "no_map" : eegGated ? "amplitude" : null;

    let value: number | null = null;
    let smoothed: number | null = null;
    let near: number | null = null;
    let cos: number | null = null;
    let onPotential: boolean | null = null;
    let at: { x: number; y: number } | null = null;
    let distance: number | null = null;
    let flow: number | null = null;
    let neuralHikeProgress: number | null = null;
    let unread = false;
    if (gated === null) {
      value = closeness(point.x, point.y, this.targets).closeness;
      this.recent.push({ x: point.x, y: point.y });
      if (this.recent.length > MAP_SMOOTH) this.recent.shift();
      at = {
        x: this.recent.reduce((s, p) => s + p.x, 0) / this.recent.length,
        y: this.recent.reduce((s, p) => s + p.y, 0) / this.recent.length,
      };
      const from = this.stepFrom(point.i);
      const r = rewardAt(
        this.targets.reward,
        from,
        at,
        this.targets,
        this.navigation
      );
      if (this.targets.reward === "navigation" && r.cos !== null)
        onPotential =
          this.navigation !== null &&
          from !== null &&
          navigationCos(this.navigation, from, at) !== null;
      this.history.push({ i: point.i, at });
      if (this.history.length > this.lag + DIRECTION_SLACK + 1)
        this.history.shift();
      smoothed = r.value;
      near = r.closeness;
      cos = r.cos;
      distance = r.distance;
      // how far along the flow (Andrea, 2026-12-23), for any protocol that reads it
      if (this.navigation) {
        const f = flowDistance(this.navigation, at.x, at.y);
        if (f?.along) flow = f.distance;
      }
      // the start is where the block sat before training (its baseline, or its first
      // clean seconds without one); neural hike progress is read from training on
      if (this.phase === "baseline") {
        this.meter.add(at.x, at.y);
        this.startFromBaseline = true;
      } else {
        // the baseline's mean is the start; without a baseline, the first clean seconds
        if (!this.meter.fixed && this.startFromBaseline) this.meter.fix();
        if (!this.meter.fixed) {
          this.meter.add(at.x, at.y);
          if (this.meter.collected >= NEURAL_HIKE_START_WINDOWS)
            this.meter.fix();
        }
        neuralHikeProgress = this.meter.read(
          this.navigation,
          at.x,
          at.y
        ).progress;
      }
      // a still step far away scores the closeness (~0): it says nothing of where
      // the person heads, and would drag the direction's threshold down
      unread = this.headsSomewhere && !r.read;
    }

    const phase = this.phase;
    let inTarget: boolean | null = null;
    if (phase === "baseline") {
      this.baselineCount += 1;
      if (gated === null) this.baselineUngated += 1;
      if (unread) this.baselineUnread += 1;
      else if (smoothed !== null) this.baselineValues.push(smoothed);
      this.picture.step("neutral", dt);
    } else if (
      this.headsSomewhere &&
      smoothed !== null &&
      this.threshold !== null
    ) {
      // cos - c0 = 2 (value - threshold); once inside the target ring (near >= 0.5),
      // proximity sustains lift so settling into the target well keeps the picture up
      // rather than leaking back to 1/2 or dropping on small jitter around the minimum.
      const dirPush = unread ? 0 : 2 * this.gain * (smoothed - this.threshold);
      const inWell = near !== null && near >= 0.5;
      const wellPush =
        near !== null && near >= 0.5 ? this.gain * ((near - 0.5) / 0.5) : 0;
      const push = inWell ? Math.max(dirPush, wellPush) : dirPush;
      if (inWell) inTarget = push > 0;
      else if (!unread) inTarget = smoothed > this.threshold;
      this.picture.drive(push * dt, dt, LEAK_S);
    } else if (smoothed !== null && this.threshold !== null) {
      inTarget = smoothed > this.threshold;
      this.picture.step(inTarget ? 1 : 0, dt);
    } else {
      this.picture.step(null, dt);
    }
    out.push({
      type: "update",
      update: {
        phase,
        window: point.i,
        value,
        smoothed,
        reward: this.targets.reward,
        closeness: near,
        cos,
        onPotential,
        x: at?.x ?? null,
        y: at?.y ?? null,
        distance,
        flowDistance: flow,
        neuralHikeProgress,
        threshold: this.threshold,
        inTarget,
        gated,
        level: this.picture.level,
        brightness: this.picture.brightness,
        blurPx: this.picture.blurPx,
        hostMs: point.hostMs,
        lagMs: point.lagMs,
      },
    });

    const elapsed = (point.i - this.firstWindow + 1) * STEP_S;
    if (phase === "baseline" && elapsed >= this.baselineEnd)
      out.push(...this.closeBaseline(point.i));
    else if (phase === "training") {
      this.trainingStart ??= point.i;
      this.trainingEnd ??= point.i + this.config.duration_s / STEP_S;
      if (point.i + 1 >= this.trainingEnd) {
        this.finished = true;
        out.push({ type: "done", reason: "duration" });
      }
    }
    // the baseline over: its mean is the start
    if (
      this.phase === "training" &&
      this.startFromBaseline &&
      !this.meter.fixed
    )
      this.meter.fix();
    // the start fixed and the map in: say where it is, once
    if (!this.startAnnounced) {
      const start = this.meter.start(this.navigation);
      if (start) {
        this.startAnnounced = true;
        out.push({ type: "neural_hike_start", ...start });
      }
    }
    return out;
  }

  /** As the band engine's: 5% a step, at most five either way. */
  nudge(steps: number): { threshold: number; previous: number } | null {
    if (this.threshold === null || this.finished || steps === 0) return null;
    const clamped = Math.max(
      -NUDGE_MAX_STEPS,
      Math.min(NUDGE_MAX_STEPS, Math.trunc(steps))
    );
    const previous = this.threshold;
    this.threshold = Math.min(1, previous * NUDGE_FACTOR ** clamped);
    return { threshold: this.threshold, previous };
  }

  /**
   * Where a step to window `i` starts: the newest clean averaged position between
   * `DIRECTION_LAG + DIRECTION_SLACK` and `DIRECTION_LAG` windows back; null without one.
   */
  private stepFrom(i: number): Point | null {
    for (let k = this.history.length - 1; k >= 0; k -= 1) {
      const back = i - this.history[k].i;
      if (back < this.lag) continue;
      return back <= this.lag + DIRECTION_SLACK ? this.history[k].at : null;
    }
    return null;
  }

  /** Whether the reward is a direction alone (`direction`, `navigation`). */
  private get headsSomewhere(): boolean {
    return (
      this.targets.reward === "direction" ||
      this.targets.reward === "navigation"
    );
  }

  private closeBaseline(window: number): LandscapeOutput[] {
    const updates = this.baselineCount;
    const clean = this.baselineValues.length;
    // Under direction/navigation, sitting still in a resting basin yields unread steps
    // even when the EEG and map placement are completely clean (`baselineUngated`): that
    // calm baseline is valid (with neutral c0 ~ 0), never a reason to abort the block.
    const usable = this.headsSomewhere
      ? this.baselineUngated >= BASELINE_MIN_UPDATES &&
        this.baselineUngated >= BASELINE_MIN_CLEAN * updates
      : clean >= BASELINE_MIN_UPDATES &&
        clean >= BASELINE_MIN_CLEAN * (updates - this.baselineUnread);
    if (!usable && this.config.threshold.mode !== "fixed") {
      if (!this.extended) {
        this.extended = true;
        this.baselineEnd += this.config.baseline_s;
        return [{ type: "baseline_extended", updates, clean }];
      }
      this.finished = true;
      return [
        { type: "baseline_failed", updates, clean },
        { type: "done", reason: "baseline_failed" },
      ];
    }
    this.phase = "training";
    this.trainingStart = window + 1;
    this.trainingEnd = window + 1 + this.config.duration_s / STEP_S;
    const out: LandscapeOutput[] = [
      { type: "baseline_end", updates, clean, extended: this.extended },
    ];
    if (this.config.threshold.mode !== "fixed") {
      const previous = this.threshold;
      // a direction's threshold is the baseline's mean (c0), shrink-blended toward 0.5
      // when fewer than BASELINE_MIN_UPDATES steps moved and bounded to
      // [MIN_DIRECTION_THRESHOLD, MAX_DIRECTION_THRESHOLD] so a one-way drift during
      // baseline cannot make training impossible; closeness keeps its quantile and floor.
      let q: number;
      if (this.headsSomewhere) {
        const sum = this.baselineValues.reduce((a, v) => a + v, 0);
        const mean =
          clean >= BASELINE_MIN_UPDATES
            ? sum / clean
            : (sum + (BASELINE_MIN_UPDATES - clean) * 0.5) /
              BASELINE_MIN_UPDATES;
        q = Math.max(
          MIN_DIRECTION_THRESHOLD,
          Math.min(MAX_DIRECTION_THRESHOLD, mean)
        );
      } else {
        q = Math.max(
          MIN_THRESHOLD,
          quantile(
            this.baselineValues,
            1 - this.config.threshold.target_fraction
          )
        );
      }
      this.threshold = Math.min(MAX_THRESHOLD, q);
      out.push({
        type: "threshold",
        threshold: this.threshold,
        previous,
        cause: "baseline",
      });
    }
    return out;
  }
}

/**
 * Whether a protocol tree holds a block that trains on the landscape: its run must be
 * published to the live service and observed, or the block hears nothing.
 */
export function hasLandscapeBlock(tree: unknown): boolean {
  if (Array.isArray(tree)) return tree.some(hasLandscapeBlock);
  if (!tree || typeof tree !== "object") return false;
  const node = tree as Record<string, unknown>;
  const config = node.config as Record<string, unknown> | undefined;
  if (node.kind === "neurofeedback" && config?.signal === "landscape_region")
    return true;
  return Object.values(node).some(
    (v) => typeof v === "object" && v !== null && hasLandscapeBlock(v)
  );
}

/**
 * The targets of a protocol tree's first block that trains on the landscape - points,
 * radius and the map's epoch - for the views that draw them on the map; null without
 * such a block, or with targets that do not read as points and a radius.
 */
export function landscapeTargets(
  tree: unknown
): { points: number[][]; radius: number; epoch: number } | null {
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const found = landscapeTargets(child);
      if (found) return found;
    }
    return null;
  }
  if (!tree || typeof tree !== "object") return null;
  const node = tree as Record<string, unknown>;
  const config = node.config as Record<string, unknown> | undefined;
  if (node.kind === "neurofeedback" && config?.signal === "landscape_region") {
    const t = config.targets as Record<string, unknown> | undefined;
    const points = t?.points;
    if (
      Array.isArray(points) &&
      points.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((v) => typeof v === "number")
      ) &&
      typeof t?.radius === "number" &&
      typeof t?.epoch === "number"
    )
      return {
        points: points as number[][],
        radius: t.radius,
        epoch: t.epoch,
      };
    return null;
  }
  for (const value of Object.values(node))
    if (typeof value === "object" && value !== null) {
      const found = landscapeTargets(value);
      if (found) return found;
    }
  return null;
}
