// Copied from brain-trails-app/src/lib/hike/trail.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The trail to the flag: the one flow line of the navigation field from where the
 * person's run began to the target it reaches, set once and walked for the whole block.
 *
 * Neural hike progress is `1 - T(now) / T(start)`, `T` the travel time to the target
 * along the field's flow (`neuralHike.ts`, `flowDistance`). The trail is the line that
 * `T(start)` was measured along, with the time still to go at each of its points; the
 * walker stands where that time is `(1 - progress) * T(start)`. So the place on the
 * drawn line is the formula itself, not a second scale beside it: a person who is on
 * the line is drawn where they are, and one who is beside it is drawn at the point of
 * the line as far from the flag, in travel time, as they are.
 *
 * The line is traced as `flowDistance` traces it (half a cell a step, the midpoint
 * rule, the last two cells straight). `navigation.ts` is a copy of the webapp's and
 * keeps its cost and its finishing distance to itself, so the few lines that read them
 * are repeated here (`costAt`, `FINISH_CELLS`); a test holds this line's time to
 * `flowDistance`'s, so the two cannot part unnoticed.
 *
 * When no line leaves the start itself (it sits on a ridge) the meter takes the mean
 * of the lines from a cell and a half around it; the trail is then the one of those
 * whose time is nearest that mean, reached from the start by a straight step.
 *
 * Pure.
 */
import { type Navigation, descent } from "@/lib/neurofeedback/navigation";
import type { NeuralHikeStart } from "@/lib/neurofeedback/neuralHike";

/** Cells from a target within which the rest is counted straight (`flowDistance`'s). */
const FINISH_CELLS = 2;

export interface Trail {
  /** The line on the map, from the start to the flag. */
  points: { x: number; y: number }[];
  /** The travel time still to go at each point: `time` at the first, 0 at the flag. */
  left: number[];
  /** `T(start)`: the whole way, in the field's units. */
  time: number;
  /** The target the line reaches: where the flag stands. */
  flag: { x: number; y: number };
}

/** The travel cost `1 + lambda * depth` at `(x, y)`, bilinear; 1 off the grid. */
function costAt(nav: Navigation, x: number, y: number): number {
  const [x0, x1, y0, y1] = nav.bounds;
  const fx = ((x - x0) / (x1 - x0)) * (nav.nx - 1);
  const fy = ((y - y0) / (y1 - y0)) * (nav.ny - 1);
  if (!(fx >= 0 && fy >= 0 && fx <= nav.nx - 1 && fy <= nav.ny - 1)) return 1;
  const i = Math.min(nav.nx - 2, Math.floor(fx));
  const j = Math.min(nav.ny - 2, Math.floor(fy));
  const u = fx - i;
  const v = fy - j;
  const at = (a: number, b: number) => nav.depth[b * nav.nx + a];
  const depth =
    (1 - u) * (1 - v) * at(i, j) +
    u * (1 - v) * at(i + 1, j) +
    (1 - u) * v * at(i, j + 1) +
    u * v * at(i + 1, j + 1);
  return 1 + nav.lambda * depth;
}

