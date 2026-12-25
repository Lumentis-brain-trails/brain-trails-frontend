/**
 * The island from above, in flat shapes, as the ground of the trail to the flag where
 * there is no picture of its 3D model: the ground by kind, what grows on it, and the
 * flag. It does not turn. The shapes are the phone app's (`flat.ts`, copied by
 * `npm run twins`), and so are the colours (its `FlatIsland.tsx`): the land's greens
 * for what grows, the logo's blues for water and mist, its orange gone quiet for stone
 * and soil. It is a picture: its colours are its own, like the island's.
 *
 * It says nothing to a screen reader: whoever holds it says what the picture shows.
 */
import { useId } from "react";
import type { FlatShapes } from "@/components/island/flat";
import { FLAG } from "./scene";

export const GROUND_COLOURS = {
  foot: "#9c7248",
  side: "#c6a577",
  ground: "#93d0a0",
  meadow: "#c4e8b0",
  wood: "#74b98c",
  mountain: "#e2cba6",
  slope: "#c6a577",
  snow: "#fcf9f1",
  sand: "#fde7c9",
  water: "#83a7e3",
  mist: "#dfeaf8",
  /** The darker trees, then the lighter. */
  trees: ["#2f5f47", "#3f7a5c"],
  flowers: ["#eba651", "#8ea6e6", "#fcf9f1"],
  clouds: ["#fcf9f1", "#f5f1e5"],
  pole: "#1c2548",
  flag: "#f6c877",
} as const;

export function FlatGround({
  shapes,
  flag,
}: {
  shapes: FlatShapes;
  /** Where the flag stands, in the picture's own units, or null. */
  flag: { x: number; y: number } | null;
}) {
  const c = GROUND_COLOURS;
  const rim = `rim${useId().replace(/\W/g, "")}`;
  const { ground } = shapes;
  // rings are filled by the even-odd rule, so a clearing in a wood stays a clearing
  const layer = (d: string, fill: string) =>
    d ? <path d={d} fill={fill} fillRule="evenodd" /> : null;
  return (
    <svg
      data-testid="hike-ground-flat"
      width="100%"
      height="100%"
      viewBox={shapes.viewBox}
      aria-hidden
    >
      <defs>
        <clipPath id={rim}>
          <path d={shapes.outline} />
        </clipPath>
      </defs>
      <path
        d={shapes.outline}
        fill={c.foot}
        transform={`translate(0 ${shapes.foot})`}
      />
      <path
        d={shapes.outline}
        fill={c.side}
        transform={`translate(0 ${shapes.side})`}
      />
      <path d={shapes.outline} fill={c.ground} />
      <g clipPath={`url(#${rim})`}>
        {layer(ground.meadow, c.meadow)}
        {layer(ground.wood, c.wood)}
        {layer(ground.mountain, c.mountain)}
        {layer(ground.slope, c.slope)}
        {layer(ground.snow, c.snow)}
        {layer(ground.sand, c.sand)}
        {layer(ground.water, c.water)}
        {layer(ground.mist, c.mist)}
      </g>
      {shapes.flowers.map((d, tone) =>
        d ? (
          <path key={tone} d={d} fill={c.flowers[tone % c.flowers.length]} />
        ) : null
      )}
      {shapes.trees.map((d, tone) =>
        d ? <path key={tone} d={d} fill={c.trees[tone]} /> : null
      )}
      {shapes.clouds.map((d, tone) =>
        d ? <path key={tone} d={d} fill={c.clouds[tone]} /> : null
      )}
      {flag && (
        <g
          data-testid="island-flag"
          transform={`translate(${flag.x} ${flag.y})`}
        >
          <path
            d={FLAG.pole}
            stroke={c.pole}
            strokeWidth={4}
            strokeLinecap="round"
          />
          <path
            d={FLAG.cloth}
            fill={c.flag}
            stroke={c.pole}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}
