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

/**
 * The part of the map worth looking at (Andrea, 2026-12-22: "the zoom is too wide"):
 * the explored cells (`wellsOf`, the ground the wells colour) and the targets with
 * their radius, with `margin` of that span to spare on each side, as `[x0, x1, y0,
 * y1]`, clipped to the map. The stored map is framed on a fixed share of its own
 * extent, so a person's few hollows can fill only a corner of it. Falls back to the
 * whole map when nothing is explored and there is no target.
 */
export function exploredBounds(
  ground: MapGround,
  targets: readonly (readonly number[])[] = [],
  radius = 0,
  margin = 0.15
): number[] {
  const [bx0, bx1, by0, by1] = ground.bounds;
  const { nx, ny, z } = ground.grid;
  const known = wellsOf(z).explored;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  const dx = nx > 1 ? (bx1 - bx0) / (nx - 1) : 0;
  const dy = ny > 1 ? (by1 - by0) / (ny - 1) : 0;
  for (let j = 0; j < ny; j += 1)
    for (let i = 0; i < nx; i += 1) {
      if (!known[j]?.[i]) continue;
      const x = bx0 + i * dx;
      const y = by0 + j * dy;
      x0 = Math.min(x0, x - dx);
      x1 = Math.max(x1, x + dx);
      y0 = Math.min(y0, y - dy);
      y1 = Math.max(y1, y + dy);
    }
  for (const [x, y] of targets) {
    x0 = Math.min(x0, x - radius);
    x1 = Math.max(x1, x + radius);
    y0 = Math.min(y0, y - radius);
    y1 = Math.max(y1, y + radius);
  }
  if (!(x1 > x0) || !(y1 > y0)) return [bx0, bx1, by0, by1];
  // never closer than a tenth of the map: a single explored cell is not a view
  const least = 0.1 * Math.max(bx1 - bx0, by1 - by0);
  const span = Math.max(x1 - x0, y1 - y0, least);
  const m = margin * span;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hx = Math.max(x1 - x0, least) / 2 + m;
  const hy = Math.max(y1 - y0, least) / 2 + m;
  return [
    Math.max(bx0, cx - hx),
    Math.min(bx1, cx + hx),
    Math.max(by0, cy - hy),
    Math.min(by1, cy + hy),
  ];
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
 * The wells as RGBA pixels, `scale` times the grid's resolution, row 0 at the top (the
 * grid's last row): explored ground coloured by its height on the wells' scale
 * (`wellsOf`: deep is dark), the plateau never reached transparent, so the black stage
 * shows through.
 *
 * Drawn at the grid's own 160 x 160 and stretched over a screen, the map came out soft
 * all over (Andrea, 2026-12-15: "the whole image is blurred"). So the heights and the
 * explored mask are interpolated bilinearly here, at `scale` times the grid, and the
 * edge of the explored ground is cut where the interpolated mask crosses one half, with
 * a one-pixel ramp: smooth slopes, crisp shores.
 */
export function wellPixels(
  ground: MapGround,
  scale = 4
): {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
} {
  const { nx, ny } = ground.grid;
  const wells = wellsOf(ground.grid.z);
  const k = Math.max(1, Math.round(scale));
  const width = (nx - 1) * k + 1;
  const height = (ny - 1) * k + 1;
  const data = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  const known = (j: number, i: number) => (wells.explored[j]?.[i] ? 1 : 0);
  const zAt = (j: number, i: number) => wells.z[j]?.[i] ?? 1;
  for (let py = 0; py < height; py += 1) {
    const gy = py / k;
    const j0 = Math.min(ny - 2, Math.floor(gy));
    const fy = gy - j0;
    for (let px = 0; px < width; px += 1) {
      const gx = px / k;
      const i0 = Math.min(nx - 2, Math.floor(gx));
      const fx = gx - i0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      const m =
        w00 * known(j0, i0) +
        w10 * known(j0, i0 + 1) +
        w01 * known(j0 + 1, i0) +
        w11 * known(j0 + 1, i0 + 1);
      if (m < 0.35) continue;
      // the height of the explored corners only: the plateau's 1 would pale the shore
      const wz =
        w00 * known(j0, i0) * zAt(j0, i0) +
        w10 * known(j0, i0 + 1) * zAt(j0, i0 + 1) +
        w01 * known(j0 + 1, i0) * zAt(j0 + 1, i0) +
        w11 * known(j0 + 1, i0 + 1) * zAt(j0 + 1, i0 + 1);
      const [r, g, b] = ramp(wz / m);
      // the row of grid row gy, counted from the top
      const o = ((height - 1 - py) * width + px) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = Math.round(255 * Math.min(1, (m - 0.35) / 0.3));
    }
  }
  return { width, height, data };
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
