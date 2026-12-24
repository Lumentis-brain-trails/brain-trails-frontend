"use client";

/**
 * Neurofeedback toward places of the person's own landscape (V4-0010): the
 * `neurofeedback` kind with `signal: landscape_region`.
 *
 * The value is where the person is on their map, window by window, from the live
 * service (`ctx.position`); the raw EEG (`ctx.signal`) only gates it, so a window made
 * of a blink or a jaw clench is held. `LandscapeEngine` does the rest as the band engine
 * does: baseline, threshold, the operator's nudges, the picture's level under the
 * luminance limit (H4).
 *
 * Every update is a timeline event, as the band block's are: `nf_update` with the
 * window, the reward (`smoothed`, and which one: `reward`), the closeness and the raw
 * direction cosine it was made of, the averaged position and its distance to the
 * nearest target, and `age_ms` from the worker's lag plus the frame's way here. One a second: a 30
 * minute block is 1,800 of them.
 *
 * Under the navigation reward the block loads the person's map (`GET /landscape`) at its
 * start and computes the potential once (`navigation.ts`); `nf_navigation` says whether
 * it did, on which epoch, with which lambda. Until then, or when the map is another
 * drawing than the targets', each step is read straight at the target (`on_potential`
 * false on its `nf_update`).
 */

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { FeedbackStage } from "@/components/neurofeedback/FeedbackStage";
import { useGameRound } from "@/components/neurofeedback/games/useGameRound";
import { rememberThreshold, thresholdKey } from "@/lib/neurofeedback/rounds";
import {
  type FeedbackFrame,
  restingFrame,
} from "@/components/neurofeedback/frame";
import {
  LandscapeEngine,
  type LandscapeOutput,
  MAP_SMOOTH,
  STEP_S,
} from "@/lib/neurofeedback/landscape";
import {
  IDENTITY_SPRING,
  type NeurofeedbackConfig,
} from "@/lib/protocol/blocks";
import { FRAME_MS, timingMeta } from "@/lib/protocol/marker";
import { api } from "@/lib/api";
import type { BrainLandscape } from "@/lib/brainLandscape";
import {
  DEFAULT_FLOW_DENSITY,
  flowLines,
  navigationField,
} from "@/lib/neurofeedback/navigation";
import { exploredBounds } from "@/lib/neurofeedback/mapView";
import type { TaskContext } from "@/lib/protocol/types";
import { Stage, useFinish, useLatest } from "./shared";

/** No window for this long: the live service is gone, the record says so. */
const POSITION_LOST_MS = 10_000;
/**
 * No first window in this long: nobody analyses the room (the live service is full,
 * or off), so the block says so instead of a black stage for the whole plan.
 */
export const FIRST_POSITION_MS = 25_000;
/** A block that never hears enough still ends: its plan plus this much. */
const GRACE_S = 60;
const NOTICE_MS = 4000;

type Notice = "unavailable" | "baseline_failed" | "timeout" | null;

