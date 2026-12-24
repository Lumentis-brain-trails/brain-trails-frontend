"use client";

/**
 * One plate of the carer's map, seen from above: tints between round values, contour
 * lines with their value on them, hatching where too few windows went, and at most one
 * session's trail. SVG, so it prints as lines and not as a photograph.
 *
 * It decides nothing: the levels, the names and their order come from whoever puts plates
 * side by side, so two of them can only be on one scale.
 */
import { useId, useMemo } from "react";
import { type BrainLandscape } from "@/lib/brainLandscape";
import { type Ring, middles, ringArea, rings, ringsPath } from "@/lib/contours";
import { INK, gameFill, tint } from "@/lib/mapInk";
import { type MapField, type MapTrail, trailPath } from "@/lib/technicalMap";
import { trailCurve } from "@/lib/trailPath";
import styles from "./technicalMap.module.css";

const WIDTH = 640;
/** A place with no value at all, for the contours: far under every level. */
const NOTHING = -1e9;

export interface MapPlateProps {
  landscape: BrainLandscape;
  field: MapField;
  /** Contours of a value, in its unit, lowest first; the same on every plate. */
  levels: readonly number[];
  /** The value as it is written on its line. */
  format: (level: number) => string;
  /** The games in the legend's order; their number is their place here, from 1. */
  names: readonly string[];
  /** Under this many windows nothing is said. */
  min: number;
  label: string;
  trail?: MapTrail | null;
  /** The window of the trail the trace is showing. */
  cursor?: number | null;
  startLabel?: string;
  endLabel?: string;
  /** A place under the pointer, in the map's coordinates; null when it leaves. */
  onPoint?: (at: { x: number; y: number } | null, chosen: boolean) => void;
}

interface Label {
  x: number;
  y: number;
  text: string;
}

/** Where each contour's value is written: on its line, away from the others. */
function placeLabels(
  lines: { level: number; rings: Ring[] }[],
  at: (i: number, j: number) => [number, number],
  known: (i: number, j: number) => boolean,
  format: (level: number) => string,
  height: number
): Label[] {
  const placed: Label[] = [];
  for (const { level, rings: all } of lines) {
    const text = format(level);
    const big = [...all]
      .sort((a, b) => ringArea(b) - ringArea(a))
      .filter((ring, k) => k === 0 || ringArea(ring) > 60)
      .slice(0, 3);
    for (const ring of big) {
      let best: Label | null = null;
      let clear = 30; // a label's own room, in the plate's units
      ring.forEach(([i, j], k) => {
        if (k % 3 !== 0 || !known(Math.round(i), Math.round(j))) return;
        const [x, y] = at(i, j);
        if (x < 26 || x > WIDTH - 26 || y < 14 || y > height - 14) return;
        const room = Math.min(
          90,
          ...placed.map((p) => Math.hypot((p.x - x) * 0.7, (p.y - y) * 1.5))
        );
        if (room > clear) {
          clear = room;
          best = { x, y, text };
        }
      });
      if (best) placed.push(best);
    }
  }
  return placed;
}

