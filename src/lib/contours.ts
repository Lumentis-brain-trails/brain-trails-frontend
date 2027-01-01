/**
 * Contour lines of a grid of numbers, as closed rings (marching squares).
 *
 * Both drawings of a landscape are cut with it: the carer's map (tints between round
 * values, lines, labels, the hatched ground) and the flat picture of the island. Rings
 * and not loose segments, so the same shape can be filled, stroked, clipped and printed
 * as vectors. Coordinates are fractional cells, `[column, row]`; the caller scales them.
 */

export type Ring = [number, number][];
type Grid = readonly (readonly number[])[];

/**
 * The rings around the ground at or above `level`.
 *
 * The grid is read as if surrounded by lower ground, so every ring closes: ground that
 * reaches the edge is cut along it. Fill them together with the even-odd rule and holes
 * come out right. A value equal to the level counts as above it.
 */
export function rings(grid: Grid, level: number): Ring[] {
  const ny = grid.length;
  const nx = grid[0]?.length ?? 0;
  if (nx === 0) return [];
  const above = (i: number, j: number) =>
    i >= 0 && j >= 0 && i < nx && j < ny && grid[j][i] >= level;
  // where the level is crossed between two neighbours; on the edge itself at a border
  const cross = (
    i: number,
    j: number,
    di: number,
    dj: number
  ): [number, number] => {
    const a = grid[j]?.[i];
    const b = grid[j + dj]?.[i + di];
    if (a === undefined) return [i + di, j + dj];
    if (b === undefined) return [i, j];
    const f = a === b ? 0.5 : (level - a) / (b - a);
    const t = Math.min(1, Math.max(0, f));
    return [i + di * t, j + dj * t];
  };
  // each crossed cell edge has a name, and each cell joins its crossed edges two by two,
  // always with the high ground on the same side: following the names walks a ring
  const points = new Map<string, [number, number]>();
  const next = new Map<string, string>();
  const h = (i: number, j: number) => {
    const key = `h${i},${j}`;
    if (!points.has(key)) points.set(key, cross(i, j, 1, 0));
    return key;
  };
  const v = (i: number, j: number) => {
    const key = `v${i},${j}`;
    if (!points.has(key)) points.set(key, cross(i, j, 0, 1));
    return key;
  };
  for (let j = -1; j < ny; j += 1)
    for (let i = -1; i < nx; i += 1) {
      const code =
        (above(i, j) ? 1 : 0) |
        (above(i + 1, j) ? 2 : 0) |
        (above(i + 1, j + 1) ? 4 : 0) |
        (above(i, j + 1) ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const top = () => h(i, j);
      const right = () => v(i + 1, j);
      const bottom = () => h(i, j + 1);
      const left = () => v(i, j);
      switch (code) {
        case 1:
          next.set(left(), top());
          break;
        case 2:
          next.set(top(), right());
          break;
        case 3:
          next.set(left(), right());
          break;
        case 4:
          next.set(right(), bottom());
          break;
        case 5: // two corners across a saddle: kept apart
          next.set(left(), top());
          next.set(right(), bottom());
          break;
        case 6:
          next.set(top(), bottom());
          break;
        case 7:
          next.set(left(), bottom());
          break;
        case 8:
          next.set(bottom(), left());
          break;
        case 9:
          next.set(bottom(), top());
          break;
        case 10:
          next.set(top(), right());
          next.set(bottom(), left());
          break;
        case 11:
          next.set(bottom(), right());
          break;
        case 12:
          next.set(right(), left());
          break;
        case 13:
          next.set(right(), top());
          break;
        case 14:
          next.set(top(), left());
          break;
      }
    }
  const out: Ring[] = [];
  while (next.size > 0) {
    const start = next.keys().next().value as string;
    const ring: Ring = [];
    let at: string | undefined = start;
    while (at !== undefined && next.has(at)) {
      const p = points.get(at)!;
      const last = ring.at(-1);
      if (!last || last[0] !== p[0] || last[1] !== p[1]) ring.push(p);
      const to: string = next.get(at)!;
      next.delete(at);
      at = to;
    }
    if (ring.length > 2) out.push(ring);
  }
  return out;
}

/** A ring's area in cells, whichever way it turns. */
export function ringArea(ring: Ring): number {
  let sum = 0;
  for (let k = 0; k < ring.length; k += 1) {
    const [x0, y0] = ring[k];
    const [x1, y1] = ring[(k + 1) % ring.length];
    sum += x0 * y1 - x1 * y0;
  }
  return Math.abs(sum) / 2;
}

/** Rings as SVG path data, each point placed by `at`. */
export function ringsPath(
  all: readonly Ring[],
  at: (i: number, j: number) => [number, number]
): string {
  return all
    .map(
      (ring) =>
        ring
          .map(([i, j], k) => {
            const [x, y] = at(i, j);
            return `${k === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join("") + "Z"
    )
    .join("");
}

/** Steps a person counts by: 1, 2 or 5 and their tens. */
export function niceStep(span: number, about: number): number {
  if (!(span > 0)) return 1;
  const raw = span / Math.max(1, about);
  const ten = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / ten;
  return ten * (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10);
}

/**
 * Round values strictly inside `[low, high]`, about `about` of them, a constant step
 * apart: a reader counts lines and multiplies. Never closer than `least`; where that
 * leaves no line at all, the one roundest value says how high this flat ground is.
 */
export function roundLevels(
  low: number,
  high: number,
  about = 6,
  least = 0
): number[] {
  if (!(high > low)) return [];
  const step = Math.max(least, niceStep(high - low, about));
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  const out: number[] = [];
  for (let k = Math.floor(low / step) + 1; k * step < high; k += 1)
    out.push(Number((k * step).toFixed(digits)));
  if (out.length > 0 || least === 0) return out;
  const fine = roundLevels(low, high, 1);
  return fine.length > 0
    ? [fine[Math.floor(fine.length / 2)]]
    : roundLevels(low, high, 2).slice(0, 1);
}

/**
 * How far inside the ground where `inside` holds each cell is, in cells, row by row (a
 * two-pass chamfer distance); 0 outside. The map's edge counts as outside.
 */
export function depths(
  nx: number,
  ny: number,
  inside: (i: number, j: number) => boolean
): Float64Array {
  const d = new Float64Array(nx * ny);
  const at = (i: number, j: number) =>
    i < 0 || j < 0 || i >= nx || j >= ny ? 0 : d[j * nx + i];
  for (let j = 0; j < ny; j += 1)
    for (let i = 0; i < nx; i += 1)
      d[j * nx + i] = inside(i, j)
        ? Math.min(
            at(i - 1, j) + 1,
            at(i, j - 1) + 1,
            at(i - 1, j - 1) + Math.SQRT2,
            at(i + 1, j - 1) + Math.SQRT2
          )
        : 0;
  for (let j = ny - 1; j >= 0; j -= 1)
    for (let i = nx - 1; i >= 0; i -= 1) {
      const c = j * nx + i;
      if (d[c] === 0) continue;
      d[c] = Math.min(
        d[c],
        at(i + 1, j) + 1,
        at(i, j + 1) + 1,
        at(i + 1, j + 1) + Math.SQRT2,
        at(i - 1, j + 1) + Math.SQRT2
      );
    }
  return d;
}

/**
 * The middle of every separate piece of the ground where `inside` holds, the cell
 * furthest from its edge, largest piece first; pieces under `least` cells are left out,
 * except the largest.
 */
export function middles(
  nx: number,
  ny: number,
  inside: (i: number, j: number) => boolean,
  least = 0
): { i: number; j: number; depth: number; size: number }[] {
  const d = depths(nx, ny, inside);
  const seen = new Uint8Array(nx * ny);
  const out: { i: number; j: number; depth: number; size: number }[] = [];
  for (let start = 0; start < d.length; start += 1) {
    if (seen[start] || d[start] === 0) continue;
    let best = start;
    let size = 0;
    const queue = [start];
    seen[start] = 1;
    while (queue.length > 0) {
      const c = queue.pop()!;
      size += 1;
      if (d[c] > d[best]) best = c;
      const i = c % nx;
      for (const next of [
        i > 0 ? c - 1 : -1,
        i < nx - 1 ? c + 1 : -1,
        c - nx,
        c + nx,
      ])
        if (next >= 0 && next < d.length && !seen[next] && d[next] > 0) {
          seen[next] = 1;
          queue.push(next);
        }
    }
    out.push({ i: best % nx, j: Math.floor(best / nx), depth: d[best], size });
  }
  out.sort((a, b) => b.size - a.size);
  return out.filter((piece, k) => k === 0 || piece.size >= least);
}