/** The flow line from `(x, y)` to the target it reaches; null when it stops short. */
function lineFrom(nav: Navigation, x: number, y: number): Trail | null {
  const [x0, x1, y0, y1] = nav.bounds;
  const hx = (x1 - x0) / (nav.nx - 1);
  const hy = (y1 - y0) / (nav.ny - 1);
  const step = Math.min(hx, hy) / 2;
  const reach = FINISH_CELLS * Math.min(hx, hy);
  const maxSteps = Math.ceil((2 * (x1 - x0 + (y1 - y0))) / step);
  const unit = (px: number, py: number): [number, number] | null => {
    const g = descent(nav, px, py);
    if (!g) return null;
    const n = Math.hypot(g[0], g[1]);
    return [g[0] / n, g[1] / n];
  };
  const points = [{ x, y }];
  // the time gone by at each point; turned into the time still to go at the end
  const gone = [0];
  let px = x;
  let py = y;
  let total = 0;
  let prev: [number, number] | null = null;
  for (let k = 0; k < maxSteps; k += 1) {
    let near = Infinity;
    let target: readonly number[] | null = null;
    for (const point of nav.points) {
      const d = Math.hypot(point[0] - px, point[1] - py);
      if (d < near) {
        near = d;
        target = point;
      }
    }
    if (target && near <= reach) {
      total += near * costAt(nav, px, py);
      const flag = { x: target[0], y: target[1] };
      if (near > 0) {
        points.push(flag);
        gone.push(total);
      }
      return { points, left: gone.map((t) => total - t), time: total, flag };
    }
    const u = unit(px, py);
    if (!u) return null;
    const mx = px + (u[0] * step) / 2;
    const my = py + (u[1] * step) / 2;
    const w = unit(mx, my);
    if (!w) return null;
    if (prev && prev[0] * w[0] + prev[1] * w[1] < 0) return null;
    total += costAt(nav, mx, my) * step;
    px += w[0] * step;
    py += w[1] * step;
    prev = w;
    points.push({ x: px, y: py });
    gone.push(total);
  }
  return null;
}

/**
 * The trail of a run whose start is fixed (`NeuralHikeMeter.start`), or null when the
 * run has none: the start is within the target's radius (`start_on_target`), or no
 * line leaves it or its surroundings (`start_stalls`).
 */
export function trailOf(nav: Navigation, start: NeuralHikeStart): Trail | null {
  if (start.time === null || !(start.time > 0)) return null;
  const own = lineFrom(nav, start.x, start.y);
  if (own) return own;
  // a start on a ridge: the lines from around it, as the meter reads them
  const [x0, x1, y0, y1] = nav.bounds;
  const cell = 1.5 * Math.min((x1 - x0) / (nav.nx - 1), (y1 - y0) / (nav.ny - 1));
  let best: Trail | null = null;
  for (let k = 0; k < 8; k += 1) {
    const a = (k * Math.PI) / 4;
    const line = lineFrom(
      nav,
      start.x + cell * Math.cos(a),
      start.y + cell * Math.sin(a)
    );
    if (
      line &&
      (!best || Math.abs(line.time - start.time) < Math.abs(best.time - start.time))
    )
      best = line;
  }
  if (!best || !(best.time > 0)) return null;
  // The meter's time for this start is the mean of those lines: the one drawn is told
  // on that scale, so the walker's place is still `1 - T(now) / T(start)`.
  const first = best.points[0];
  const hop =
    Math.hypot(first.x - start.x, first.y - start.y) *
    costAt(nav, (first.x + start.x) / 2, (first.y + start.y) / 2);
  const scale = Math.max(0, start.time - Math.min(hop, start.time / 2)) / best.time;
  return {
    points: [{ x: start.x, y: start.y }, ...best.points],
    left: [start.time, ...best.left.map((t) => t * scale)],
    time: start.time,
    flag: best.flag,
  };
}

/** The point of the trail at `place`: 0 its start, 1 the flag; clipped outside. */
export function pointAt(trail: Trail, place: number): { x: number; y: number } {
  const { points, left, time } = trail;
  const togo = (1 - Math.max(0, Math.min(1, place))) * time;
  // `left` only falls along the line: the first point with no more than `togo` to go
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (left[mid] <= togo) hi = mid;
    else lo = mid + 1;
  }
  if (lo === 0) return points[0];
  const span = left[lo - 1] - left[lo];
  const f = span > 0 ? (left[lo - 1] - togo) / span : 1;
  return {
    x: points[lo - 1].x + (points[lo].x - points[lo - 1].x) * f,
    y: points[lo - 1].y + (points[lo].y - points[lo - 1].y) * f,
  };
}

/** `n + 1` points of the trail an even share of the way apart, the first its start. */
export function alongTrail(trail: Trail, n: number): { x: number; y: number }[] {
  return Array.from({ length: n + 1 }, (_, k) => pointAt(trail, k / n));
}
