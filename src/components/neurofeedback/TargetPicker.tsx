"use client";

/**
 * The person's landscape seen from above, to choose where a neurofeedback session leads
 * (V4-0010). The hills are where they spent most time; each target is drawn with its
 * radius, the distance at which the reward is half. A click adds a point (up to
 * `NF_MAX_TARGETS`) or, on an existing one, removes it - only when `editable`: a preset
 * is shown as it is.
 *
 * With `relief: "wells"` the colour is the depth of the wells the 3D views draw
 * (`groundOf`): the same places, on the log scale of `U = -log p`, so ground visited a
 * little reads apart from ground never reached, which fades into the page.
 *
 * `arrows` (`navigation.ts` `arrows`: `[x, y, ux, uy]`, unit length) draws the
 * navigation reward's field: which way is rewarded from each place of the map.
 */

import dynamic from "next/dynamic";
import { useMemo } from "react";
import type { Data, Layout } from "plotly.js";
import {
  type BrainLandscape,
  type Relief,
  axes,
  groundOf,
  wellsColorscale,
} from "@/lib/brainLandscape";
import { NF_MAX_TARGETS } from "@/lib/protocol/blocks";
import { useChartTheme } from "@/lib/theme";

const Plot = dynamic(() => import("react-plotly.js"), { ssr: false });

type Point = [number, number];

export function TargetPicker({
  landscape,
  points,
  radius,
  editable,
  onChange,
  title,
  height = 420,
  relief = "hills",
  arrows = null,
}: {
  landscape: BrainLandscape;
  points: readonly Point[];
  radius: number;
  editable: boolean;
  onChange: (points: Point[]) => void;
  title: string;
  height?: number;
  relief?: Relief;
  arrows?: readonly number[][] | null;
}) {
  const theme = useChartTheme();
  const { xs, ys } = useMemo(() => axes(landscape), [landscape]);
  const colour = useMemo(
    () => groundOf(landscape, relief).colour,
    [landscape, relief]
  );
  const field = useMemo<Data[]>(() => {
    if (!arrows || arrows.length === 0) return [];
    // a lattice cell is 1/24 of the map: arrows a third of it long
    const length = ((xs[xs.length - 1] - xs[0]) / 24) * 0.75;
    const x: (number | null)[] = [];
    const y: (number | null)[] = [];
    for (const [ax, ay, ux, uy] of arrows) {
      x.push(ax - (ux * length) / 2, ax + (ux * length) / 2, null);
      y.push(ay - (uy * length) / 2, ay + (uy * length) / 2, null);
    }
    return [
      {
        type: "scatter",
        mode: "lines+markers",
        x,
        y,
        // dark ink: the page's map is light, and the unexplored plateau is its paper
        line: { color: "rgba(17,17,17,0.85)", width: 1.5 },
        marker: {
          symbol: "triangle-up",
          size: x.map((_, i) => (i % 3 === 1 ? 7 : 0)),
          angleref: "previous",
          color: "rgba(17,17,17,0.9)",
        },
        hoverinfo: "none",
        connectgaps: false,
      } as unknown as Data,
    ];
  }, [arrows, xs]);
  const data = useMemo<Data[]>(
    () => [
      {
        type: "heatmap",
        x: xs,
        y: ys,
        ...(colour
          ? {
              z: colour,
              zmin: 0,
              zmax: 1,
              colorscale: wellsColorscale(theme.landscape, theme.canvas),
            }
          : {
              z: landscape.grid.z as number[][],
              colorscale: theme.landscape as [number, string][],
            }),
        showscale: false,
        hoverinfo: "none",
        zsmooth: "best",
      },
      ...field,
      {
        type: "scatter",
        mode: "markers",
        x: points.map((p) => p[0]),
        y: points.map((p) => p[1]),
        marker: {
          size: 10,
          color: "#ffffff",
          line: { color: "#000", width: 1.5 },
        },
        hoverinfo: "none",
      },
    ],
    [colour, field, landscape, points, theme, xs, ys]
  );
  const layout = useMemo(
    () =>
      ({
        height,
        margin: { l: 0, r: 0, t: 0, b: 0 },
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        xaxis: { visible: false, fixedrange: true },
        yaxis: { visible: false, fixedrange: true, scaleanchor: "x" },
        showlegend: false,
        dragmode: false,
        shapes: points.map(([x, y]) => ({
          type: "circle",
          xref: "x",
          yref: "y",
          x0: x - radius,
          x1: x + radius,
          y0: y - radius,
          y1: y + radius,
          line: { color: "#ffffff", width: 2, dash: "dot" },
        })),
        // plotly's types spell axis ids as patterns; "x" and "y" are what it takes
      }) as unknown as Partial<Layout>,
    [height, points, radius]
  );

  const click = (x: number, y: number) => {
    if (!editable) return;
    const hit = points.findIndex(
      ([px, py]) => Math.hypot(px - x, py - y) <= radius
    );
    if (hit >= 0) onChange(points.filter((_, i) => i !== hit));
    else if (points.length < NF_MAX_TARGETS)
      onChange([...points, [round(x), round(y)]]);
  };

  return (
    <figure aria-label={title} className={editable ? "cursor-crosshair" : ""}>
      <Plot
        data={data}
        layout={layout}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: "100%" }}
        onClick={(event) => {
          const p = event.points?.[0];
          if (p && typeof p.x === "number" && typeof p.y === "number")
            click(p.x, p.y);
        }}
      />
    </figure>
  );
}

function round(v: number): number {
  return Math.round(v * 1e5) / 1e5;
}