export function LandscapeRenderer(ctx: TaskContext<NeurofeedbackConfig>) {
  const t = useTranslations("kinds");
  const { config, signal, position, adjustments, carry } = ctx;
  const finish = useFinish(ctx, "neurofeedback");
  const emit = useLatest(ctx.emit);
  // a `carry` block starts from the threshold the run's previous block on these targets
  // ended on (V4-0013); read once, when the block mounts
  const engine = useMemo(
    () => new LandscapeEngine(config, carry?.get(thresholdKey(config))),
    [config, carry]
  );
  const style = useMemo(
    () => ({
      filter: `brightness(${engine.restingBrightness.toFixed(4)})`,
      // one update a second: each change is drawn over the second it covers
      transition: "filter 1000ms linear",
    }),
    [engine]
  );
  const pictureRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<FeedbackFrame>(
    restingFrame(
      engine.restingBrightness,
      engine.isCarried || config.baseline_s === 0 ? "training" : "baseline",
      true
    )
  );
  const [notice, setNotice] = useState<Notice>(position ? null : "unavailable");
  const game = useGameRound({
    config,
    seed: ctx.seed,
    reducedMotion: ctx.reducedMotion,
    motion: ctx.motion,
    carry,
    carried: engine.isCarried,
    emit,
    frameRef,
    finish,
  });
  const tally = useRef({
    updates: 0,
    inTarget: 0,
    gated: 0,
    nudges: 0,
    thresholdStart: null as number | null,
  });
  const targets = config.targets!;

  const summary = (extra: Record<string, unknown> = {}) => ({
    signal: config.signal,
    direction: engine.direction,
    targets: targets.points.length,
    preset: targets.preset,
    reward: targets.reward ?? "closeness",
    updates: tally.current.updates,
    in_target_updates: tally.current.inTarget,
    gated_updates: tally.current.gated,
    threshold_start: tally.current.thresholdStart,
    threshold_end: engine.currentThreshold,
    nudges: tally.current.nudges,
    ...extra,
  });
  const summaryRef = useLatest(summary);

  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    emit.current({
      label: "nf_start",
      kind: "stage",
      meta: {
        signal: config.signal,
        feedback: config.feedback,
        direction: engine.direction,
        channels: [],
        targets: targets.points,
        radius: targets.radius,
        epoch: targets.epoch,
        preset: targets.preset,
        reward: targets.reward ?? "closeness",
        spring: targets.spring ?? IDENTITY_SPRING,
        lambda: targets.reward === "navigation" ? engine.lambda : null,
        temperature:
          targets.reward === "navigation" ? engine.temperature : null,
        lag: engine.lag,
        // the direction rewards integrate into the picture (landscape.ts)
        gain:
          targets.reward === "navigation" || targets.reward === "direction"
            ? engine.gain
            : null,
        step_s: STEP_S,
        smooth_windows: MAP_SMOOTH,
        threshold_mode: config.threshold.mode,
        threshold_carried: engine.isCarried,
        baseline_s: engine.isCarried ? 0 : config.baseline_s,
        duration_s: config.duration_s,
        live_signal: Boolean(position),
        eeg_gate: Boolean(signal),
        ...(game.lantern
          ? { game_level: game.lantern.level, motion: Boolean(ctx.motion) }
          : {}),
      },
    });
    if (position && !engine.isCarried && config.baseline_s > 0)
      emit.current({ label: "nf_baseline_start", kind: "stage" });
  }, [
    config,
    ctx.motion,
    emit,
    engine,
    game.lantern,
    position,
    signal,
    targets,
  ]);

  // the map the targets were chosen on: the navigation potential's ground, and the
  // map picture's
  const showsMap = config.feedback === "map";
  const [ground, setGround] = useState<BrainLandscape | null>(null);
  const [lines, setLines] = useState<number[][][] | null>(null);
  useEffect(() => {
    const navigates = targets.reward === "navigation";
    if (!navigates && !showsMap) return;
    let live = true;
    api
      .get<BrainLandscape>("landscape")
      .then((map) => {
        if (!live) return;
        engine.setMapEpoch(map.epoch);
        const same = map.epoch === targets.epoch;
        // another drawing puts the targets somewhere else: no ground to show them on
        if (same) setGround(map);
        if (!navigates) return;
        const nav = same
          ? navigationField(
              map,
              targets.points,
              engine.lambda,
              engine.temperature
            )
          : null;
        engine.setNavigation(nav);
        if (nav && showsMap) {
          // as dense over the part of the map the stage frames as the page draws them
          const frame = exploredBounds(map, targets.points, targets.radius);
          const [x0, x1, y0, y1] = frame;
          setLines(
            flowLines(
              nav,
              Math.max(x1 - x0, y1 - y0) / DEFAULT_FLOW_DENSITY,
              frame
            )
          );
        }
        emit.current({
          label: "nf_navigation",
          kind: "stage",
          meta: {
            loaded: nav !== null,
            map_epoch: map.epoch,
            epoch: targets.epoch,
            lambda: engine.lambda,
            temperature: engine.temperature,
            basins: nav
              ? new Set(nav.basin).size - (nav.basin.includes(-1) ? 1 : 0)
              : null,
          },
        });
      })
      .catch(() => {
        if (live && navigates)
          emit.current({
            label: "nf_navigation",
            kind: "stage",
            meta: {
              loaded: false,
              epoch: targets.epoch,
              lambda: engine.lambda,
            },
          });
      });
    return () => {
      live = false;
    };
  }, [emit, engine, showsMap, targets]);
  const hud = useMemo(
    () => ({
      connecting: t("neurofeedback.status.connecting"),
      calibrating: t("neurofeedback.status.calibrating"),
      extended: t("neurofeedback.status.extended"),
      onCourse: t("neurofeedback.status.onCourse"),
      notes: {
        amplitude: t("neurofeedback.held.amplitude"),
        muscle: t("neurofeedback.held.muscle"),
        flat: t("neurofeedback.held.flat"),
        gap: t("neurofeedback.held.gap"),
        no_map: t("neurofeedback.held.no_map"),
      },
    }),
    [t]
  );
  const mapProps = useMemo(
    () => ({
      ground,
      points: targets.points,
      radius: targets.radius,
      lines,
      notes: hud.notes,
    }),
    [ground, hud.notes, lines, targets]
  );

  // the raw EEG, for the artefact gate only
  useEffect(
    () => signal?.subscribe((packet) => engine.pushEeg(packet)),
    [engine, signal]
  );

  useEffect(() => {
    if (!position) return;
    let last = performance.now();
    let lost = false;
    // the map picture's point: the last MAP_SMOOTH windows as placed, held or not, so
    // the person always sees where they are (a held window only scores nothing)
    const seen: { x: number; y: number }[] = [];
    let held: string | null = null;
    const handle = (output: LandscapeOutput) => {
      switch (output.type) {
        case "update": {
          const u = output.update;
          tally.current.updates += 1;
          if (u.inTarget) tally.current.inTarget += 1;
          if (u.gated) tally.current.gated += 1;
          held = u.gated;
          game.onUpdate(u);
          frameRef.current = {
            level: u.level,
            brightness: u.brightness,
            blurPx: u.blurPx,
            inTarget: u.inTarget,
            phase: u.phase,
            progress: engine.phaseProgress,
            baselineExtended: engine.isBaselineExtended,
            waitingForLive: false,
            closeness: u.closeness,
            cos: u.cos,
            held: u.gated,
            // a gated window keeps the point where it was
            x: u.x ?? frameRef.current.x ?? null,
            y: u.y ?? frameRef.current.y ?? null,
          };
          const el = pictureRef.current;
          if (el)
            el.style.filter = `brightness(${u.brightness.toFixed(4)})${u.blurPx > 0 ? ` blur(${u.blurPx.toFixed(2)}px)` : ""}`;
          requestAnimationFrame((frameMs) =>
            emit.current(
              {
                label: "nf_update",
                kind: "stimulus",
                meta: {
                  nf_phase: u.phase,
                  window: u.window,
                  value: sig(u.value),
                  smoothed: sig(u.smoothed),
                  reward: u.reward,
                  closeness: sig(u.closeness),
                  cos: sig(u.cos),
                  // navigation only: whether the step was read on the potential
                  ...(u.onPotential === null
                    ? {}
                    : { on_potential: u.onPotential }),
                  x: sig(u.x),
                  y: sig(u.y),
                  distance: sig(u.distance),
                  // along the flow to the target, when it reached one
                  ...(u.flowDistance === null
                    ? {}
                    : { flow_distance: sig(u.flowDistance) }),
                  // neural hike progress: the share of the way from the run's start
                  ...(u.neuralHikeProgress === null
                    ? {}
                    : { neural_hike_progress: sig(u.neuralHikeProgress) }),
                  threshold: sig(u.threshold),
                  in_target: u.inTarget,
                  gated: u.gated,
                  brightness: Math.round(u.brightness * 10_000) / 10_000,
                  age_ms: Math.round(frameMs - u.hostMs + (u.lagMs ?? 0)),
                  ...game.motionMeta(),
                  ...timingMeta("raf", FRAME_MS),
                },
              },
              frameMs
            )
          );
          return;
        }
        case "threshold":
          tally.current.thresholdStart ??= output.threshold;
          emit.current({
            label: "nf_threshold",
            kind: "stage",
            meta: {
              threshold: output.threshold,
              previous: output.previous,
              cause: output.cause,
            },
          });
          return;
        case "neural_hike_start":
          emit.current({
            label: "nf_neural_hike_start",
            kind: "stage",
            meta: {
              x: sig(output.x),
              y: sig(output.y),
              time: sig(output.time),
              missing: output.missing,
            },
          });
          break;
        case "baseline_end":
          emit.current({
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
          emit.current({
            label: "nf_baseline_extended",
            kind: "system",
            meta: { updates: output.updates, clean: output.clean },
          });
          return;
        case "baseline_failed":
          emit.current({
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
          if (output.reason === "baseline_failed") setNotice("baseline_failed");
          else {
            rememberThreshold(carry, config, engine.currentThreshold);
            game.end(summaryRef.current({ ended: "duration" }));
          }
      }
    };
    let heard = false;
    const unheard = setTimeout(() => {
      if (heard) return;
      emit.current({ label: "nf_no_position", kind: "system" });
      setNotice("unavailable");
    }, FIRST_POSITION_MS);
    const unsubscribe = position.subscribe((point) => {
      heard = true;
      last = performance.now();
      if (lost) {
        lost = false;
        emit.current({ label: "nf_signal_back", kind: "system" });
      }
      for (const output of engine.push(point)) handle(output);
      seen.push({ x: point.x, y: point.y });
      if (seen.length > MAP_SMOOTH) seen.shift();
      frameRef.current = {
        ...frameRef.current,
        x: seen.reduce((a, p) => a + p.x, 0) / seen.length,
        y: seen.reduce((a, p) => a + p.y, 0) / seen.length,
        held,
      };
    });
    const watchdog = setInterval(() => {
      // a block that ran its length (a game's card standing) has nothing to lose
      if (lost || engine.done || performance.now() - last < POSITION_LOST_MS)
        return;
      lost = true;
      emit.current({ label: "nf_signal_lost", kind: "system" });
    }, 1000);
    return () => {
      unsubscribe();
      clearInterval(watchdog);
      clearTimeout(unheard);
    };
  }, [carry, config, emit, engine, finish, game, position, summaryRef]);

  useEffect(
    () =>
      adjustments?.subscribe(({ steps, commandId }) => {
        const moved = engine.nudge(steps);
        if (!moved) return false;
        tally.current.nudges += 1;
        emit.current({
          label: "nf_threshold",
          kind: "stage",
          meta: {
            threshold: moved.threshold,
            previous: moved.previous,
            cause: "operator",
            steps,
            command_id: commandId,
          },
        });
        return true;
      }),
    [adjustments, emit, engine]
  );

  useEffect(() => {
    if (!position) return;
    const planned = config.baseline_s * 2 + config.duration_s + GRACE_S;
    const timer = setTimeout(() => {
      if (!engine.done) setNotice("timeout");
    }, planned * 1000);
    return () => clearTimeout(timer);
  }, [config.baseline_s, config.duration_s, engine, position]);

  useEffect(() => {
    if (notice === null || notice === "unavailable") return;
    const timer = setTimeout(
      () => finish(summaryRef.current({ ended: notice })),
      NOTICE_MS
    );
    return () => clearTimeout(timer);
  }, [finish, notice, summaryRef]);

  if (notice === "unavailable")
    return (
      <Stage>
        <p className="max-w-xl text-xl leading-relaxed text-ink-2">
          {t("neurofeedback.needsLive")}
        </p>
        <Button onClick={() => finish(summary({ ended: "no_signal" }))}>
          {t("common.continue")}
        </Button>
      </Stage>
    );
  if (notice !== null)
    return (
      <Stage>
        <p className="max-w-xl text-xl leading-relaxed text-ink-2">
          {t(
            notice === "timeout"
              ? "neurofeedback.timeout"
              : "neurofeedback.baselineFailedMap"
          )}
        </p>
      </Stage>
    );

  return (
    <FeedbackStage
      feedback={config.feedback}
      src={config.src}
      frameRef={frameRef}
      videoRef={(el) => {
        pictureRef.current = el;
      }}
      videoStyle={style}
      map={mapProps}
      hud={hud}
      game={game}
      minLevel={config.min_level}
      reducedMotion={ctx.reducedMotion}
    />
  );
}

function sig(value: number | null): number | null {
  return value === null ? null : Number(value.toPrecision(6));
}
