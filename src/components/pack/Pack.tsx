/**
 * The backpack the days played fill: our own drawing, flat, in the Lumentis palette.
 * Eight packs of one family (`shapes.ts`), from a cloth sack to the pack of an
 * expedition, each holding what the one before it held.
 *
 * Two states and no third (`PackState`): `full` is the pack in its colours, something
 * was played today; `outline` is the same pack as the ink's line with the paper inside
 * it: today is still open. The two differ by shape, not by a colour alone. There is no
 * empty pack: when it is empty nothing is drawn at all (`packShown`).
 *
 * The drawing says nothing to a screen reader: whoever places it says the days in words.
 * Twin of the phone app's.
 */
import type { PackLevel, PackState } from "@/lib/streak";
import {
  FAMILY_BOX,
  type PackArt,
  type PackTone,
  lineAt,
  packArt,
  paintOf,
  shapesAt,
} from "./shapes";

const colour = (tone: PackTone): string =>
  `var(--p-${tone.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)})`;

/** An art's shapes as paths, painted for a state at `scale` pixels per unit. */
export function PackPaths({
  art,
  state,
  scale,
  ink = "var(--g-ink)",
  paper = "var(--g-solid)",
}: {
  art: PackArt;
  state: PackState;
  scale: number;
  /** The outline. */
  ink?: string;
  /** What the art lies on, seen inside an outline. */
  paper?: string;
}) {
  const line = lineAt(scale);
  return shapesAt(art, scale).map((shape, index) => {
    const paint = paintOf(shape, state, line, { colour, ink, paper });
    return (
      <path
        key={index}
        d={paint.d}
        fill={paint.fill}
        stroke={paint.stroke}
        strokeWidth={paint.strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        fillRule={paint.evenOdd ? "evenodd" : "nonzero"}
      />
    );
  });
}

/** An art fitted in a box of pixels: a piece of gear, the tent, or a pack. */
export function ArtPicture({
  art,
  state = "full",
  scale,
  ink,
  paper,
  ...rest
}: {
  art: PackArt;
  state?: PackState;
  /** Pixels per unit of the drawing. */
  scale: number;
  ink?: string;
  paper?: string;
} & React.ComponentPropsWithoutRef<"svg">) {
  const { x, y, w, h } = art.box;
  return (
    <svg
      aria-hidden
      width={w * scale}
      height={h * scale}
      viewBox={`${x} ${y} ${w} ${h}`}
      className="flex-none"
      {...rest}
    >
      <PackPaths
        art={art}
        state={state}
        scale={scale}
        ink={ink}
        paper={paper}
      />
    </svg>
  );
}

export function Pack({
  level,
  state,
  height,
  family = false,
  ink,
  paper,
}: {
  level: PackLevel;
  state: PackState;
  /** In pixels: the pack's own height, or the tallest pack's with `family`. */
  height: number;
  /**
   * Drawn at the family's scale, so that packs side by side compare: a sack is small
   * and the last pack tall. The width is still the pack's own.
   */
  family?: boolean;
  ink?: string;
  paper?: string;
}) {
  const art = packArt(level);
  return (
    <ArtPicture
      art={art}
      state={state}
      scale={height / (family ? FAMILY_BOX.h : art.box.h)}
      ink={ink}
      paper={paper}
      data-pack={level}
      data-state={state}
    />
  );
}