export function MapPlate({
  landscape,
  field,
  levels,
  format,
  names,
  min,
  label,
  trail,
  cursor,
  startLabel,
  endLabel,
  onPoint,
}: MapPlateProps) {
  const id = `map${useId().replace(/\W/g, "")}`;
  const [x0, x1, y0, y1] = landscape.bounds;
  const ny = field.support.length;
  const nx = field.support[0]?.length ?? 0;
  const height = Math.round((WIDTH * (y1 - y0)) / (x1 - x0));

  const ground = useMemo(() => {
    const at = (i: number, j: number): [number, number] => [
      (i / (nx - 1)) * WIDTH,
      height - (j / (ny - 1)) * height,
    ];
    const known = (i: number, j: number) => (field.support[j]?.[i] ?? 0) >= min;
    const knownPath = ringsPath(rings(field.support, min), at);
    if (field.type === "value") {
      const filled = field.value.map((row) => row.map((v) => v ?? NOTHING));
      const lines = levels.map((level) => ({
        level,
        // a ring around a cell or two is the grid showing, not a place
        rings: rings(filled, level).filter((ring) => ringArea(ring) > 4),
      }));
      return {
        knownPath,
        bands: lines.map(({ rings: all }) => ringsPath(all, at)),
        areas: [],
        labels: placeLabels(lines, at, known, format, height),
      };
    }
    return {
      knownPath,
      bands: [],
      labels: [],
      areas: names.flatMap((name, k) => {
        const own = field.names.indexOf(name);
        if (own < 0) return [];
        const lead = field.lead[own];
        // a number on every piece large enough to hold one: in grey, only it tells
        const spots = middles(
          nx,
          ny,
          (i, j) => known(i, j) && lead[j][i] >= 0,
          nx * ny * 0.012
        ).map(({ i, j }) => {
          const [x, y] = at(i, j);
          return {
            x: Math.min(WIDTH - 24, Math.max(24, x)),
            y: Math.min(height - 24, Math.max(24, y)),
          };
        });
        if (spots.length === 0) return [];
        return [{ k, path: ringsPath(rings(lead, 0), at), spots }];
      }),
    };
  }, [field, format, height, levels, min, names, nx, ny]);

  const toX = (x: number) => ((x - x0) / (x1 - x0)) * WIDTH;
  const toY = (y: number) => height - ((y - y0) / (y1 - y0)) * height;
  const way = useMemo(
    () => (trail ? trailPath(trail, landscape) : []),
    [trail, landscape]
  );
  const path = useMemo(() => {
    const px = (x: number) => ((x - x0) / (x1 - x0)) * WIDTH;
    const py = (y: number) => height - ((y - y0) / (y1 - y0)) * height;
    return way
      .filter((piece) => piece.length > 1)
      .map((piece) =>
        trailCurve(
          piece.map((p, k) => ({
            x: px(p.x),
            y: py(p.y),
            u: k / (piece.length - 1),
          })),
          Math.min(900, piece.length * 5)
        )
          .map(
            (p, k) =>
              `${k === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
          )
          .join("")
      )
      .join("");
  }, [way, height, x0, x1, y0, y1]);

  const point = (event: React.PointerEvent<SVGSVGElement>, chosen: boolean) => {
    if (!onPoint) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    onPoint(
      {
        x: x0 + ((event.clientX - box.left) / box.width) * (x1 - x0),
        y: y1 - ((event.clientY - box.top) / box.height) * (y1 - y0),
      },
      chosen
    );
  };
  // on the drawn line, which is the mean of five seconds, not beside it
  const shown = (() => {
    if (!trail || cursor == null) return null;
    const from = cursor - (cursor % 5);
    const mean = (v: readonly number[]) => {
      const run = v.slice(from, from + 5);
      return run.reduce((a, b) => a + b, 0) / run.length;
    };
    return { x: toX(mean(trail.x)), y: toY(mean(trail.y)) };
  })();
  const ends =
    path !== ""
      ? [
          { at: way[0][0], text: startLabel, square: false },
          { at: way.at(-1)!.at(-1)!, text: endLabel, square: true },
        ]
      : [];
  // the two words on opposite sides, each away from the other end
  const startFirst = ends.length > 0 && ends[0].at.x <= ends[1].at.x;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height}`}
      role="img"
      aria-label={label}
      className={styles.plate}
      data-pointing={onPoint ? "" : undefined}
      onPointerDown={(event) => point(event, true)}
      onPointerMove={(event) => point(event, event.buttons === 1)}
      onPointerLeave={() => onPoint?.(null, false)}
    >
      <defs>
        <clipPath id={`${id}-known`}>
          <path d={ground.knownPath} clipRule="evenodd" />
        </clipPath>
        <Hatch id={`${id}-hatch`} />
      </defs>
      <rect width={WIDTH} height={height} fill={INK.paper} />
      <rect width={WIDTH} height={height} fill={`url(#${id}-hatch)`} />
      <g clipPath={`url(#${id}-known)`}>
        <rect
          width={WIDTH}
          height={height}
          fill={field.type === "value" ? tint(0, levels.length + 1) : INK.paper}
        />
        {ground.bands.map((d, k) => (
          <path
            key={k}
            d={d}
            fill={tint(k + 1, levels.length + 1)}
            fillRule="evenodd"
            stroke={INK.line}
            strokeWidth={1}
          />
        ))}
        {ground.areas.map(({ k, path: d }) => (
          <path
            key={k}
            d={d}
            fill={gameFill(k)}
            fillRule="evenodd"
            stroke={INK.line}
            strokeWidth={1.2}
          />
        ))}
      </g>
      <path
        d={ground.knownPath}
        fill="none"
        stroke={INK.line}
        strokeWidth={1.4}
        strokeDasharray="5 4"
      />
      {path && (
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={path} stroke={INK.paper} strokeWidth={5} opacity={0.85} />
          <path d={path} stroke={INK.trail} strokeWidth={1.8} />
        </g>
      )}
      {ground.labels.map((l, k) => (
        <text key={k} x={l.x} y={l.y + 5} className={styles.level}>
          {l.text}
        </text>
      ))}
      {ground.areas.flatMap(({ k, spots }) =>
        spots.map(({ x, y }, m) => (
          <g key={`${k}-${m}`}>
            <circle
              cx={x}
              cy={y}
              r={14}
              className={styles.spot}
              fill={INK.paper}
              stroke={INK.line}
            />
            <text x={x} y={y} dy="0.36em" className={styles.number}>
              {k + 1}
            </text>
          </g>
        ))
      )}
      {ends.map(({ at, text, square }) => {
        const x = Math.min(WIDTH - 8, Math.max(8, toX(at.x)));
        const y = Math.min(height - 8, Math.max(8, toY(at.y)));
        const left =
          x > WIDTH - 60 || (x > 60 && (square ? !startFirst : startFirst));
        return (
          <g key={square ? "end" : "start"}>
            {square ? (
              <rect
                x={x - 6}
                y={y - 6}
                width={12}
                height={12}
                fill={INK.trail}
                stroke={INK.paper}
                strokeWidth={2}
              />
            ) : (
              <circle
                cx={x}
                cy={y}
                r={7}
                fill={INK.paper}
                stroke={INK.trail}
                strokeWidth={3}
              />
            )}
            {text && (
              <text
                x={left ? x - 12 : x + 12}
                y={y + (square ? 18 : -9)}
                className={styles.end}
                textAnchor={left ? "end" : "start"}
              >
                {text}
              </text>
            )}
          </g>
        );
      })}
      {shown !== null && (
        <g data-testid="cursor">
          <circle
            cx={shown.x}
            cy={shown.y}
            r={11}
            fill="none"
            stroke={INK.paper}
            strokeWidth={7}
          />
          <circle
            cx={shown.x}
            cy={shown.y}
            r={11}
            fill="none"
            stroke={INK.trail}
            strokeWidth={3}
          />
        </g>
      )}
      <rect
        x={0.75}
        y={0.75}
        width={WIDTH - 1.5}
        height={height - 1.5}
        fill="none"
        stroke={INK.line}
        strokeWidth={1.5}
      />
    </svg>
  );
}

/** The ground nothing is said about: thin lines at 45 degrees, also in the legend. */
export function Hatch({ id }: { id: string }) {
  return (
    <pattern
      id={id}
      width="7"
      height="7"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <line x1="0" y1="0" x2="0" y2="7" stroke={INK.hatch} strokeWidth="1.4" />
    </pattern>
  );
}
