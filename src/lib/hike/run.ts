// Copied from brain-trails-app/src/lib/hike/run.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * One walk of the trail to the flag, from the moment its stage shows to its end,
 * without React: the field, the live room, the engine, the walker, and what is
 * written on the session's timeline.
 *
 * The chain, in the order things happen:
 *
 * 1. `start()` opens the block on the timeline (`block_start`). Nobody planned this
 *    block, so it names itself there, as the webapp's moment with Frank does: `kind:
 *    "moment"` is the one kind the backend believes from an app, and it is what keeps
 *    these minutes out of "where the person goes by themselves" (the presets are made
 *    from windows outside neurofeedback).
 * 2. The navigation field is built, once, before anything is listened to: a phone may
 *    take seconds over it and does nothing else meanwhile, so it happens while the
 *    stage already shows the person's island and asks them to sit still, and never
 *    while windows arrive. How long it took is written in `nf_start` (`field_ms`).
 * 3. The phone joins its own session's live room twice: as the producer, sending the
 *    headband's signal (`LiveProducer`), and as an observer, hearing where the service
 *    places each window on the person's map (`PositionRoom`). The raw signal also
 *    feeds the engine's artefact gate.
 * 4. `LandscapeEngine` (the webapp's, reward `navigation`) runs its minute of baseline
 *    and then the walk. When the baseline ends its mean position is the run's start:
 *    the trail is traced from it (`trailOf`) and stays as it is. A start already at the
 *    flag, or one no line leaves, has no trail: the block ends there, kindly.
 * 5. Each update's neural hike progress is the walker's place (`Walk`); every update
 *    is an `nf_update` on the timeline, as the webapp writes it.
 *
 * Every time here is on the app's host clock (`hostNow`), the clock of the headband's
 * packets and of the session's markers.
 */
import type { BrainLandscape } from "@/lib/brainLandscape";
import { PositionRoom } from "@/lib/live/position";
import { LiveProducer } from "@/lib/live/producer";
import { liveSocket } from "@/lib/live/wire";
import type { BandPacket } from "@/lib/muse/band";
import {
  LandscapeEngine,
  type LandscapeOutput,
  type LandscapePoint,
  type LandscapeUpdate,
  MAP_SMOOTH,
  STEP_S,
} from "@/lib/neurofeedback/landscape";
import { type Navigation, navigationField } from "@/lib/neurofeedback/navigation";
import { IDENTITY_SPRING, type NeurofeedbackConfig } from "@/lib/protocol/blocks";
import { hostNow } from "@/lib/protocol/hostClock";
import { type MarkerDraft, UI_UNCERTAINTY_MS, timingMeta } from "@/lib/protocol/marker";

import { type HikeTarget, hikeConfig } from "./block";
import type { GroundKind } from "./ground";
import { type Trail, trailOf } from "./trail";
import { Walk } from "./walk";

/** The block as the timeline names it. */
export const HIKE_BLOCK = {
  block_id: "trail-1",
  kind: "moment",
  condition: "trail",
} as const;

/** The stage is drawn before the field is built: the phone stands still meanwhile. */
const FIELD_YIELD_MS = 120;
/** No window in this long after joining: nobody analyses the room. The webapp's. */
export const FIRST_POSITION_MS = 25_000;
/** No window for this long: the live service is gone, the record says so. */
const POSITION_LOST_MS = 10_000;
/** A block that never hears enough still ends: its plan plus this much. */
const GRACE_S = 60;
/** How often the walker's place is moved on: each move is drawn over this long. */
export const WALK_TICK_MS = 250;

/** How a walk ended. */
export type HikeEnd =
  /** It ran its length. */
  | "duration"
  /** The person said it was enough. */
  | "stopped"
  /** The start is already at the flag: no way to go (`start_on_target`). */
  | "on_flag"
  /** No line leaves the start (`start_stalls`): no trail to draw. */
  | "no_line"
  /** The minute before the walk was not heard well enough, twice. */
  | "baseline_failed"
  /** The live service never placed a window, or the map gave no field. */
  | "unavailable"
  | "timeout"
  | "headband_lost";

/** Why a window was held: the engine's gate, or a map drawn again meanwhile. */
export type Held = NonNullable<LandscapeUpdate["gated"]>;

/** What the stage shows; a new object each time something changed. */
export interface HikeView {
  /** `ready`: the minute before the walk; `walk`: the trail is drawn and walked. */
  stage: "ready" | "walk" | "over";
  /** No window was heard yet. */
  waiting: boolean;
  /** The share of the stage's time gone by, 0 to 1. */
  progress: number;
  /** The minute before the walk is being done once more. */
  extended: boolean;
  /** The trail, from the moment the start is fixed. */
  trail: Trail | null;
  held: Held | null;
  /** The engine's own reward is above its threshold, and the window was read. */
  onCourse: boolean;
  paused: boolean;
  end: HikeEnd | null;
}

export interface HikeRunOptions {
  sessionId: string;
  /** `GET /config`'s `live_url`. */
  baseUrl: string;
  /** The person's map, as `GET /landscape` gave it. */
  map: BrainLandscape;
  target: HikeTarget;
  /** The headband's raw signal (`Band.onEeg`). */
  signal: (listener: (packet: BandPacket) => void) => () => void;
  /** Writes on the session's timeline, between its steps (`RunLog.between`). */
  emit: (draft: MarkerDraft, atHostMs?: number) => void;
  now?: () => number;
}

const sig = (value: number | null): number | null =>
  value === null ? null : Number(value.toPrecision(6));

/** Milliseconds for timing a piece of work; the host clock where there is no finer one. */
function stopwatch(): number {
  const fine = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof fine?.now === "function" ? fine.now() : Date.now();
}

export class HikeRun {
  readonly config: NeurofeedbackConfig;
  private readonly engine: LandscapeEngine;
  private readonly walk = new Walk();
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  private readonly placeListeners = new Set<() => void>();
  private current: HikeView = {
    stage: "ready",
    waiting: true,
    progress: 0,
    extended: false,
    trail: null,
    held: null,
    onCourse: false,
    paused: false,
    end: null,
  };
  private nav: Navigation | null = null;
  /** Which picture of the island the stage showed: on the record with `nf_start`. */
  private ground: GroundKind = "flat";
  private producer: LiveProducer | null = null;
  private room: PositionRoom | null = null;
  private offs: (() => void)[] = [];
  private timers: ReturnType<typeof setTimeout>[] = [];
  private ticker: ReturnType<typeof setInterval> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private startedAt: number | null = null;
  private lastHeard = 0;
  private lastTick = 0;
  private heard = false;
  private lost = false;
  private pausedAt: number | null = null;
  /** Seconds of the block gone by while it was not paused. */
  private activeS = 0;
  /** Windows the live service placed while the walk was paused: left out. */
  private skipped = 0;
  private lastLive: number | null = null;
  private resumed = false;
  private courseLast = false;
  private courseRun = 0;
  /** Milliseconds this phone spent in the artefact gate, over the whole block. */
  private gateMs = 0;
  private tally = {
    updates: 0,
    inTarget: 0,
    gated: 0,
    thresholdStart: null as number | null,
  };

  constructor(private readonly options: HikeRunOptions) {
    this.now = options.now ?? hostNow;
    this.config = hikeConfig(options.target);
    this.engine = new LandscapeEngine(this.config);
  }

  // ---- what the stage reads ------------------------------------------------------

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get view(): HikeView {
    return this.current;
  }

  /** Told each time the walker's place moved on (`WALK_TICK_MS`). */
  subscribePlace = (listener: () => void): (() => void) => {
    this.placeListeners.add(listener);
    return () => this.placeListeners.delete(listener);
  };

  /** Where the walker is drawn on the trail, 0 its start and 1 the flag. */
  get place(): number {
    return this.walk.place;
  }

  private set(change: Partial<HikeView>): void {
    this.current = { ...this.current, ...change };
    for (const listener of [...this.listeners]) listener();
  }

  private say(draft: MarkerDraft, atHostMs?: number): void {
    this.options.emit(
      { ...draft, meta: { block_id: HIKE_BLOCK.block_id, ...draft.meta } },
      atHostMs
    );
  }

  // ---- the block -----------------------------------------------------------------

  /**
   * The stage shows: the block is open, and the field is built once it is drawn.
   * `ground` is the picture the island is shown as, known only now (a model's picture
   * that did not come is the flat island instead).
   */
  start(ground: GroundKind = "flat"): void {
    if (this.startedAt !== null) return;
    this.ground = ground;
    this.startedAt = this.now();
    this.options.emit(
      { label: "block_start", kind: "stage", meta: { ...HIKE_BLOCK } },
      this.startedAt
    );
    this.timers.push(setTimeout(() => this.prepare(), FIELD_YIELD_MS));
  }

  /** The navigation field, once, then the room. */
  private prepare(): void {
    if (this.current.end) return;
    const { map, target } = this.options;
    const { engine, config } = this;
    const before = stopwatch();
    this.nav = navigationField(map, target.points, engine.lambda, engine.temperature);
    const fieldMs = Math.round(stopwatch() - before);
    engine.setMapEpoch(map.epoch);
    engine.setNavigation(this.nav);
    this.say({
      label: "nf_start",
      kind: "stage",
      meta: {
        signal: config.signal,
        // the walker on the person's own island; the schema's word for it is `map`
        feedback: "trail",
        // the island as the picture of its 3D model, or drawn flat
        ground: this.ground,
        direction: engine.direction,
        channels: [],
        targets: target.points,
        radius: target.radius,
        epoch: target.epoch,
        preset: target.preset,
        reward: "navigation",
        spring: IDENTITY_SPRING,
        lambda: engine.lambda,
        temperature: engine.temperature,
        lag: engine.lag,
        gain: engine.gain,
        step_s: STEP_S,
        smooth_windows: MAP_SMOOTH,
        threshold_mode: config.threshold.mode,
        threshold_carried: false,
        baseline_s: config.baseline_s,
        duration_s: config.duration_s,
        live_signal: true,
        eeg_gate: true,
        // how long this phone took over the field, on a grid this size
        field_ms: fieldMs,
        field_grid: [map.grid.nx, map.grid.ny],
      },
    });
    this.say({
      label: "nf_navigation",
      kind: "stage",
      meta: {
        loaded: this.nav !== null,
        map_epoch: map.epoch,
        epoch: target.epoch,
        lambda: engine.lambda,
        temperature: engine.temperature,
        basins: this.nav
          ? new Set(this.nav.basin).size - (this.nav.basin.includes(-1) ? 1 : 0)
          : null,
      },
    });
    // without a field there is no way to measure and no trail to draw
    if (!this.nav) return this.finish("unavailable");
    this.say({ label: "nf_baseline_start", kind: "stage" });
    // the phone took its breath: now the room is joined, and the minute begins
    this.timers.push(setTimeout(() => this.join(), 0));
  }

  private join(): void {
    if (this.current.end) return;
    const { sessionId, baseUrl, signal } = this.options;
    const producer = new LiveProducer({
      sessionId,
      baseUrl,
      WebSocketImpl: liveSocket(),
    });
    const room = new PositionRoom({ sessionId, baseUrl, now: this.now });
    this.producer = producer;
    this.room = room;
    this.offs.push(
      signal((packet) => {
        producer.pushEeg(packet.channel, packet.sampleIndex, packet.samples);
        // the gate is three transforms a window, on every electrode, ten times a
        // second: what it costs a phone is measured, and told at the block's end
        const before = stopwatch();
        this.engine.pushEeg(packet);
        this.gateMs += stopwatch() - before;
      }),
      room.subscribe((point) => this.hear(point))
    );
    producer.start();
    room.start();
    this.lastHeard = this.now();
    this.lastTick = this.now();
    this.timers.push(
      setTimeout(() => {
        if (this.heard || this.current.end) return;
        this.say({ label: "nf_no_position", kind: "system" });
        this.finish("unavailable");
      }, FIRST_POSITION_MS)
    );
    this.watchdog = setInterval(() => this.watch(), 1000);
    this.ticker = setInterval(() => this.tick(), WALK_TICK_MS);
  }

  /** Once a second: a room gone quiet is said, and a block that never ends is ended. */
  private watch(): void {
    if (this.current.end || this.pausedAt !== null) return;
    this.activeS += 1;
    const planned =
      this.config.baseline_s * 2 +
      this.config.duration_s +
      GRACE_S +
      FIRST_POSITION_MS / 1000;
    if (this.activeS > planned) return this.finish("timeout");
    if (this.lost || !this.heard || this.now() - this.lastHeard < POSITION_LOST_MS)
      return;
    this.lost = true;
    this.say({ label: "nf_signal_lost", kind: "system" });
  }

  /** The walker moves on, a little at a time, under its limit. */
  private tick(): void {
    const now = this.now();
    const dt = Math.min(1, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (this.current.end || this.pausedAt !== null || this.current.stage !== "walk")
      return;
    const before = this.walk.place;
    if (this.walk.step(dt) !== before)
      for (const listener of [...this.placeListeners]) listener();
  }

  /** One window on the person's map. */
  private hear(point: LandscapePoint): void {
    if (this.current.end) return;
    if (this.pausedAt !== null) return; // the walk waits: this window is left out
    this.heard = true;
    this.lastHeard = this.now();
    if (this.lost) {
      this.lost = false;
      this.say({ label: "nf_signal_back", kind: "system" });
    }
    // the windows of a pause are not walked: the engine counts on from where it was
    if (this.resumed && this.lastLive !== null)
      this.skipped += Math.max(0, point.i - this.lastLive - 1);
    this.resumed = false;
    this.lastLive = point.i;
    for (const output of this.engine.push({ ...point, i: point.i - this.skipped })) {
      this.handle(output);
      if (this.current.end) return;
    }
  }

  /**
   * Whether the stage says the person is on their way: the plane's "on course", the
   * engine's own reward above its threshold on a window that was read. It is said
   * after two such windows in a row and unsaid after two that are not, so that a
   * sentence does not come and go with every second.
   */
  private onCourse(u: LandscapeUpdate): boolean {
    const now = u.phase === "training" && u.inTarget === true && u.gated === null;
    this.courseRun = now === this.courseLast ? this.courseRun + 1 : 1;
    this.courseLast = now;
    return this.courseRun >= 2 ? now : this.current.onCourse;
  }

  private handle(output: LandscapeOutput): void {
    switch (output.type) {
      case "update": {
        const u = output.update;
        this.tally.updates += 1;
        if (u.inTarget) this.tally.inTarget += 1;
        if (u.gated) this.tally.gated += 1;
        // the reading is the walker's place; none holds it where it is
        if (u.phase === "training") this.walk.read(u.neuralHikeProgress);
        this.set({
          waiting: false,
          progress: this.engine.phaseProgress,
          extended: this.engine.isBaselineExtended,
          held: u.gated,
          onCourse: this.onCourse(u),
        });
        const at = this.now();
        this.say(
          {
            label: "nf_update",
            kind: "stimulus",
            meta: {
              nf_phase: u.phase,
              // the live service's own index, whatever a pause left out
              window: u.window + this.skipped,
              value: sig(u.value),
              smoothed: sig(u.smoothed),
              reward: u.reward,
              closeness: sig(u.closeness),
              cos: sig(u.cos),
              ...(u.onPotential === null ? {} : { on_potential: u.onPotential }),
              x: sig(u.x),
              y: sig(u.y),
              distance: sig(u.distance),
              ...(u.flowDistance === null ? {} : { flow_distance: sig(u.flowDistance) }),
              ...(u.neuralHikeProgress === null
                ? {}
                : { neural_hike_progress: sig(u.neuralHikeProgress) }),
              threshold: sig(u.threshold),
              in_target: u.inTarget,
              gated: u.gated,
              // where the walker was drawn when this window was read
              walker: Math.round(this.walk.place * 10_000) / 10_000,
              age_ms: Math.round(at - u.hostMs + (u.lagMs ?? 0)),
              ...timingMeta("ui", UI_UNCERTAINTY_MS),
            },
          },
          at
        );
        return;
      }
      case "threshold":
        this.tally.thresholdStart ??= output.threshold;
        this.say({
          label: "nf_threshold",
          kind: "stage",
          meta: {
            threshold: output.threshold,
            previous: output.previous,
            cause: output.cause,
          },
        });
        return;
      case "neural_hike_start": {
        this.say({
          label: "nf_neural_hike_start",
          kind: "stage",
          meta: {
            x: sig(output.x),
            y: sig(output.y),
            time: sig(output.time),
            missing: output.missing,
          },
        });
        const trail = this.nav ? trailOf(this.nav, output) : null;
        this.say({
          label: "nf_trail",
          kind: "stage",
          meta: trail
            ? {
                drawn: true,
                flag: [sig(trail.flag.x), sig(trail.flag.y)],
                points: trail.points.length,
                time: sig(trail.time),
              }
            : { drawn: false, why: output.missing ?? "start_stalls" },
        });
        if (!trail)
          return this.finish(
            output.missing === "start_on_target" ? "on_flag" : "no_line"
          );
        this.set({ stage: "walk", trail, progress: 0 });
        return;
      }
      case "baseline_end":
        this.say({
          label: "nf_baseline_end",
          kind: "stage",
          meta: {
            updates: output.updates,
            clean: output.clean,
            extended: output.extended,
          },
        });
        return;
      case "baseline_extended":
        this.say({
          label: "nf_baseline_extended",
          kind: "system",
          meta: { updates: output.updates, clean: output.clean },
        });
        this.set({ extended: true, progress: this.engine.phaseProgress });
        return;
      case "baseline_failed":
        this.say({
          label: "nf_baseline_failed",
          kind: "system",
          meta: {
            updates: output.updates,
            clean: output.clean,
            clean_share: output.updates ? output.clean / output.updates : 0,
          },
        });
        return;
      case "done":
        this.finish(output.reason === "baseline_failed" ? "baseline_failed" : "duration");
    }
  }

  // ---- what the person and the headband do ---------------------------------------

  /** The walk waits: nothing is read, nothing moves, and its time does not run. */
  pause(): void {
    if (this.current.end || this.pausedAt !== null) return;
    this.pausedAt = this.now();
    this.say({ label: "nf_paused", kind: "system" }, this.pausedAt);
    this.set({ paused: true });
  }

  resume(): void {
    if (this.current.end || this.pausedAt === null) return;
    const at = this.now();
    this.say(
      { label: "nf_resumed", kind: "system", meta: { paused_ms: at - this.pausedAt } },
      at
    );
    this.pausedAt = null;
    this.resumed = true;
    this.lastHeard = at;
    this.lastTick = at;
    this.set({ paused: false });
  }

  /** The person said it is enough: what was walked is kept. */
  stop(): void {
    this.finish("stopped");
  }

  /** The headband came off: the walk ends there, and what was walked is kept. */
  bandLost(): void {
    this.finish("headband_lost");
  }

  /** The screen is going, whatever was happening: the block is closed once. */
  dispose(): void {
    this.finish("stopped");
    this.listeners.clear();
    this.placeListeners.clear();
  }

  private finish(how: HikeEnd): void {
    if (this.current.end) return;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
    if (this.ticker) clearInterval(this.ticker);
    if (this.watchdog) clearInterval(this.watchdog);
    this.ticker = null;
    this.watchdog = null;
    for (const off of this.offs) off();
    this.offs = [];
    // the room is told the run is over, then let go
    this.producer?.end();
    this.room?.close();
    this.producer = null;
    this.room = null;
    const at = this.now();
    if (this.startedAt !== null)
      this.options.emit(
        {
          label: "block_end",
          kind: "stage",
          meta: {
            ...HIKE_BLOCK,
            duration: Math.round(at - this.startedAt) / 1000,
            ended: how,
            // the word the session's log uses when the person chose to stop
            ...(how === "stopped" ? { ended_by: "user" } : {}),
            updates: this.tally.updates,
            in_target_updates: this.tally.inTarget,
            gated_updates: this.tally.gated,
            threshold_start: this.tally.thresholdStart,
            threshold_end: this.engine.currentThreshold,
            // what the artefact gate cost this phone, in all
            gate_ms: Math.round(this.gateMs),
          },
        },
        at
      );
    this.set({ stage: "over", end: how, paused: false, held: null, onCourse: false });
  }
}
