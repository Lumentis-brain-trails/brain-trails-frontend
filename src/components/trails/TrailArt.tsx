/**
 * One of the six pictures of "Why trails", drawn from the shapes in `art.ts` (shared with
 * the phone app, which draws the same data its own way).
 *
 * Flat, like the rest of the person's room: the sky, the sun and the hills take the
 * landscape's own tones (`--sky`, `--sun`, `--sky-far`, `--meadow`, `--hill` of the
 * screen it is on, so it follows the moment of the day), and what is drawn on them is in
 * the palette's colours too. Always decoration: the card's words say what it shows.
 *
 * The mountain the trail climbs is painted in `--sky-far`, the far shape of every glass
 * landscape.
 */
import {
  TRAIL_ART_SIZE,
  TRAIL_HILLS,
  TRAIL_SUN,
  TRAIL_SCENES,
  type TrailCard,
  type TrailScene,
  brambleStrokes,
} from "./art";

/**
 * What is drawn on the land: the palette's, by day and after dark (`--g-art-*` in
 * `glass.css`). The post and the signpost in the logo's navy, their band in its orange.
 */
const INK = {
  dots: "var(--g-art-trail)",
  wood: "var(--g-art-pole)",
  band: "var(--g-art-band)",
  stone: "var(--g-art-stone)",
  stoneShade: "var(--g-art-stone-2)",
  board: "var(--g-art-stone)",
} as const;

/**
 * Where the sun stands when it is up: in the open sky, clear of the trail, and low
 * enough to stay whole in a frame that leaves out the top of the sky (`.g-trail-art`).
 */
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
      <rect width={width} height={height} fill="var(--sky)" />
      {scene.sun && <circle {...TRAIL_SUN} fill="var(--sun)" />}
      <path d={TRAIL_HILLS.mountain} fill="var(--sky-far)" />
      <path d={TRAIL_HILLS.far} fill="var(--meadow)" />
      <path d={TRAIL_HILLS.near} fill="var(--hill)" />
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
        stroke="var(--g-art-bramble)"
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
