"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { api } from "@/lib/api";
import type { WireEvent } from "@/lib/protocol/marker";
import { useChartTheme } from "@/lib/theme";
import type { SignalPreview as SignalData } from "@/lib/types";
import { Segmented, Skeleton } from "@/components/ui";

const WINDOW_S = 30;
export type PreviewStage = "clean" | "std" | "overlay";

const ARTEFACT_EVENT_TYPES = new Set([
  "artefact_mark",
  "artefact_span_start",
  "artefact_span_end",
]);

/**
 * Thirty-second window of the four channels, stacked with a vertical offset.
 * The scrubber moves the window; the segmented control switches between the
 * cleaned signal, the raw standardized (pre-cleaning) signal, and an overlay
 * drawing raw beneath cleaned so preprocessing effects are directly visible.
 */
export function SignalPreview({
  recordingId,
  durationS,
  defaultStage = "clean",
  events,
}: {
  recordingId: string;
  durationS: number;
  defaultStage?: PreviewStage;
  events?: readonly WireEvent[];
}) {
  const t = useTranslations("signals.preview");
  const [start, setStart] = useState(0);
  const [stage, setStage] = useState<PreviewStage>(defaultStage);
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const theme = useChartTheme();

  const needClean = stage === "clean" || stage === "overlay";
  const needStd = stage === "std" || stage === "overlay";

  const cleanSignal = useQuery({
    queryKey: ["signal", recordingId, "clean", start],
    queryFn: () =>
      api.get<SignalData>(
        `recordings/${recordingId}/signal?start=${start}&duration=${WINDOW_S}&stage=clean`
      ),
    enabled: needClean,
    placeholderData: (prev) => prev,
  });

  const stdSignal = useQuery({
    queryKey: ["signal", recordingId, "std", start],
    queryFn: () =>
      api.get<SignalData>(
        `recordings/${recordingId}/signal?start=${start}&duration=${WINDOW_S}&stage=std`
      ),
    enabled: needStd,
    placeholderData: (prev) => prev,
  });

  const primary = stage === "std" ? stdSignal.data : cleanSignal.data;
  const secondary = stage === "overlay" ? stdSignal.data : undefined;

  useEffect(() => {
    if (!primary || !containerRef.current) return;
    if (stage === "overlay" && !secondary) return;
    const { samples, sfreq, ch_names, t0 } = primary;
    const n = samples[0]?.length ?? 0;
    const times = Array.from({ length: n }, (_, i) => t0 + i / sfreq);

    const centreRow = (row: readonly number[]) => {
      if (row.length === 0) return [];
      let sum = 0;
      for (let i = 0; i < row.length; i++) sum += row[i];
      const mean = sum / row.length;
      return row.map((v) => v - mean);
    };

    const centredPrimary = samples.map(centreRow);
    const centredSecondary = secondary
      ? secondary.samples.map((row) => centreRow(row.slice(0, n)))
      : null;

    const spread = Math.max(
      ...centredPrimary.map((row) =>
        row.reduce((mx, v) => Math.max(mx, Math.abs(v)), 0)
      ),
      1
    );
    const offsetFor = (ch: number) => (samples.length - 1 - ch) * spread * 2.4;

    const seriesDefs: uPlot.Series[] = [{}];
    const seriesArrays: number[][] = [];

    if (centredSecondary) {
      ch_names.forEach((name, ch) => {
        const row = centredSecondary[ch] ?? [];
        const padded =
          row.length === n
            ? row
            : Array.from({ length: n }, (_, i) => row[i] ?? 0);
        seriesArrays.push(padded.map((v) => v + offsetFor(ch)));
        seriesDefs.push({
          label: `${name} (${t("rawShort")})`,
          stroke: "rgba(148, 163, 184, 0.45)",
          width: 1,
        });
      });
    }

    ch_names.forEach((name, ch) => {
      seriesArrays.push(centredPrimary[ch].map((v) => v + offsetFor(ch)));
      seriesDefs.push({
        label: name,
        stroke: theme.channels[ch % theme.channels.length],
        width: centredSecondary ? 1.35 : 1,
      });
    });

    const data: uPlot.AlignedData = [times, ...seriesArrays];
    const windowEnd = t0 + n / Math.max(1, sfreq);
    const windowMarkers = (events ?? []).filter(
      (ev) =>
        ARTEFACT_EVENT_TYPES.has(ev.type) && ev.t >= t0 && ev.t <= windowEnd
    );

    const el = containerRef.current;
    plotRef.current?.destroy();
    plotRef.current = new uPlot(
      {
        width: el.clientWidth,
        height: 280,
        scales: { x: { time: false } },
        series: seriesDefs,
        hooks: {
          draw: [
            (u) => {
              if (windowMarkers.length === 0) return;
              const ctx = u.ctx;
              const { top, height } = u.bbox;
              ctx.save();
              for (const ev of windowMarkers) {
                const x = u.valToPos(ev.t, "x", true);
                ctx.strokeStyle =
                  ev.type === "artefact_mark"
                    ? "rgba(251, 191, 36, 0.8)"
                    : "rgba(56, 189, 248, 0.8)";
                ctx.lineWidth = 1.5;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(x, top);
                ctx.lineTo(x, top + height);
                ctx.stroke();
                ctx.setLineDash([]);
                const action =
                  typeof ev.payload?.action === "string"
                    ? ev.payload.action
                    : ev.type;
                ctx.font = "600 10px ui-monospace, monospace";
                ctx.fillStyle = ctx.strokeStyle;
                ctx.fillText(action, x + 3, top + 12);
              }
              ctx.restore();
            },
          ],
        },
        axes: [
          {
            stroke: theme.ink3,
            values: (_u: uPlot, ticks: number[]) =>
              ticks.map((tick) => `${Math.round(tick)} s`),
            grid: { stroke: theme.hairline, width: 1 },
            ticks: { stroke: theme.hairline, width: 1 },
            font: "11px -apple-system, system-ui",
          },
          { show: false },
        ],
        legend: { live: false },
        cursor: { y: false },
      },
      data,
      el
    );
    const ro = new ResizeObserver(() =>
      plotRef.current?.setSize({ width: el.clientWidth, height: 280 })
    );
    ro.observe(el);
    return () => {
      ro.disconnect();
      plotRef.current?.destroy();
    };
  }, [events, primary, secondary, stage, t, theme]);

  const isLoading =
    (needClean && cleanSignal.isLoading) || (needStd && stdSignal.isLoading);
  const isError =
    (needClean && cleanSignal.isError) || (needStd && stdSignal.isError);
  const isFetching =
    (needClean && cleanSignal.isFetching) || (needStd && stdSignal.isFetching);

  const maxStart = Math.max(0, Math.floor(durationS - WINDOW_S));
  const end = Math.min(start + WINDOW_S, Math.round(durationS));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={t("stage")}
          value={stage}
          onChange={setStage}
          options={[
            { value: "clean", label: t("cleaned") },
            { value: "std", label: t("standardized") },
            { value: "overlay", label: t("overlay") },
          ]}
        />
        <div className="flex items-center gap-3">
          <span className="type-caption tabular-nums text-ink-3">
            {/* as text, not numbers: a long recording must not gain separators */}
            {t("range", { start: String(start), end: String(end) })}
          </span>
          <input
            type="range"
            min={0}
            max={maxStart}
            value={start}
            onChange={(e) => setStart(Number(e.target.value))}
            aria-label={t("windowStart")}
            className="w-40 accent-(--accent)"
          />
        </div>
      </div>
      {isLoading && <Skeleton className="h-[280px]" />}
      {isError && <p className="text-[14px] text-ink-3">{t("unavailable")}</p>}
      <div
        ref={containerRef}
        className="transition-opacity duration-(--m-fast)"
        style={{ opacity: isFetching ? 0.6 : 1 }}
      />
    </div>
  );
}
