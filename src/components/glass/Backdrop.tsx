"use client";

/**
 * The painted landscape behind everything: sky, sun, a far hill, near hills. Shapes, not
 * a picture: nothing to download, sharp at any size, and it stretches with the page while
 * the sun stays round.
 *
 * Nothing small is painted on it: words stand on these hills, straight on them or on
 * glass that lets them through, and a dot beside a letter reads as part of the letter.
 * The trail is drawn where it means something: between the coins of a day.
 */
import { type Sky, useSky } from "./sky";

export interface BackdropProps {
  sky?: Sky | "auto";
  /**
   * Where the ground begins, in pixels from the top (it grows with the text size): put
   * it about 55 px below the feet of whoever stands in the header. What is written
   * straight on the landscape must stay above it.
   */
  horizon?: number;
  /** The sun's centre as parts of the width and of the horizon, and its radius. */
  sun?: { x: number; y: number; r: number };
  /** Stays still while the page scrolls over it. */
  fixed?: boolean;
}

export function Backdrop({
  sky = "auto",
  horizon = 300,
  sun = { x: 0.8, y: 0.43, r: 66 },
  fixed = false,
}: BackdropProps) {
  const palette = useSky(sky);
  return (
    <div
      aria-hidden
      className="g-backdrop"
      data-sky={palette}
      data-fixed={fixed || undefined}
      style={{ "--horizon": `${horizon}px` } as React.CSSProperties}
    >
      <div
        className="g-backdrop-sun"
        style={{
          // it steps aside as the words grow
          left: `calc(${sun.x * 100}% + (var(--g-scale) - 1) * 150px)`,
          top: `calc(var(--hz) * ${sun.y})`,
          width: sun.r * 2,
        }}
      />
      <svg
        className="g-backdrop-top"
        viewBox="0 0 390 300"
        preserveAspectRatio="none"
      >
        <path
          d="M150 300 C200 170 320 130 420 190 V301 H150 Z"
          fill="var(--sky-far)"
        />
        <path
          d="M-30 318 C40 206 190 212 420 312 V330 H-30 Z"
          fill="var(--hill)"
        />
      </svg>
      <svg
        className="g-backdrop-low"
        viewBox="0 300 390 544"
        preserveAspectRatio="none"
      >
        <rect x="-1" y="300" width="392" height="546" fill="var(--hill)" />
        <path
          d="M-20 520 C90 400 250 440 420 380 V846 H-20 Z"
          fill="var(--meadow)"
        />
        <path
          d="M-20 700 C120 590 270 650 420 560 V846 H-20 Z"
          fill="var(--hill)"
        />
      </svg>
    </div>
  );
}
