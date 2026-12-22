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
 * `lines` (`navigation.ts` `flowLines`: polylines ordered downhill) draws the
 * navigation reward's flow lines: the paths it pays for, gathering where it funnels
 * (`flowImage`, laid over the plot as one image).
 *
 * It opens framed on the explored ground and the targets (`exploredBounds`), not the
 * whole stored map, and can be moved (drag) and zoomed (wheel, or the buttons); "Fit"
 * goes back to that frame (Andrea, 2026-12-22). A click without a drag still adds or
 * removes a point.
 */

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { Data, Layout } from "plotly.js";
import {
  type BrainLandscape,
  type Relief,
  axes,
  groundOf,
  wellsColorscale,
} from "@/lib/brainLandscape";
import { NF_MAX_TARGETS } from "@/lib/protocol/blocks";
import { flowImage } from "@/lib/neurofeedback/flowImage";
import { exploredBounds } from "@/lib/neurofeedback/mapView";
import { Button } from "@/components/ui";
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
  lines = null,
  lineAlpha = 0.3,
}: {
  landscape: BrainLandscape;
  points: readonly Point[];
  radius: number;
  editable: boolean;
  onChange: (points: Point[]) => void;
  title: string;
  height?: number;
  relief?: Relief;
  lines?: readonly (readonly (readonly number[])[])[] | null;
  /** Each flow line's opacity (lower when they are denser). */
  lineAlpha?: number;
}) {
  const theme = useChartTheme();
  const t = useTranslations("neurofeedback.where");
  // the frame it opens on: the explored ground, not the stored map's whole extent
  const home = useMemo(() => exploredBounds(landscape), [landscape]);
  // where the reader moved it, for this map only (a new map opens on its own frame)
  const [moved, setMoved] = useState<{
    map: BrainLandscape;
    range: number[];
  } | null>(null);
  const range = moved && moved.map === landscape ? moved.range : home;
  // a target outside the frame (a preset on another part of the map) widens it once
  const shown = useMemo(() => {
    if (moved && moved.map === landscape) return range;
    let [x0, x1, y0, y1] = range;
    for (const [x, y] of points) {
      x0 = Math.min(x0, x - 1.5 * radius);
      x1 = Math.max(x1, x + 1.5 * radius);
      y0 = Math.min(y0, y - 1.5 * radius);
      y1 = Math.max(y1, y + 1.5 * radius);
    }
    return [x0, x1, y0, y1];
    // the points only widen the opening frame, never move a frame the reader chose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landscape, moved, range, radius]);
  // the flow lines as one image over the map: dark ink, faint per line, darker where they gather
  const flow = useMemo(() => {
    if (!lines || lines.length === 0) return null;
    // drawn over the frame shown (a square twice its wider side: plotly widens one
    // axis to keep the cells square), so the lines stay sharp and thin at any zoom
    const half = Math.max(shown[1] - shown[0], shown[3] - shown[2]);
    const cx = (shown[0] + shown[1]) / 2;
    const cy = (shown[2] + shown[3]) / 2;
    const around = [cx - half, cx + half, cy - half, cy + half];
    const image = flowImage(
      lines,
      around,
      {
        ink: [17, 17, 17],
        alpha: lineAlpha,
        width: 2,
        glow: false,
      },
      2000
    );
    if (!image) return null;
    const [x0, x1, y0, y1] = around;
    return {
      source: image.toDataURL("image/png"),
      xref: "x",
      yref: "y",
      x: x0,
      y: y1,
      sizex: x1 - x0,
      sizey: y1 - y0,
      xanchor: "left",
      yanchor: "top",
      sizing: "stretch",
      layer: "above",
    };
  }, [lineAlpha, lines, shown]);
  const zoom = (factor: number) => {
    const [x0, x1, y0, y1] = shown;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hx = ((x1 - x0) / 2) * factor;
    const hy = ((y1 - y0) / 2) * factor;
    setMoved({ map: landscape, range: [cx - hx, cx + hx, cy - hy, cy + hy] });
  };
  const { xs, ys } = useMemo(() => axes(landscape), [landscape]);
  const colour = useMemo(
    () => groundOf(landscape, relief).colour,
    [landscape, relief]
  );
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
    [colour, landscape, points, theme, xs, ys]
  );
  const layout = useMemo(
    () =>
      ({
        height,
        margin: { l: 0, r: 0, t: 0, b: 0 },
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        xaxis: { visible: false, range: [shown[0], shown[1]] },
        yaxis: {
          visible: false,
          range: [shown[2], shown[3]],
          scaleanchor: "x",
        },
        showlegend: false,
        dragmode: "pan",
        images: flow ? [flow] : [],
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
    [flow, height, points, radius, shown]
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
    <figure
      aria-label={title}
      className={editable ? "relative cursor-crosshair" : "relative"}
    >
      <Plot
        data={data}
        layout={layout}
        config={{ displayModeBar: false, responsive: true, scrollZoom: true }}
        style={{ width: "100%" }}
        onRelayout={(event) => {
          const e = event as Record<string, unknown>;
          const x0 = e["xaxis.range[0]"];
          const x1 = e["xaxis.range[1]"];
          const y0 = e["yaxis.range[0]"];
          const y1 = e["yaxis.range[1]"];
          if (
            typeof x0 === "number" &&
            typeof x1 === "number" &&
            typeof y0 === "number" &&
            typeof y1 === "number"
          )
            setMoved({ map: landscape, range: [x0, x1, y0, y1] });
        }}
        onClick={(event) => {
          const p = event.points?.[0];
          if (p && typeof p.x === "number" && typeof p.y === "number")
            click(p.x, p.y);
        }}
      />
      <div className="absolute top-2 right-2 flex gap-1">
        <Button
          size="sm"
          variant="secondary"
          aria-label={t("zoomIn")}
          title={t("zoomIn")}
          onClick={() => zoom(0.7)}
          className="bg-surface-2"
        >
          +
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-label={t("zoomOut")}
          title={t("zoomOut")}
          onClick={() => zoom(1 / 0.7)}
          className="bg-surface-2"
        >
          −
        </Button>
        <Button
          size="sm"
          variant="secondary"
          title={t("fitHelp")}
          onClick={() => setMoved(null)}
          className="bg-surface-2"
        >
          {t("fit")}
        </Button>
      </div>
      <figcaption className="type-caption px-2 pt-1 text-ink-3">
        {t("navigate")}
      </figcaption>
    </figure>
  );
}

function round(v: number): number {
  return Math.round(v * 1e5) / 1e5;
}
