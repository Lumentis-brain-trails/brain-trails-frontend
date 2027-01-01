/**
 * One component for five people (docs/DESIGN.md, "The cast").
 *
 * The shapes are data and the limbs are computed (`figure.ts`), so a person changes pose
 * without a new picture. `Character` is somebody whole, `Portrait` their face on a disc.
 */
import { useId } from "react";
import { cn } from "@/components/ui";
import { ShapeTree } from "./ShapeTree";
import styles from "./cast.module.css";
import { type Mood, type Pose, figure, portrait } from "./figure";
import type { Who } from "./shapes";
import type { Shape } from "./shapes/kit";

/** The figure's frame in units: tall enough for Rosa's hair, wide enough for a wave. */
const FRAME = { width: 260, height: 322 };

interface Shared {
  who: Who;
  /** What a screen reader says; without it the drawing is decoration and is skipped. */
  label?: string;
  /** Wearing the headband; the pose decides when absent. */
  headband?: boolean;
  /** Never moves, whatever the person's settings. */
  still?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

function Drawing({
  shapes,
  viewBox,
  width,
  height,
  label,
  still,
  flip,
  className,
  style,
}: {
  shapes: Shape[];
  viewBox: readonly [number, number, number, number];
  width: number;
  height: number;
  flip?: boolean;
} & Omit<Shared, "who" | "headband">) {
  // useId's punctuation is not safe inside url(#...)
  const id = `c${useId().replace(/\W/g, "")}`;
  const [x, , w] = viewBox;
  const tree = <ShapeTree shapes={shapes} id={id} />;
  return (
    <svg
      width={width}
      height={height}
      viewBox={viewBox.join(" ")}
      className={cn(styles.figure, still && styles.still, className)}
      style={style}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      {flip ? (
        <g transform={`translate(${2 * x + w} 0) scale(-1 1)`}>{tree}</g>
      ) : (
        tree
      )}
    </svg>
  );
}

/**
 * Somebody standing in front of you.
 *
 * `size` is the height in pixels of the frame, which is the same for all five: give
 * people who stand together the same `size` and their heights compare, feet on one line
 * (the frame's bottom, less two hundredths). `mood` replaces the pose's own expression;
 * `flip` turns them to the left.
 */
export function Character({
  who,
  pose = "wave",
  mood,
  size = 212,
  headband,
  ...rest
}: Shared & { pose?: Pose; mood?: Mood; size?: number; flip?: boolean }) {
  return (
    <Drawing
      shapes={figure(who, pose, { mood, headband })}
      viewBox={[-FRAME.width / 2, 6 - FRAME.height, FRAME.width, FRAME.height]}
      width={Math.round((size * FRAME.width) / FRAME.height)}
      height={size}
      {...rest}
    />
  );
}

/** Somebody's face on their own disc, `size` pixels wide: beside what they say. */
export function Portrait({
  who,
  mood = "smiling",
  size = 66,
  headband = false,
  ...rest
}: Shared & { mood?: Mood; size?: number }) {
  return (
    <Drawing
      shapes={portrait(who, mood, headband)}
      viewBox={[0, -6, 132, 138]}
      width={size}
      height={Math.round((size * 138) / 132)}
      {...rest}
    />
  );
}
