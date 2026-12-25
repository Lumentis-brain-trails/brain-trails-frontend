/**
 * The painted landscape behind everything: sky, sun, a far hill, near hills, and a small
 * flag on the highest hill: somewhere to get to. Shapes, not a picture: nothing to
 * download, sharp at any size, and it stretches with the page while the sun stays round.
 *
 * It is the same on every screen, so that moving between them changes nothing but the
 * words; its colours are the moment's (morning, sunset, night: `--sky`, `--sky-far`,
 * `--hill`, `--meadow`, `--sun` of the scope it is in). Nothing else is drawn on it:
 * words stand on these hills, straight on them or on glass that lets them through, and a
 * dot beside a letter reads as part of the letter. The dotted trail is drawn where it
 * means something: between the coins of a day.
 *
 * The same drawing as the phone app's `Backdrop.tsx`.
 */
export interface BackdropProps {
  /**
   * Where the ground begins, in pixels from the top (it grows with the text size). What
   * is written straight on the landscape must stay above it; whoever stands on the land
   * has their feet a little below it.
   */
  horizon?: number;
  /** The sun's centre as parts of the width and of the horizon, and its radius. */
  sun?: { x: number; y: number; r: number };
  /** Stays still while the page scrolls over it. */
  fixed?: boolean;
}

export function Backdrop({
  horizon = 300,
  sun = { x: 0.8, y: 0.43, r: 66 },
  fixed = false,
}: BackdropProps) {
  return (
    <div
      aria-hidden
      className="g-backdrop"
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
      {/* filled shapes, not lines: nothing on the landscape has a stroke */}
      <svg className="g-backdrop-flag" viewBox="0 0 26 42">
        <rect
          className="g-flag-pole"
          x="1.5"
          y="0.5"
          width="3"
          height="41"
          rx="1.5"
        />
        <path className="g-flag-cloth" d="M4.5 3 L24 9.5 L4.5 16 Z" />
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
