"use client";

/**
 * Live 4-channel EEG oscilloscope (`TP9`, `AF7`, `AF8`, `TP10`) and real-time artefact /
 * preprocessing response panel for `ArtefactCheckTask`.
 *
 * Lets the researcher toggle between:
 * - **Raw**: median-centred raw microvolt stream directly off the headband (showing 50/60 Hz
 *   mains hum, slow movement drift, blinks, eye movements and jaw EMG as recorded);
 * - **Cleaned (1–45 Hz)**: live band-limited signal with drift and mains hum removed;
 * - **Overlay**: raw trace drawn beneath the cleaned trace so you can see in real time
 *   exactly what the filter strips vs what remains.
 *
 * Underneath the four traces, live detector pills show which artefact rules are firing on
 * the trailing 1 s window and how Brain Trails' live and batch pipelines handle each one.
 */

import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef, useState } from "react";
import {
  type LiveArtefactBuffer,
  type LiveArtefactFlag,
  type LiveClassification,
  MONITOR_CHANNELS,
  TRACE_WINDOW_S,
} from "@/lib/protocol/artefactMonitor";

export type TraceMode = "raw" | "cleaned" | "overlay";

const CHANNEL_COLORS = ["#60d8e8", "#f9ba4a", "#a082ee", "#ff9cce"] as const;
const SCALE_UV = 150;

export function ArtefactLiveMonitor({
  bufferRef,
  hasSignal,
  classification,
}: {
  bufferRef: RefObject<LiveArtefactBuffer>;
  hasSignal: boolean;
  classification: LiveClassification | null;
}) {
  const t = useTranslations("kinds.artefactCheck.monitor");
  const [mode, setMode] = useState<TraceMode>("overlay");
  const modeRef = useRef<TraceMode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!hasSignal || typeof requestAnimationFrame !== "function") return;
    let raf = 0;
    const paint = () => {
      const canvas = canvasRef.current;
      if (canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const w = canvas.clientWidth;
          const h = canvas.clientHeight;
          if (
            canvas.width !== Math.round(w * dpr) ||
            canvas.height !== Math.round(h * dpr)
          ) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawOscilloscope(ctx, w, h, bufferRef.current, modeRef.current);
        }
      }
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [bufferRef, hasSignal]);

  if (!hasSignal) return null;

  const activeFlags: LiveArtefactFlag[] = classification?.flags ?? [];

  return (
    <div className="rounded-[var(--radius-card)] border border-white/12 bg-white/[0.03] p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
          <span className="text-[13px] font-medium text-ink">{t("title")}</span>
          <span className="font-mono text-[11px] text-ink-3">
            {t("scaleHint", { uv: SCALE_UV, seconds: TRACE_WINDOW_S })}
          </span>
          {classification?.gyroP95Dps !== null &&
            classification?.gyroP95Dps !== undefined && (
              <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink-2">
                {t("gyroReadout", {
                  dps: classification.gyroP95Dps.toFixed(1),
                })}
              </span>
            )}
        </div>

        <div
          role="group"
          aria-label={t("viewModeLabel")}
          className="inline-flex rounded-lg border border-white/12 bg-black/40 p-0.5 text-[12px]"
        >
          {(["raw", "cleaned", "overlay"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                mode === m
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-ink-3 hover:text-ink-2"
              }`}
            >
              {t(`modes.${m}`)}
            </button>
          ))}
        </div>
      </div>

      {/* 4-channel stacked live EEG canvas + per-channel stats rail */}
      <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#05080f]">
        <canvas
          ref={canvasRef}
          aria-label={t("canvasAria")}
          className="block h-44 w-full"
        />
        <div className="pointer-events-none absolute inset-y-0 left-2 flex flex-col justify-around py-1">
          {MONITOR_CHANNELS.map((ch, idx) => {
            const stat = classification?.channels[idx];
            return (
              <div
                key={ch}
                className="flex items-center gap-2 rounded bg-black/65 px-1.5 py-0.5 backdrop-blur-xs"
              >
                <span
                  className="font-mono text-[11px] font-bold"
                  style={{ color: CHANNEL_COLORS[idx] }}
                >
                  {ch}
                </span>
                {stat && (
                  <span className="font-mono text-[10px] tabular-nums text-ink-3">
                    {mode === "raw"
                      ? t("chRaw", { ptp: stat.rawPtpUv.toFixed(0) })
                      : t("chBand", {
                          ptp: stat.inBandPtpUv.toFixed(0),
                          emg: stat.muscleRmsUv.toFixed(1),
                        })}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live error detector & "how preprocessing handles this" strip */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
        <span className="font-medium text-ink-3">{t("handlingLabel")}</span>
        {activeFlags.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/12 px-2.5 py-0.5 font-medium text-emerald-300">
            {t("cleanPill")}
          </span>
        ) : (
          activeFlags.map((flag) => (
            <span
              key={flag}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${pillTone(flag)}`}
            >
              {t(`flags.${flag}.pill`)}
              <span className="font-normal opacity-85">
                {t(`flags.${flag}.handling`)}
              </span>
            </span>
          ))
        )}
      </div>
    </div>
  );
}

