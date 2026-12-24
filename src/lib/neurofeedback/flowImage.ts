/**
 * The navigation field's flow lines (`navigation.ts` `flowLines`) drawn once into an
 * image over the map's bounds, for a view to lay over its ground: the run's map picture
 * on a black stage, and the target picker on the page.
 *
 * How they are drawn follows the usual advice for dense streamlines: many thin lines,
 * each faint, so where they gather the overlap itself reads as a brighter channel
 * (density shows convergence, and the gathering shows the way: no arrows needed); each
 * line fades in from its seed and out before the target, so lines have no hard ends and
 * the target does not burn white; round joins on a fine integration step, so the curves
 * stay smooth at any zoom. `glow` adds the strokes
 * (`lighter`), for light lines on a dark ground; otherwise ink is laid over ink, for dark
 * lines on a light ground.
 */

export type FlowStyle = {
  /** The stroke colour, `r, g, b` in 0-255. */
  ink: readonly [number, number, number];
  /** One line's opacity, 0-1: low, so only gathered lines read strongly. */
  alpha: number;
  /** One line's width, in image pixels. */
  width: number;
  /** Add the strokes (light on dark) rather than lay them over (dark on light). */
  glow: boolean;
};

/** Points per stroke: the fades step this often along a line. */
const CHUNK = 4;
/** A line fades in over this share of the map from its seed, so no line starts abruptly. */
const FADE_IN = 0.06;
/**
 * And fades out over this share before its end: hundreds of lines meet at a target, and
 * without it their sum would burn a white blot there instead of showing them gather.
 */
const FADE_OUT = 0.14;

/**
 * The image, `pixels` wide and as tall as the bounds' aspect; null where there is no
 * canvas (tests, server) or nothing to draw. Row 0 is the map's top (`y1`).
 */
export function flowImage(
  lines: readonly (readonly (readonly number[])[])[],
  bounds: readonly [number, number, number, number] | readonly number[],
  style: FlowStyle,
  pixels = 1200
): HTMLCanvasElement | null {
  const [x0, x1, y0, y1] = bounds;
  if (lines.length === 0 || !(x1 > x0) || !(y1 > y0)) return null;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = Math.max(1, Math.round((pixels * (y1 - y0)) / (x1 - x0)));
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  const sx = canvas.width / (x1 - x0);
  const sy = canvas.height / (y1 - y0);
  const px = (x: number) => (x - x0) * sx;
  const py = (y: number) => (y1 - y) * sy;
  const [r, g, b] = style.ink;
  ctx.globalCompositeOperation = style.glow ? "lighter" : "source-over";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const size = Math.max(x1 - x0, y1 - y0);
  const fadeIn = size * FADE_IN;
  const fadeOut = size * FADE_OUT;
  const smooth = (t: number) => {
    const u = Math.max(0, Math.min(1, t));
    return u * u * (3 - 2 * u);
  };
  for (const line of lines) {
    const n = line.length;
    if (n < 2) continue;
    // arc length to each point, for fades measured on the map, not in points
    const at = new Float64Array(n);
    for (let k = 1; k < n; k += 1)
      at[k] =
        at[k - 1] +
        Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]);
    const total = at[n - 1];
    for (let start = 0; start < n - 1; start += CHUNK) {
      const end = Math.min(n - 1, start + CHUNK);
      const s = (at[start] + at[end]) / 2;
      const a = smooth(s / fadeIn) * smooth((total - s) / fadeOut);
      if (a <= 0.002) continue;
      ctx.strokeStyle = `rgba(${r},${g},${b},${(style.alpha * a).toFixed(4)})`;
      ctx.lineWidth = style.width;
      ctx.beginPath();
      ctx.moveTo(px(line[start][0]), py(line[start][1]));
      for (let k = start + 1; k <= end; k += 1)
        ctx.lineTo(px(line[k][0]), py(line[k][1]));
      ctx.stroke();
    }
  }
  return canvas;
}
