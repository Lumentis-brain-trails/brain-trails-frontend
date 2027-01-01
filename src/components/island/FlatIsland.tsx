/**
 * The same island from above, in flat shapes: for a browser without WebGL, and for
 * whoever cannot have the other. Same ground, same places, same flag; it does not turn.
 */
import { useId, useMemo } from "react";
import { rings, ringsPath } from "@/lib/contours";
import { HALF_WIDTH, type Island, type Terrain, WATER_Y } from "@/lib/island";

const N = 96;
const UNIT = 40;
const FLOWERS = ["#e4655a", "#6c58ae", "#f9cb46"];

export function FlatIsland({
  island,
  terrain,
  selected,
  beads,
  label,
}: {
  island: Island;
  terrain: Terrain;
  selected: string | null;
  beads: readonly { x: number; z: number }[];
  label: string;
}) {
  const id = `island${useId().replace(/\W/g, "")}`;
  const wide = HALF_WIDTH * 1.12;
  const deep = terrain.halfDepth * 1.12;
  const shapes = useMemo(() => {
    const at = (k: number, half: number) => -half + (2 * half * k) / (N - 1);
    const field = (f: (x: number, z: number) => number) =>
      Array.from({ length: N }, (_, j) =>
        Array.from({ length: N }, (_, i) => f(at(i, wide), at(j, deep)))
      );
    const path = (grid: number[][], level: number) =>
      ringsPath(rings(grid, level), (i, j) => [
        at(i, wide) * UNIT,
        at(j, deep) * UNIT,
      ]);
    const share = (kind: "meadow" | "wood" | "mountain" | "mist") =>
      path(
        field((x, z) => terrain.share(kind, x, z)),
        0.5
      );
    const height = field((x, z) =>
      terrain.share("mountain", x, z) > 0.4 ? terrain.height(x, z) : -1
    );
    const top = Math.max(0.01, ...height.map((row) => Math.max(...row)));
    const shore = field((x, z) => terrain.shore(x, z));
    const water = field((x, z) =>
      terrain.shore(x, z) > 0 ? WATER_Y - terrain.height(x, z) : -1
    );
    const outline = Array.from({ length: 180 }, (_, k) => {
      const a = (k / 180) * Math.PI * 2;
      const r = terrain.rim(a) * UNIT;
      return `${k === 0 ? "M" : "L"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    }).join("");
    return {
      outline: `${outline}Z`,
      meadow: share("meadow"),
      wood: share("wood"),
      mountain: share("mountain"),
      mist: share("mist"),
      slope: path(height, top * 0.35),
      snow: top > 0.9 ? path(height, top * 0.66) : "",
      sand: path(shore, 0.04),
      water: path(water, 0),
    };
  }, [terrain, wide, deep]);

  const flag = selected ? terrain.spots[selected] : undefined;
  // from above, one tree in two is a wood already
  const some = <T,>(all: readonly T[], most: number) =>
    all.filter((_, k) => k % Math.max(1, Math.ceil(all.length / most)) === 0);
  return (
    <svg
      viewBox={`${-wide * UNIT} ${-deep * UNIT} ${2 * wide * UNIT} ${2 * deep * UNIT + 26}`}
      role="img"
      aria-label={label}
      className="block h-full w-full"
      data-places={island.places.length}
    >
      <path d={shapes.outline} fill="#7a4c2a" transform="translate(0 24)" />
      <path d={shapes.outline} fill="#b07a45" transform="translate(0 14)" />
      <path d={shapes.outline} fill="#a5d163" />
      <clipPath id={id}>
        <path d={shapes.outline} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={shapes.meadow} fill="#c0e281" />
        <path d={shapes.wood} fill="#5f9d57" />
        <path d={shapes.mountain} fill="#a39387" />
        <path d={shapes.slope} fill="#8b7a6f" />
        <path d={shapes.snow} fill="#ffffff" />
        <path d={shapes.sand} fill="#f7e3ae" />
        <path d={shapes.water} fill="#5bbcd8" />
        <path d={shapes.mist} fill="#dbe7de" />
      </g>
      {some(terrain.flowers, 150).map((f, k) => (
        <circle
          key={k}
          cx={f.x * UNIT}
          cy={f.z * UNIT}
          r={3.4}
          fill={FLOWERS[Math.floor(f.tone * FLOWERS.length) % FLOWERS.length]}
        />
      ))}
      {some(
        [...terrain.trees].sort((a, b) => a.z - b.z),
        150
      ).map((t, k) => (
        <path
          key={k}
          d={`M${(t.x * UNIT).toFixed(1)} ${(t.z * UNIT - 19 * t.s).toFixed(1)} l${8.5 * t.s} ${23 * t.s} h${-17 * t.s} Z`}
          fill={t.tone > 0.5 ? "#1c7060" : "#15594d"}
        />
      ))}
      {some(terrain.clouds, 170).map((c, k) => (
        <ellipse
          key={k}
          cx={c.x * UNIT}
          cy={c.z * UNIT}
          rx={21 * c.s}
          ry={13 * c.s}
          fill={c.tone > 0.5 ? "#ffffff" : "#f0f6f1"}
        />
      ))}
      {beads.map((b, k) => (
        <circle key={k} cx={b.x * UNIT} cy={b.z * UNIT} r={3} fill="#ffffff" />
      ))}
      {flag && (
        <g
          transform={`translate(${flag.x * UNIT} ${flag.z * UNIT})`}
          data-testid="flag"
        >
          <path
            d="M0 0 V-46"
            stroke="#17302c"
            strokeWidth={4}
            strokeLinecap="round"
          />
          <path
            d="M1 -46 L30 -36 L1 -26 Z"
            fill="#fbd460"
            stroke="#17302c"
            strokeWidth={2}
          />
        </g>
      )}
    </svg>
  );
}