function pillTone(flag: LiveArtefactFlag): string {
  switch (flag) {
    case "blink":
      return "border-sky-400/35 bg-sky-400/15 text-sky-200";
    case "mains_hum":
      return "border-slate-400/30 bg-slate-400/12 text-slate-300";
    case "contact":
      return "border-rose-400/40 bg-rose-400/15 text-rose-200";
    case "motion":
      return "border-violet-400/35 bg-violet-400/15 text-violet-200";
    default:
      return "border-amber-400/35 bg-amber-400/15 text-amber-200";
  }
}

function drawOscilloscope(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  buffer: LiveArtefactBuffer,
  mode: TraceMode
): void {
  ctx.fillStyle = "#05080f";
  ctx.fillRect(0, 0, w, h);

  const laneH = h / 4;
  // Subtle time grid (1 s vertical lines) + channel baselines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  for (let sec = 1; sec < TRACE_WINDOW_S; sec++) {
    const gx = (sec / TRACE_WINDOW_S) * w;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let ch = 0; ch < 4; ch++) {
    const cy = (ch + 0.5) * laneH;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();
  }

  const { rawCentred, cleaned, lastHostMs, ticks } = buffer.readDisplayTraces();
  const maxSamples = Math.max(1, Math.round(buffer.rate * TRACE_WINDOW_S));
  const n = rawCentred[0]?.length ?? 0;
  if (n < 2) return;

  const xOffset = ((maxSamples - n) / maxSamples) * w;
  const xScale = w / maxSamples;
  const yScale = (laneH * 0.42) / SCALE_UV;

  const strokeTrace = (
    samples: Float64Array,
    cy: number,
    color: string,
    lineWidth: number,
    alpha: number
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const x = xOffset + i * xScale;
      const clamped = Math.max(
        -SCALE_UV * 1.15,
        Math.min(SCALE_UV * 1.15, samples[i])
      );
      const y = cy - clamped * yScale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  for (let ch = 0; ch < 4; ch++) {
    const cy = (ch + 0.5) * laneH;
    const color = CHANNEL_COLORS[ch];
    if (mode === "raw") {
      strokeTrace(rawCentred[ch], cy, color, 1.35, 0.92);
    } else if (mode === "cleaned") {
      strokeTrace(cleaned[ch], cy, color, 1.45, 0.95);
    } else {
      // Overlay: translucent raw trace beneath crisp `[1, 45) Hz` cleaned trace
      strokeTrace(rawCentred[ch], cy, "#94a3b8", 1.1, 0.42);
      strokeTrace(cleaned[ch], cy, color, 1.5, 0.96);
    }
  }

  // Vertical stamped marker lines scrolling across the 6-second window
  if (lastHostMs > 0 && ticks.length > 0) {
    const spanMs = TRACE_WINDOW_S * 1000;
    for (const tick of ticks) {
      const ageMs = lastHostMs - tick.hostMs;
      if (ageMs < -100 || ageMs > spanMs) continue;
      const x = w - (ageMs / spanMs) * w;
      ctx.save();
      ctx.strokeStyle =
        tick.edge === "mark"
          ? "rgba(251, 191, 36, 0.85)"
          : tick.edge === "start"
            ? "rgba(56, 189, 248, 0.85)"
            : "rgba(52, 211, 153, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillText(tick.label, Math.min(w - 68, Math.max(64, x + 4)), 12);
      ctx.restore();
    }
  }
}
