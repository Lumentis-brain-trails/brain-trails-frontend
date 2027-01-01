"use client";

/**
 * Two minutes of neurofeedback in the clearing: the engine unchanged, its events as every
 * neurofeedback block writes them, and how far along the path the person's point is.
 *
 * The block is opened here (`block_start` with `kind: "moment"`, the one kind the backend
 * believes from the browser, since nobody planned it) and closed exactly once, whatever
 * ends it: the point settling, the two minutes, the person, or the page going away.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  HOP_SAMPLES,
  NeurofeedbackEngine,
  type NfOutput,
  SFREQ,
} from "@/lib/neurofeedback/engine";
import {
  CLEARING_S,
  type ClearingEnd,
  SETTLE,
  clearingConfig,
  settledFor,
} from "@/lib/neurofeedback/moment";
import { FRAME_MS, timingMeta } from "@/lib/protocol/marker";
import type { EegFeed } from "@/lib/protocol/types";
import type { MomentEmit } from "./useMoment";

/** No packet for this long: the headband is away; the pause goes on without it. */
const SIGNAL_LOST_MS = 5000;

const round = (v: number, digits = 4) => Number(v.toFixed(digits));
const sig = (v: number | null) =>
  v === null ? null : Number(v.toPrecision(6));

export interface Clearing {
  /** 0 at the edge of the wood, 1 in the clearing. */
  walk: number;
  /** Share of the two minutes gone by. */
  elapsed: number;
  /** Leave now, for the game. */
  leave(): void;
}

export function useClearing({
  number,
  threshold,
  signal,
  emit,
  onEnd,
}: {
  number: number;
  threshold: number;
  signal: EegFeed | undefined;
  emit: MomentEmit;
  onEnd: (how: ClearingEnd) => void;
}): Clearing {
  const [walk, setWalk] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const finish = useRef<(how: ClearingEnd) => void>(() => {});
  // the latest callbacks, so a parent's render never restarts the two minutes
  const latest = useRef({ emit, onEnd });
  useEffect(() => {
    latest.current = { emit, onEnd };
  });

  useEffect(() => {
    const say: MomentEmit = (draft, at) => latest.current.emit(draft, at);
    const config = clearingConfig(threshold);
    const engine = new NeurofeedbackEngine(config);
    const started = performance.now();
    const block = {
      block_id: `moment-${number}`,
      kind: "moment",
      condition: "moment",
    };
    const tally = { updates: 0, inTarget: 0, gated: 0 };
    let settled = 0;
    let lastEnd: number | null = null;
    let over = false;

    say({ label: "block_start", kind: "stage", meta: block }, started);
    say({
      label: "nf_start",
      kind: "stage",
      meta: {
        block_id: block.block_id,
        signal: config.signal,
        feedback: "clearing",
        direction: engine.direction,
        channels: [...engine.channels],
        window_s: config.window_s,
        hop_samples: HOP_SAMPLES,
        sfreq: SFREQ,
        threshold_mode: config.threshold.mode,
        threshold_carried: false,
        baseline_s: 0,
        duration_s: CLEARING_S,
        live_signal: Boolean(signal),
      },
    });

    const close = (how: ClearingEnd | "gone") => {
      if (over) return;
      over = true;
      const at = performance.now();
      say(
        {
          label: "block_end",
          kind: "stage",
          meta: {
            ...block,
            duration: round((at - started) / 1000, 3),
            ended: how,
            // the word the runner uses when the person chose to go on
            ...(how === "left" ? { ended_by: "user" } : {}),
            updates: tally.updates,
            in_target_updates: tally.inTarget,
            gated_updates: tally.gated,
          },
        },
        at
      );
      if (how !== "gone") latest.current.onEnd(how);
    };
    finish.current = close;

    const handle = (output: NfOutput) => {
      if (output.type === "threshold")
        say({
          label: "nf_threshold",
          kind: "stage",
          meta: {
            block_id: block.block_id,
            threshold: output.threshold,
            previous: output.previous,
            cause: output.cause,
          },
        });
      if (output.type !== "update") return;
      const u = output.update;
      tally.updates += 1;
      if (u.inTarget) tally.inTarget += 1;
      if (u.gated) tally.gated += 1;
      const dt = lastEnd === null ? 0 : (u.sampleEnd - lastEnd) / SFREQ;
      lastEnd = u.sampleEnd;
      settled = settledFor(settled, u.level, dt);
      setWalk(u.level);
      requestAnimationFrame((frameMs) => {
        if (over) return;
        say(
          {
            label: "nf_update",
            kind: "stimulus",
            meta: {
              block_id: block.block_id,
              nf_phase: u.phase,
              value: sig(u.value),
              smoothed: sig(u.smoothed),
              threshold: sig(u.threshold),
              in_target: u.inTarget,
              gated: u.gated,
              brightness: round(u.brightness),
              level: round(u.level),
              sample_end: u.sampleEnd,
              age_ms: u.firstArrivalMs
                ? Math.round(frameMs - u.firstArrivalMs)
                : null,
              ...timingMeta("raf", FRAME_MS),
            },
          },
          frameMs
        );
      });
      if (settled >= SETTLE.holdS) close("settled");
    };

    let lastPacket = started;
    let lost = false;
    const unsubscribe = signal?.subscribe((packet) => {
      if (over) return;
      lastPacket = performance.now();
      if (lost) {
        lost = false;
        say({ label: "nf_signal_back", kind: "system" });
      }
      for (const output of engine.push(packet)) handle(output);
    });
    // the two minutes are the clock's, not the signal's: with the headband away the
    // pause is still a pause, and still ends
    const clock = setInterval(() => {
      const now = performance.now();
      const share = (now - started) / 1000 / CLEARING_S;
      setElapsed(Math.min(1, share));
      if (share >= 1) return close("duration");
      if (signal && !lost && now - lastPacket >= SIGNAL_LOST_MS) {
        lost = true;
        say({ label: "nf_signal_lost", kind: "system" });
      }
    }, 500);
    return () => {
      unsubscribe?.();
      clearInterval(clock);
      close("gone");
    };
  }, [number, signal, threshold]);

  const leave = useCallback(() => finish.current("left"), []);
  return { walk, elapsed, leave };
}
