/**
 * Neural hike progress: how far along the way to the target a person is (Andrea,
 * 2026-12-23; the name is Andrea's, for the protocols that will read it): "if I start
 * from A and want to reach B, the distance from C to B normalised by the distance from
 * A to B ... so I can say I am 70% of the way from A to B".
 *
 *   neural hike progress = 1 - T(now) / T(start)
 *
 * with `T` the travel time to the targets along the navigation field's flow
 * (`flowDistance`, speed `1 / cost`). It has no unit: 0 at the start, 1 on the target,
 * negative when the person has drifted further away than they began (kept as it is; a
 * protocol that wants [0, 1] clips it).
 *
 * The start is not one noisy window (Andrea: "taking the distance from the average
 * point we were at" over the baseline): it is the mean of the clean averaged
 * positions the block saw before training, or of its first `NEURAL_HIKE_START_WINDOWS` clean ones
 * when it has no baseline (a carried threshold), and it is fixed for the run.
 *
 * Both times come from the same measure, so the ratio never mixes the line's time
 * with the potential's (they differ by a fifth or more when softened): a place whose
 * line stalls on a ridge reads no progress (null) and a protocol holds the last one.
 * If the start's own line stalls, the lines from around it (a cell and a half away)
 * stand in, averaged; if none arrives, the run has no progress. A start already
 * within the target's radius has no way to go, so no progress either.
 *
 * Several targets: `T` is the time to whichever target the line runs to, and where
 * two catchments meet the two times agree (the potential is the least of them), so
 * progress stays continuous when the nearest target changes.
 */

import { type Navigation, flowDistance } from "./navigation";

/**
 * The entry point for a protocol: neural hike progress at `at`, for a run that began
 * at `start`, on `nav` (`navigationField(map, targets, ...)`, the map the targets were
 * chosen on) with the targets' `radius` (map units, `targets.radius`).
 *
 * Returns a number - 0 at the start, 1 on the target, below 0 further away than the
 * start (not clipped) - or null with the reason: `start_on_target` (the start is within
 * the radius: no way to go), `start_stalls` (no flow line leaves the start or its
 * surroundings), `stalls` (the line from `at` stalls on a ridge: hold the last
 * reading). A live block uses `NeuralHikeMeter`, which also finds the start as the
 * baseline's mean; this is the same reading for one start and one point.
 */
export function neuralHikeProgress(
  nav: Navigation,
  start: { x: number; y: number },
  at: { x: number; y: number },
  radius: number
): NeuralHikeReading {
  const meter = new NeuralHikeMeter(nav.points, radius);
  meter.add(start.x, start.y);
  meter.fix();
  return meter.read(nav, at.x, at.y);
}

/** Clean positions the start is the mean of when a block has no baseline. */
export const NEURAL_HIKE_START_WINDOWS = 10;

/** Why a run (or an update) has no progress. */
export type NoNeuralHikeProgress =
  "no_start" | "no_map" | "start_on_target" | "start_stalls" | "stalls";

/** One reading. */
export interface NeuralHikeReading {
  progress: number | null;
  /** Why `progress` is null; null when it is a number. */
  missing: NoNeuralHikeProgress | null;
}

/** The fixed start of a run, once its travel time is known. */
export interface NeuralHikeStart {
  x: number;
  y: number;
  /** `T(start)`, the flow time to the targets; null when there is none to use. */
  time: number | null;
  missing: NoNeuralHikeProgress | null;
}

/** Collects the start, fixes it, then reads progress for each averaged position. */
export class NeuralHikeMeter {
  private readonly xs: number[] = [];
  private readonly ys: number[] = [];
  private fixedAt: { x: number; y: number } | null = null;
  private resolved: NeuralHikeStart | null = null;

  constructor(
    private readonly targets: readonly (readonly number[])[],
    private readonly radius: number
  ) {}

  /** A clean averaged position before the start is fixed; ignored after. */
  add(x: number, y: number): void {
    if (this.fixedAt) return;
    this.xs.push(x);
    this.ys.push(y);
  }

  /** How many positions the start would be the mean of. */
  get collected(): number {
    return this.xs.length;
  }

  /** Fix the start at the mean of what was collected (no-op once fixed or empty). */
  fix(): void {
    if (this.fixedAt || this.xs.length === 0) return;
    this.fixedAt = { x: mean(this.xs), y: mean(this.ys) };
  }

  /** Whether the start is fixed. */
  get fixed(): boolean {
    return this.fixedAt !== null;
  }

  /**
   * The start and its travel time on `nav`, computed once (the first call with a
   * map); null until the start is fixed and the map has arrived.
   */
  start(nav: Navigation | null): NeuralHikeStart | null {
    if (this.resolved) return this.resolved;
    if (!this.fixedAt || !nav) return null;
    const { x, y } = this.fixedAt;
    const near = Math.min(
      ...this.targets.map(([tx, ty]) => Math.hypot(tx - x, ty - y))
    );
    if (near <= this.radius) {
      this.resolved = { x, y, time: null, missing: "start_on_target" };
      return this.resolved;
    }
    let time: number | null = null;
    const own = flowDistance(nav, x, y);
    if (own?.along) time = own.distance;
    else {
      // a start on a ridge: the lines from around it, a cell and a half away
      const [x0, x1, y0, y1] = nav.bounds;
      const cell =
        1.5 * Math.min((x1 - x0) / (nav.nx - 1), (y1 - y0) / (nav.ny - 1));
      const around: number[] = [];
      for (let k = 0; k < 8; k += 1) {
        const a = (k * Math.PI) / 4;
        const f = flowDistance(
          nav,
          x + cell * Math.cos(a),
          y + cell * Math.sin(a)
        );
        if (f?.along) around.push(f.distance);
      }
      if (around.length > 0)
        time = around.reduce((s, v) => s + v, 0) / around.length;
    }
    this.resolved =
      time !== null && time > 0
        ? { x, y, time, missing: null }
        : { x, y, time: null, missing: "start_stalls" };
    return this.resolved;
  }

  /** Progress at `(x, y)`: `1 - T(x, y) / T(start)`, or why there is none. */
  read(nav: Navigation | null, x: number, y: number): NeuralHikeReading {
    if (!nav) return { progress: null, missing: "no_map" };
    const s = this.start(nav);
    if (!s) return { progress: null, missing: "no_start" };
    if (s.time === null) return { progress: null, missing: s.missing };
    const f = flowDistance(nav, x, y);
    if (!f?.along) return { progress: null, missing: "stalls" };
    return { progress: 1 - f.distance / s.time, missing: null };
  }
}

function mean(values: readonly number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}
