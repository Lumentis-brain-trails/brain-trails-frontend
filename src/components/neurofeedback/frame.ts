/**
 * What a neurofeedback picture is told at every update (V4-0009, V4-0010), whatever it
 * draws: the engines' level (ramped, `ramp_s`) and the luminance they allow (rate
 * limited, H4). An animation eases toward these between updates and never changes its
 * light faster than `brightness` does.
 */

import type { Phase } from "@/lib/neurofeedback/engine";
import { NEUTRAL_LEVEL } from "@/lib/neurofeedback/picture";

export interface FeedbackFrame {
  /** The ramped level, in [0, 1]: 1 in target, 0 out of it. */
  level: number;
  /** The CSS brightness the luminance limit allows (`picture.ts`). */
  brightness: number;
  /** The `clarity` effect's blur, in CSS px. */
  blurPx: number;
  inTarget: boolean | null;
  phase: Phase;
  /** Where the person is on their map (the averaged position), for the map picture. */
  x?: number | null;
  y?: number | null;
  /**
   * Why the last window was held (`amplitude`: a noisy second; `no_map`: placed on
   * another drawing of the map), for the stage's status note; null when it was read.
   */
  held?: string | null;
  /** Progress `[0, 1]` within the current phase (`baseline` or `training`). */
  progress?: number;
  /** Whether the baseline was extended once due to noisy initial windows. */
  baselineExtended?: boolean;
  /** True before the first live window has arrived from the worker. */
  waitingForLive?: boolean;
  /** Closeness `[0, 1]` to the nearest target on a landscape block (`1/2` at `radius`). */
  closeness?: number | null;
  /** Raw direction cosine `[-1, 1]` toward the target / down `-grad Phi`. */
  cos?: number | null;
}

export function restingFrame(
  brightness: number,
  phase: Phase = "baseline",
  waitingForLive = false
): FeedbackFrame {
  return {
    level: NEUTRAL_LEVEL,
    brightness,
    blurPx: 0,
    inTarget: null,
    phase,
    progress: 0,
    waitingForLive,
  };
}

/**
 * Move `from` toward `to` with time constant `tauS` over `dtS`: the frame-to-frame
 * easing every animation uses, so a once-a-second update glides instead of stepping.
 */
export function ease(from: number, to: number, dtS: number, tauS: number) {
  return from + (to - from) * (1 - Math.exp(-dtS / tauS));
}
