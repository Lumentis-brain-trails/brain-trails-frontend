/** Shapes to SVG: the only place that knows both the data and the markup. */
import { Fragment } from "react";
import styles from "./cast.module.css";
import type { Shape } from "./shapes/kit";

const ROUND = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/**
 * Draw a list of shapes. `id` must be unique on the page and safe in `url(#...)`: the
 * cuts name their clip paths after it.
 */
export function ShapeTree({ shapes, id }: { shapes: Shape[]; id: string }) {
  return shapes.map((s, i) => {
    const key = `${id}-${i}`;
    switch (s.k) {
      case "path":
        return (
          <path
            key={key}
            d={s.d}
            fill={s.fill}
            {...(s.edge && {
              stroke: s.fill,
              strokeWidth: s.edge,
              strokeLinejoin: "round" as const,
            })}
          />
        );
      case "line":
        return (
          <path
            key={key}
            d={s.d}
            fill="none"
            stroke={s.stroke}
            strokeWidth={s.w}
            {...ROUND}
          />
        );
      case "dots":
        return (
          <path
            key={key}
            d={s.d}
            fill="none"
            stroke={s.stroke}
            strokeWidth={s.w}
            strokeLinecap="round"
            strokeDasharray={`0 ${s.gap}`}
          />
        );
      case "circle":
        return (
          <circle
            key={key}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill={s.fill}
            stroke={s.stroke}
            strokeWidth={s.w}
          />
        );
      case "oval":
        return (
          <ellipse
            key={key}
            cx={s.x}
            cy={s.y}
            rx={s.rx}
            ry={s.ry}
            fill={s.fill}
            transform={s.rot ? `rotate(${s.rot} ${s.x} ${s.y})` : undefined}
          />
        );
      case "box":
        return (
          <rect
            key={key}
            x={s.x}
            y={s.y}
            width={s.width}
            height={s.height}
            rx={s.r}
            fill={s.fill}
            stroke={s.stroke}
            strokeWidth={s.w}
          />
        );
      case "group":
        return (
          <g
            key={key}
            transform={s.transform}
            className={s.motion && styles[s.motion]}
            style={
              s.origin && {
                transformOrigin: `${Math.round(s.origin[0])}px ${Math.round(s.origin[1])}px`,
              }
            }
          >
            <ShapeTree shapes={s.of} id={key} />
          </g>
        );
      case "cut":
        return (
          <Fragment key={key}>
            <clipPath id={key}>
              <path d={s.shape} />
            </clipPath>
            <g clipPath={`url(#${key})`}>
              <ShapeTree shapes={s.of} id={`${key}c`} />
            </g>
          </Fragment>
        );
    }
  });
}
