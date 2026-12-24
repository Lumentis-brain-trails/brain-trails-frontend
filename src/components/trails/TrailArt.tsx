/**
 * One of the six pictures of "Why trails", drawn from the shapes in `art.ts` (shared with
 * the phone app, which draws the same data its own way).
 *
 * Flat, like the rest of the person's room: the sky, the sun and the hills take the
 * landscape's own tones (`--sky`, `--sun`, `--sky-far`, `--meadow`, `--hill` of the
 * screen it is on, so it follows the hour and the evening), and what is drawn on them
 * keeps its colour. Always decoration: the card's words say what it shows.
 *
 * The shared data has two hills, and its trails climb higher than both: drawn on those
 * alone, the upper half of every trail, with its cairns and posts, hangs in the sky. So
 * this renderer puts a mountain behind them (`MOUNTAIN`, the far shape of every glass
 * landscape, in `--sky-far`) for the trail to climb. It belongs in `art.ts`, in both
 * apps, the day that file is next changed.
 */
import {
  TRAIL_ART_SIZE,
  TRAIL_HILLS,
  TRAIL_SCENES,
  type TrailCard,
  type TrailScene,
  brambleStrokes,
} from "./art";

/** What is drawn on the hills: the same by day and by evening, as on the coins. */
const INK = {
  dots: "#FFF8EA",
  bramble: "#2C5A1E",
  wood: "#6B3F1F",
  band: "#D9574F",
  stone: "#F3EFE3",
  stoneShade: "#D2CBB8",
  board: "#FFF8EA",
} as const;

/**
 * Where the sun stands when it is up: in the open sky, clear of the trail, and low
 * enough to stay whole in a frame that leaves out the top of the sky (`.g-trail-art`).
 */
const SUN = { cx: 52, cy: 52, r: 19 } as const;

/** The mountain the trail climbs, behind the two hills: every trail's end lies on it. */
const MOUNTAIN = "M30 170 C90 60 170 18 250 22 S310 30 320 36 V170 Z";

function Mark({ x, y, kind }: TrailScene["marks"][number]) {
  if (kind === "post")
    return (
      <g>
        <rect
          x={x - 2}
          y={y - 21}
          width="4"
          height="22"
          rx="2"
          fill={INK.wood}
        />
        <rect
          x={x - 3}
          y={y - 18}
          width="6"
          height="5"
          rx="1"
          fill={INK.band}
        />
      </g>
    );
  if (kind === "cairn")
    return (
      <g>
        <rect
          x={x - 9}
          y={y - 6}
          width="18"
          height="7"
          rx="3.5"
          fill={INK.stoneShade}
        />
        <rect
          x={x - 6}
          y={y - 12}
          width="13"
          height="6"
          rx="3"
          fill={INK.stone}
        />
        <rect
          x={x - 4}
          y={y - 17}
          width="8"
          height="5"
          rx="2.5"
          fill={INK.stoneShade}
        />
      </g>
    );
  return (
    <g>
      <rect x={x - 2} y={y - 27} width="4" height="28" rx="2" fill={INK.wood} />
      <path
        d={`M${x - 1} ${y - 26} h13 l4 3.5 l-4 3.5 h-13 Z`}
        fill={INK.board}
      />
      <path
        d={`M${x + 1} ${y - 17} h-13 l-4 3.5 l4 3.5 h13 Z`}
        fill={INK.board}
      />
    </g>
  );
}

export function TrailArt({
  card,
  className,
}: {
  card: TrailCard;
  className?: string;
}) {
  const scene = TRAIL_SCENES[card];
  const { width, height } = TRAIL_ART_SIZE;
  return (
    <svg
      aria-hidden
      data-trail-art={card}
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      // a frame flatter than the picture takes its room from the empty sky at the top
      preserveAspectRatio="xMidYMax slice"
    >
      <rect width={width} height={height} fill="var(--sky, #62BDB1)" />
      {scene.sun && <circle {...SUN} fill="var(--sun, #F9CB46)" />}
      <path d={MOUNTAIN} fill="var(--sky-far, #4DAB9F)" />
      <path d={TRAIL_HILLS.far} fill="var(--meadow, #A9D16B)" />
      <path d={TRAIL_HILLS.near} fill="var(--hill, #7FAE3F)" />
      <g fill="none" stroke={INK.dots} strokeLinecap="round">
        {scene.trails.map(({ d, kind }) => (
          <path
            key={d}
            d={d}
            strokeWidth={kind === "clear" ? 5 : 3.5}
            strokeDasharray="0 11"
            opacity={kind === "clear" ? 1 : 0.5}
          />
        ))}
      </g>
      <g
        className="g-trail-bramble"
        fill="none"
        stroke={INK.bramble}
        strokeWidth="2.6"
        strokeLinecap="round"
      >
        {scene.brambles.flatMap(({ x, y, size }) =>
          brambleStrokes(x, y, size).map((d) => <path key={d} d={d} />)
        )}
      </g>
      {scene.marks.map((mark) => (
        <Mark key={`${mark.kind}-${mark.x}`} {...mark} />
      ))}
    </svg>
  );
}
