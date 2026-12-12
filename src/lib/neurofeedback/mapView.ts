/**
 * The map picture of a landscape neurofeedback block (Andrea, 2026-12-12): the person's
 * landscape from above, the targets, the navigation field faintly, and a point that
 * glides from window to window leaving a trail.
 *
 * Pure geometry and colour, so the canvas component only paints: the map's frame in a
 * box (`fitMap`), the wells as RGBA pixels (`wellPixels`), the point's glide (`glide`)
 * and the trail it leaves (`TrailBuffer`).
 */

import { wellsOf } from "@/lib/landscape";

/** A map as the API sends it: bounds `[x0, x1, y0, y1]`, `z[row][column]`. */
export interface MapGround {
  bounds: readonly number[];
  grid: { nx: number; ny: number; z: readonly (readonly number[])[] };
}

/** Where the map sits in a `width x height` box, square cells, centred, y up. */
export interface MapFrame {
  left: number;
  top: number;
  size: number;
  /** Map coordinates to box pixels. */
  toPx(x: number, y: number): [number, number];
  /** A map length (a radius) in pixels. */
  scale(length: number): number;
}

/** The largest centred square of the box, with `pad` px around it, the map in it. */
export function fitMap(
  bounds: readonly number[],
  width: number,
  height: number,
  pad = 16
): MapFrame {
  const [x0, x1, y0, y1] = bounds;
  const size = Math.max(1, Math.min(width, height) - 2 * pad);
  const left = (width - size) / 2;
  const top = (height - size) / 2;
  const span = Math.max(x1 - x0, y1 - y0) || 1;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const k = size / span;
  return {
    left,
    top,
    size,
    toPx: (x, y) => [
      left + size / 2 + (x - cx) * k,
      top + size / 2 - (y - cy) * k,
    ],
    scale: (length) => length * k,
  };
}

/** Deep to shallow: the wells' colours, night blue at the bottom to pale teal at the rim. */
const STOPS: readonly [number, [number, number, number]][] = [
  [0, [26, 34, 86]],
  [0.35, [36, 92, 150]],
  [0.7, [52, 160, 170]],
  [1, [150, 214, 200]],
];

function ramp(t: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, t));
  for (let i = 1; i < STOPS.length; i += 1) {
    const [b, cb] = STOPS[i];
    const [a, ca] = STOPS[i - 1];
    if (v <= b) {
      const u = (v - a) / (b - a || 1);
      return [0, 1, 2].map((c) => Math.round(ca[c] + (cb[c] - ca[c]) * u)) as [
        number,
        number,
        number,
      ];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/**
 * The wells as `nx x ny` RGBA pixels, row 0 at the top (the grid's last row): explored
 * ground coloured by its height on the wells' scale (`wellsOf`: deep is dark), the
 * plateau never reached transparent, so the black stage shows through.
 */
export function wellPixels(ground: MapGround): {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
} {
  const { nx, ny } = ground.grid;
  const wells = wellsOf(ground.grid.z);
  const data = new Uint8ClampedArray(new ArrayBuffer(nx * ny * 4));
  for (let j = 0; j < ny; j += 1)
    for (let i = 0; i < nx; i += 1) {
      const o = ((ny - 1 - j) * nx + i) * 4;
      if (!wells.explored[j]?.[i]) continue;
      const [r, g, b] = ramp(wells.z[j][i]);
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  return { width: nx, height: ny, data };
}

/** Seconds for the drawn point to cover most of the way to a new position. */
export const GLIDE_TAU_S = 0.7;

/**
 * One frame of the point's glide toward `to` over `dtS`: an exponential ease, so a
 * position heard once a second is drawn as a smooth curve, not a jump.
 */
export function glide(
  from: [number, number],
  to: [number, number],
  dtS: number,
  tauS = GLIDE_TAU_S
): [number, number] {
  const k = 1 - Math.exp(-Math.max(0, dtS) / tauS);
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
}

/**
 * The trail the drawn point leaves: points at least `minStep` map units apart, the
 * last `keepS` seconds of them, oldest first.
 */
export class TrailBuffer {
  readonly points: { x: number; y: number; t: number }[] = [];

  constructor(
    private readonly minStep: number,
    private readonly keepS = 45
  ) {}

  add(x: number, y: number, t: number): void {
    const last = this.points[this.points.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) >= this.minStep)
      this.points.push({ x, y, t });
    while (this.points.length > 0 && t - this.points[0].t > this.keepS)
      this.points.shift();
  }
}
