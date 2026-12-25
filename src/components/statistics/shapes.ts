/**
 * A game's line over a window, as shapes: where each point stands, the one line
 * through them, and the dot on the last.
 *
 * Time runs left to right across the whole window (a week, a month, a year). The
 * scale runs from nought on the ground line to `top`, the same for every game, so
 * that two charts can be read against each other and a higher point is always a
 * harder game kept up with. Pure, so it is tested without a device.
 */
import type { StepPoint } from "@/lib/statistics";

/**
 * The room a chart is drawn in, in points. `pad` keeps the last dot whole at the
 * rim: time runs between the two sides' pads, the scale from the ground line
 * (`pad` above the foot) up to `pad` under the top.
 */
export interface ChartBox {
  width: number;
  height: number;
  pad: number;
}

/** One point's place. */
export interface Spot {
  x: number;
  y: number;
  step: number;
  at: string;
}

export interface LineShapes {
  /** Every point's place, oldest first. */
  spots: Spot[];
  /** The one line through them, first to last; null with fewer than two points. */
  path: string | null;
  /** The newest point, drawn as a dot; a point alone is only this. */
  last: Spot | null;
  /** How far down the ground line lies: where a step of nought would stand. */
  ground: number;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * The shapes of `points` in `box`, over the window from `since` to `until`, on a
 * scale from nought to `top`.
 *
 * A point outside the window stands at its nearer edge, and one above `top` at the
 * top. With no window to stand on (dates that are not dates, or an end before its
 * start) the points are spread evenly in the order played.
 */
export function lineShapes(
  points: readonly StepPoint[],
  window: { since: string; until: string },
  box: ChartBox,
  top: number
): LineShapes {
  const ground = round(Math.max(0, box.height - box.pad));
  if (points.length === 0 || box.width <= 0 || box.height <= 0 || !(top > 0))
    return { spots: [], path: null, last: null, ground };
  const since = Date.parse(window.since);
  const until = Date.parse(window.until);
  const timed =
    Number.isFinite(since) && Number.isFinite(until) && until > since;
  const across = Math.max(0, box.width - 2 * box.pad);
  const up = Math.max(0, box.height - 2 * box.pad);
  const spots = points.map((point, index) => {
    const share = timed
      ? (Date.parse(point.at) - since) / (until - since)
      : points.length === 1
        ? 0.5
        : index / (points.length - 1);
    return {
      x: round(box.pad + Math.min(1, Math.max(0, share)) * across),
      y: round(ground - Math.min(1, Math.max(0, point.step / top)) * up),
      step: point.step,
      at: point.at,
    };
  });
  return {
    spots,
    path:
      spots.length > 1
        ? spots
            .map((spot, i) => `${i === 0 ? "M" : "L"}${spot.x} ${spot.y}`)
            .join(" ")
        : null,
    last: spots[spots.length - 1],
    ground,
  };
}

/**
 * A five-pointed star around a point, `r` to its tips: the stars a round earned,
 * drawn here because the app has no picture of one (own art only).
 */
export function star(x: number, y: number, r: number): string {
  const inner = r * 0.45;
  const parts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const reach = i % 2 === 0 ? r : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    parts.push(
      `${i === 0 ? "M" : "L"}${round(x + reach * Math.cos(angle))} ${round(y + reach * Math.sin(angle))}`
    );
  }
  return `${parts.join(" ")} Z`;
}
