"use client";

/**
 * The same plate in relief, one tap away from the contours: the height is the time spent,
 * the colour the layer in the same tints. Loaded only when it is asked for.
 */
import { useMemo } from "react";
import type { Camera } from "@/components/compare/LandscapeSurface";
import { MeasureSurface } from "@/components/landscape/MeasureSurface";
import { type BrainLandscape, axes } from "@/lib/brainLandscape";
import { gameFill, tint } from "@/lib/mapInk";
import type { MapField, PeriodMap } from "@/lib/technicalMap";

export function MapRelief({
  landscape,
  period,
  top,
  field,
  levels,
  names,
  camera,
  onCamera,
  title,
  height,
}: {
  landscape: BrainLandscape;
  period: PeriodMap;
  /** The highest density over the periods shown: the same height is the same time. */
  top: number;
  field: MapField;
  levels: readonly number[];
  names: readonly string[];
  camera: Camera;
  onCamera: (camera: Camera) => void;
  title: string;
  height: number;
}) {
  const { xs, ys } = useMemo(() => axes(landscape), [landscape]);
  const z = useMemo(
    () => period.density.map((row) => row.map((v) => v / (top || 1))),
    [period, top]
  );
  const colors = useMemo(() => {
    const out: string[] = [];
    field.support.forEach((row, j) =>
      row.forEach((support, i) => {
        if (support < period.min_windows) return void out.push("#ffffff");
        if (field.type === "value") {
          const v = field.value[j][i];
          const band = v === null ? 0 : levels.filter((l) => v >= l).length;
          out.push(tint(band, levels.length + 1));
          return;
        }
        const own = field.lead.findIndex((lead) => lead[j][i] >= 0);
        out.push(gameFill(Math.max(0, names.indexOf(field.names[own]))));
      })
    );
    return out;
  }, [field, levels, names, period.min_windows]);
  const hover = useMemo(() => ys.map(() => xs.map(() => "")), [xs, ys]);
  return (
    <MeasureSurface
      landscape={landscape}
      xs={xs}
      ys={ys}
      z={z}
      colors={colors}
      hover={hover}
      camera={camera}
      onCamera={onCamera}
      plotHeight={height}
      title={title}
    />
  );
}
