/**
 * The drawings of the statistics pages: a game's line over a window, and a round's
 * stars. Every colour is the room's: what is pressed and active for the line and its
 * dot, on a ground line of the ink gone faint. Each says in words what it shows.
 */
import type { StepPoint } from "@/lib/statistics";
import { type ChartBox, lineShapes, star } from "./shapes";

/** The chart's own units: it is as wide as its panel, and keeps its proportions. */
const BOX: ChartBox = { width: 340, height: 120, pad: 12 };

/**
 * One game over the window: a single line from its first point to its last, a dot on the
 * last, the ground line under it (where the scale starts), and the two dates. `top` is
 * the scale's top, the same for every game on the page.
 */
export function StepChart({
  points,
  since,
  until,
  top,
  label,
  from,
  to,
}: {
  points: readonly StepPoint[];
  since: string;
  until: string;
  top: number;
  /** The chart in words. */
  label: string;
  /** The two dates, as they are written under the chart. */
  from: string;
  to: string;
}) {
  const { path, last, ground } = lineShapes(points, { since, until }, BOX, top);
  return (
    <div role="img" aria-label={label}>
      <svg
        aria-hidden
        className="block w-full"
        viewBox={`0 0 ${BOX.width} ${BOX.height}`}
        fill="none"
      >
        <path
          d={`M0 ${ground} H${BOX.width}`}
          stroke="var(--g-line)"
          strokeWidth={2}
        />
        {path && (
          <path
            data-line
            d={path}
            stroke="var(--g-active)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {last && (
          <circle
            data-dot
            cx={last.x}
            cy={last.y}
            r={6}
            fill="var(--g-active)"
          />
        )}
      </svg>
      <div aria-hidden className="g-small flex justify-between gap-3">
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </div>
  );
}

const STAR = 11;

/**
 * A round's stars, earned ones filled and the others in outline, out of five. `label`
 * says the same in words ("4 stars out of 5").
 */
export function Stars({ stars, label }: { stars: number; label: string }) {
  const earned = Math.max(0, Math.min(5, Math.round(stars)));
  return (
    <svg
      role="img"
      aria-label={label}
      className="flex-none"
      width={5 * (2 * STAR + 4)}
      height={2 * STAR + 2}
    >
      {[0, 1, 2, 3, 4].map((index) => (
        <path
          key={index}
          data-earned={index < earned ? "" : undefined}
          d={star(STAR + 1 + index * (2 * STAR + 4), STAR + 1.5, STAR)}
          fill={index < earned ? "var(--g-active)" : "none"}
          stroke={index < earned ? "var(--g-active)" : "var(--g-control)"}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
