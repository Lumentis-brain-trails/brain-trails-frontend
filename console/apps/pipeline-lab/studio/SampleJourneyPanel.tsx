"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Select, cn } from "@/components/ui";
import {
  CATEGORY_TINT,
  COHORT_TINT,
  type CanvasActiveSample,
} from "./PipelineCanvas";
import { STEP_META, describeStepIo, type Step } from "./lib/dag";
import type { LabGraphExperiment, LabSample } from "./lib/types";

export const SAMPLE_PALETTE = [
  "#38bdf8",
  "#34d399",
  "#a78bfa",
  "#f472b6",
  "#fbbf24",
  "#fb7185",
  "#2dd4bf",
  "#818cf8",
  "#f97316",
  "#4ade80",
  "#c084fc",
  "#60a5fa",
] as const;

export type ArchetypeId = "clean_alpha" | "task_theta_blink" | "noisy_jaw";

interface ArchetypeProfile {
  id: ArchetypeId;
  windowId: string;
  person: string;
  colorHex: string;
  bands: [number, number, number, number, number]; // delta, theta, alpha, beta, gamma (log10 uV^2/Hz)
  hasBlink: boolean;
  hasJawEmg: boolean;
  xy: [number, number];
  ball: number;
  ballMass: number;
}

const ARCHETYPES: readonly ArchetypeProfile[] = [
  {
    id: "clean_alpha",
    windowId: "W-SIM01",
    person: "sub-01",
    colorHex: "#38bdf8",
    bands: [0.65, 0.72, 1.48, 0.58, 0.22],
    hasBlink: false,
    hasJawEmg: false,
    xy: [-0.82, 0.44],
    ball: 3,
    ballMass: 28,
  },
  {
    id: "task_theta_blink",
    windowId: "W-SIM02",
    person: "sub-04",
    colorHex: "#a78bfa",
    bands: [0.74, 1.36, 0.68, 1.18, 0.48],
    hasBlink: true,
    hasJawEmg: false,
    xy: [1.05, -0.36],
    ball: 7,
    ballMass: 19,
  },
  {
    id: "noisy_jaw",
    windowId: "W-SIM03",
    person: "sub-07",
    colorHex: "#fbbf24",
    bands: [1.1, 0.85, 0.62, 1.62, 1.78],
    hasBlink: true,
    hasJawEmg: true,
    xy: [2.15, 1.72],
    ball: 11,
    ballMass: 4,
  },
];

/** Build a synthetic design-time `CanvasActiveSample` for any of the 3 EEG archetypes. */
export function buildSimulatedSample(
  steps: readonly Step[],
  experiment: LabGraphExperiment,
  archetypeId: ArchetypeId
): CanvasActiveSample {
  const arch = ARCHETYPES.find((a) => a.id === archetypeId) ?? ARCHETYPES[0]!;
  const condA = experiment.question?.a ?? "baseline";
  const condB = experiment.question?.b ?? "gonogo";
  const label = archetypeId === "clean_alpha" ? condA : condB;

  const stepViews: Record<string, Record<string, unknown>> = {};
  for (const s of steps) {
    if (s.kind === "quality_gate") {
      const rejects = new Set(
        ((s as Record<string, unknown>).reject as string[] | undefined) ?? []
      );
      const blocked =
        arch.hasJawEmg &&
        (rejects.has("muscle_jaw") ||
          rejects.has("muscle_forehead") ||
          rejects.has("motion"));
      stepViews[s.id] = {
        gate: blocked ? "MASKED (muscle_jaw)" : "PASSED",
        named: {
          delta: arch.bands[0],
          theta: arch.bands[1],
          alpha: arch.bands[2],
          beta: arch.bands[3],
          gamma: arch.bands[4],
        },
      };
    } else if (
      s.kind === "encode" ||
      s.kind === "spectral_neuro" ||
      s.kind === "classical" ||
      s.kind === "join"
    ) {
      const model = String(
        (s as Record<string, unknown>).model ?? "band_power"
      );
      if (s.kind === "encode" && model !== "band_power" && model !== "alpha") {
        stepViews[s.id] = {
          dim: 512,
          values: [
            Number((arch.bands[2] * 0.42).toFixed(3)),
            Number((-arch.bands[1] * 0.35).toFixed(3)),
            Number((arch.bands[3] * 0.29).toFixed(3)),
            0.184,
            -0.271,
            0.412,
            -0.095,
            0.331,
          ],
        };
      } else {
        stepViews[s.id] = {
          dim: 20,
          named: {
            delta: arch.bands[0],
            theta: arch.bands[1],
            alpha: arch.bands[2],
            beta: arch.bands[3],
            gamma: arch.bands[4],
          },
          values: arch.bands,
        };
      }
    } else if (s.kind === "reduce") {
      stepViews[s.id] = { xy: arch.xy, dim: 3 };
    } else if (s.kind === "graph") {
      stepViews[s.id] = {
        ball: arch.ball,
        ball_mass: arch.ballMass,
        neighbours: 4,
        distance_over_radius: 0.42,
        xy: arch.xy,
      };
    } else {
      stepViews[s.id] = {
        status: describeStepIo(s).outputPayload.slice(0, 32),
      };
    }
  }

  return {
    id: arch.windowId,
    colorHex: arch.colorHex,
    person: arch.person,
    label,
    steps: stepViews,
  };
}

/** Synthesize a deterministic SVG polyline path for a 4-second EEG window from spectral weights. */
function makeWavePolyline(
  bands: readonly number[],
  opts: {
    cleaned?: boolean;
    hasBlink?: boolean;
    hasJawEmg?: boolean;
    seed?: number;
  }
): string {
  const pts: string[] = [];
  const n = 68;
  const w = 152;
  const h = 42;
  const mid = h / 2;
  const [d, th, al, be, ga] = [
    bands[0] ?? 0.7,
    bands[1] ?? 0.8,
    bands[2] ?? 1.1,
    bands[3] ?? 0.7,
    bands[4] ?? 0.3,
  ];
  const phase = (opts.seed ?? 1) * 0.9;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const x = 4 + u * (w - 8);
    let yVal =
      Math.sin(2 * Math.PI * 2.5 * u + phase) * d * 2.2 +
      Math.sin(2 * Math.PI * 6 * u + phase * 1.3) * th * 2.8 +
      Math.sin(2 * Math.PI * 10.5 * u + phase * 0.7) * al * 4.2 +
      Math.sin(2 * Math.PI * 19 * u + phase * 2.1) * be * 1.9;
    if (!opts.cleaned) {
      // Slow baseline drift before filtering
      yVal += Math.sin(Math.PI * u) * 3.5;
      if (opts.hasBlink && u > 0.34 && u < 0.5) {
        const b = (u - 0.42) / 0.038;
        yVal -= 15.5 * Math.exp(-0.5 * b * b);
      }
      if (opts.hasJawEmg && u > 0.58 && u < 0.88) {
        yVal += Math.sin(2 * Math.PI * 33 * u) * ga * 5.2;
      }
    }
    const y = Math.max(3, Math.min(h - 3, mid - yVal * 0.85));
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

function extractBandTuple(
  view: Record<string, unknown> | undefined,
  fallback: readonly number[]
): [number, number, number, number, number] {
  if (view?.named && typeof view.named === "object") {
    const named = view.named as Record<string, number>;
    const pick = (prefix: string, fb: number) => {
      const hit = Object.entries(named).find(([k]) =>
        k.toLowerCase().startsWith(prefix)
      );
      return typeof hit?.[1] === "number" ? hit[1] : fb;
    };
    return [
      pick("delta", fallback[0] ?? 0.7),
      pick("theta", fallback[1] ?? 0.8),
      pick("alpha", fallback[2] ?? 1.1),
      pick("beta", fallback[3] ?? 0.7),
      pick("gamma", fallback[4] ?? 0.3),
    ];
  }
  if (Array.isArray(view?.values) && view.values.length >= 5) {
    const vals = view.values as number[];
    return [
      vals[0] ?? 0.7,
      vals[1] ?? 0.8,
      vals[2] ?? 1.1,
      vals[3] ?? 0.7,
      vals[4] ?? 0.3,
    ];
  }
  return [
    fallback[0] ?? 0.7,
    fallback[1] ?? 0.8,
    fallback[2] ?? 1.1,
    fallback[3] ?? 0.7,
    fallback[4] ?? 0.3,
  ];
}

/** Mini SVG visualization of the active EEG sample at one specific pipeline step. */
function StepSampleMiniViz({
  step,
  view,
  colorHex,
  baseBands,
  hasBlink,
  hasJawEmg,
}: {
  step: Step | "cohort";
  view: Record<string, unknown> | undefined;
  colorHex: string;
  baseBands: readonly number[];
  hasBlink: boolean;
  hasJawEmg: boolean;
}) {
  if (step === "cohort") {
    const rawPts = makeWavePolyline(baseBands, {
      cleaned: false,
      hasBlink,
      hasJawEmg,
      seed: 1,
    });
    const ch2Pts = makeWavePolyline(baseBands, {
      cleaned: false,
      hasBlink: false,
      hasJawEmg,
      seed: 3,
    });
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 44"
        className="h-11 w-full rounded-lg bg-black/25"
      >
        <polyline
          fill="none"
          stroke={COHORT_TINT}
          strokeOpacity={0.45}
          strokeWidth={1.1}
          points={ch2Pts}
        />
        <polyline
          fill="none"
          stroke={colorHex}
          strokeWidth={1.6}
          points={rawPts}
        />
      </svg>
    );
  }

  if (step.kind === "preprocess") {
    const rawPts = makeWavePolyline(baseBands, {
      cleaned: false,
      hasBlink,
      hasJawEmg,
      seed: 1,
    });
    const cleanPts = makeWavePolyline(baseBands, {
      cleaned: true,
      seed: 1,
    });
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 44"
        className="h-11 w-full rounded-lg bg-black/25"
      >
        <polyline
          fill="none"
          stroke="#94a3b8"
          strokeOpacity={0.45}
          strokeDasharray="3 2"
          strokeWidth={1.1}
          points={rawPts}
        />
        <polyline
          fill="none"
          stroke={colorHex}
          strokeWidth={1.7}
          points={cleanPts}
        />
      </svg>
    );
  }

  if (step.kind === "window" || step.kind === "epoch") {
    const cleanPts = makeWavePolyline(baseBands, { cleaned: true, seed: 2 });
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 44"
        className="h-11 w-full rounded-lg bg-black/25"
      >
        <line
          x1={42}
          y1={4}
          x2={42}
          y2={40}
          stroke="#fbbf24"
          strokeDasharray="2 2"
          strokeWidth={1}
        />
        <line
          x1={118}
          y1={4}
          x2={118}
          y2={40}
          stroke="#fbbf24"
          strokeDasharray="2 2"
          strokeWidth={1}
        />
        <polyline
          fill="none"
          stroke={colorHex}
          strokeWidth={1.6}
          points={cleanPts}
        />
      </svg>
    );
  }

  if (step.kind === "quality_gate") {
    const masked = String(view?.gate ?? "").startsWith("MASKED");
    const cleanPts = makeWavePolyline(baseBands, {
      cleaned: !masked,
      hasJawEmg: masked,
      seed: 2,
    });
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 44"
        className="h-11 w-full rounded-lg bg-black/25"
      >
        <polyline
          fill="none"
          stroke={masked ? "#f59e0b" : "#34d399"}
          strokeOpacity={masked ? 0.45 : 0.95}
          strokeDasharray={masked ? "3 3" : undefined}
          strokeWidth={1.6}
          points={cleanPts}
        />
        <circle cx={144} cy={12} r={5} fill={masked ? "#f59e0b" : "#34d399"} />
      </svg>
    );
  }

  if (
    step.kind === "encode" ||
    step.kind === "spectral_neuro" ||
    step.kind === "classical" ||
    step.kind === "join"
  ) {
    const vals = Array.isArray(view?.values)
      ? (view.values as number[]).slice(0, 12)
      : extractBandTuple(view, baseBands);
    const minV = Math.min(...vals, -0.2);
    const maxV = Math.max(...vals, 1.2);
    const span = Math.max(0.2, maxV - minV);
    const barW = Math.max(6, Math.floor(136 / Math.max(vals.length, 1)) - 3);
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 44"
        className="h-11 w-full rounded-lg bg-black/25"
      >
        {vals.map((v, idx) => {
          const norm = Math.max(0.12, (v - minV) / span);
          const bh = Math.round(norm * 32);
          return (
            <rect
              key={idx}
              x={10 + idx * (barW + 3)}
              y={39 - bh}
              width={barW}
              height={bh}
              rx={2}
              fill={colorHex}
              fillOpacity={0.55 + 0.45 * norm}
            />
          );
        })}
      </svg>
    );
  }

  if (step.kind === "reduce" || step.kind === "graph") {
    const xy = Array.isArray(view?.xy) ? (view.xy as number[]) : [0.2, -0.1];
    const cx = Math.max(20, Math.min(140, 80 + (xy[0] ?? 0) * 22));
    const cy = Math.max(10, Math.min(34, 22 - (xy[1] ?? 0) * 10));
    const isGraph = step.kind === "graph";
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 44"
        className="h-11 w-full rounded-lg bg-black/25"
      >
        <line
          x1={12}
          y1={22}
          x2={148}
          y2={22}
          stroke="#475569"
          strokeWidth={0.7}
        />
        <line
          x1={80}
          y1={5}
          x2={80}
          y2={39}
          stroke="#475569"
          strokeWidth={0.7}
        />
        {isGraph && (
          <>
            <circle
              cx={cx - 18}
              cy={24}
              r={7}
              fill="none"
              stroke="#64748b"
              strokeWidth={1}
            />
            <circle
              cx={cx + 20}
              cy={18}
              r={6}
              fill="none"
              stroke="#64748b"
              strokeWidth={1}
            />
            <circle
              cx={cx}
              cy={cy}
              r={10}
              fill={colorHex}
              fillOpacity={0.2}
              stroke={colorHex}
              strokeWidth={1.3}
            />
          </>
        )}
        <circle cx={cx} cy={cy} r={4} fill={colorHex} />
      </svg>
    );
  }

  // Inferential / Classifier / Dynamics terminal readout visual
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 44"
      className="h-11 w-full rounded-lg bg-black/25"
    >
      <path
        d="M 14 36 C 42 36, 56 10, 80 10 C 104 10, 118 36, 146 36"
        fill="none"
        stroke="#64748b"
        strokeWidth={1.3}
      />
      <line
        x1={98}
        y1={7}
        x2={98}
        y2={38}
        stroke={colorHex}
        strokeWidth={1.8}
      />
      <circle cx={98} cy={15} r={3.5} fill={colorHex} />
    </svg>
  );
}

function summarizeStepValue(
  step: Step,
  view: Record<string, unknown> | undefined
): string {
  if (!view) return describeStepIo(step).outputPayload.slice(0, 34);
  if (typeof view.gate === "string") return view.gate;
  if (typeof view.ball === "number") {
    return `Ball #${view.ball} · mass ${view.ball_mass ?? "?"} · d/r ${view.distance_over_radius ?? "?"}`;
  }
  if (Array.isArray(view.xy)) {
    return `(${(view.xy as number[]).join(", ")}) · ${view.dim ?? 2}D`;
  }
  if (view.named && typeof view.named === "object") {
    const entries = Object.entries(view.named as Record<string, number>).slice(
      0,
      3
    );
    if (entries.length > 0) {
      return entries.map(([k, v]) => `${k.split(":")[0]}=${v}`).join(" · ");
    }
  }
  if (Array.isArray(view.values)) {
    return `${view.dim ?? (view.values as number[]).length}D · [${(
      view.values as number[]
    )
      .slice(0, 3)
      .join(", ")}…]`;
  }
  const pairs = Object.entries(view)
    .filter(([k, v]) => k !== "unit" && v !== null && v !== undefined)
    .slice(0, 2);
  if (pairs.length > 0) {
    return pairs.map(([k, v]) => `${k}=${String(v)}`).join(" · ");
  }
  return describeStepIo(step).outputPayload.slice(0, 34);
}

/**
 * Prominent visual EEG Sample Journey bar & step-by-step transformation strip.
 * Displayed ABOVE the Pipeline Canvas (and on the Figures tab after a run) so researchers
 * can watch real traced cohort windows (`variant.samples`) or interactive simulated EEG
 * windows travel stage-by-stage through every step of the pipeline.
 */
export function SampleJourneyPanel({
  steps,
  experiment,
  setExperiment,
  realSamples,
  activeSampleId,
  onSelectRealSample,
  simulateOpen,
  onToggleSimulate,
  archetype,
  onSelectArchetype,
}: {
  steps: readonly Step[];
  experiment: LabGraphExperiment;
  setExperiment?: (next: LabGraphExperiment) => void;
  realSamples: readonly LabSample[];
  activeSampleId: string | null;
  onSelectRealSample: (id: string) => void;
  simulateOpen: boolean;
  onToggleSimulate?: () => void;
  archetype: ArchetypeId;
  onSelectArchetype?: (id: ArchetypeId) => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.canvas");
  const [shownCount, setShownCount] = useState(4);

  const pickedReal =
    realSamples.find((s) => s.id === activeSampleId) ?? realSamples[0] ?? null;
  const simSample = buildSimulatedSample(steps, experiment, archetype);
  const active: CanvasActiveSample | null = pickedReal
    ? {
        id: pickedReal.id,
        colorHex:
          SAMPLE_PALETTE[pickedReal.colour % SAMPLE_PALETTE.length] ??
          "#38bdf8",
        person: pickedReal.person,
        label: pickedReal.label,
        steps: pickedReal.steps as Record<string, Record<string, unknown>>,
      }
    : simulateOpen
      ? simSample
      : null;

  const archProfile =
    ARCHETYPES.find((a) => a.id === archetype) ?? ARCHETYPES[0]!;
  const firstStepView = active
    ? Object.values(active.steps).find((v) => v?.named || v?.values)
    : undefined;
  const baseBands = extractBandTuple(firstStepView, archProfile.bands);
  const hasBlink = !pickedReal && archProfile.hasBlink;
  const hasJawEmg = !pickedReal && archProfile.hasJawEmg;

  return (
    <div
      data-testid="sample-journey-panel"
      className="mt-2.5 rounded-2xl border border-[var(--trail-b)]/30 bg-surface/85 p-3 text-[12px] shadow-xs backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{
              background: active ? active.colorHex : "var(--trail-b)",
            }}
          />
          <span className="font-semibold text-ink">
            {t("sampleTrace.title")}
          </span>
          <span className="text-ink-3">
            {realSamples.length > 0
              ? t("sampleTrace.liveSub", { n: realSamples.length })
              : t("sampleTrace.designSub", {
                  n: experiment.trace?.pool ?? 8,
                })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {realSamples.length === 0 && onToggleSimulate && (
            <button
              type="button"
              onClick={onToggleSimulate}
              className={cn(
                "rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-all",
                simulateOpen
                  ? "border-[var(--trail-b)] bg-[var(--trail-b)]/18 text-ink shadow-xs"
                  : "border-[var(--trail-b)]/45 bg-[var(--trail-b)]/10 text-ink hover:bg-[var(--trail-b)]/18"
              )}
            >
              {simulateOpen
                ? t("sampleTrace.stopPreview")
                : t("sampleTrace.previewButton")}
            </button>
          )}
          {setExperiment && (
            <>
              <Select
                aria-label={t("sampleTrace.poolAria")}
                className="h-7 w-32 text-[11.5px]"
                value={String(experiment.trace?.pool ?? 8)}
                onChange={(e) =>
                  setExperiment({
                    ...experiment,
                    trace: {
                      pool: Number(e.target.value) || 8,
                      seed: experiment.trace?.seed ?? 0,
                      ids: experiment.trace?.ids ?? [],
                    },
                  })
                }
              >
                <option value="8">{t("sampleTrace.poolN", { n: 8 })}</option>
                <option value="16">{t("sampleTrace.poolN", { n: 16 })}</option>
                <option value="24">{t("sampleTrace.poolN", { n: 24 })}</option>
              </Select>
              <button
                type="button"
                onClick={() =>
                  setExperiment({
                    ...experiment,
                    trace: {
                      pool: experiment.trace?.pool ?? 8,
                      seed: ((experiment.trace?.seed ?? 0) + 137) % 100000,
                      ids: [],
                    },
                  })
                }
                className="rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-[11.5px] text-ink-2 hover:text-ink"
              >
                {t("sampleTrace.shuffleSeed")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Real Traced Cohort Samples Selector (shown automatically after Run!) */}
      {realSamples.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {realSamples.slice(0, shownCount).map((s) => {
            const col =
              SAMPLE_PALETTE[s.colour % SAMPLE_PALETTE.length] ?? "#38bdf8";
            const isSel = pickedReal?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectRealSample(s.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11.5px] transition-all",
                  isSel
                    ? "border-ink/60 bg-surface-3 text-ink shadow-xs"
                    : "border-hairline bg-surface text-ink-2 hover:text-ink"
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: col }}
                />
                <span>{`${s.id} · ${s.person.slice(0, 6)} · ${s.label ?? "—"}`}</span>
              </button>
            );
          })}
          {shownCount < realSamples.length && (
            <button
              type="button"
              onClick={() => setShownCount((c) => c + 1)}
              className="rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-[11.5px] text-ink-2 hover:text-ink"
            >
              {t("sampleTrace.drawAnother")}
            </button>
          )}
        </div>
      )}

      {/* Design-Time Archetype Switcher when previewing before a Run */}
      {realSamples.length === 0 && simulateOpen && onSelectArchetype && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {ARCHETYPES.map((arch) => {
            const isSel = archetype === arch.id;
            return (
              <button
                key={arch.id}
                type="button"
                onClick={() => onSelectArchetype(arch.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] transition-all",
                  isSel
                    ? "border-ink/60 bg-surface-3 font-medium text-ink shadow-xs"
                    : "border-hairline bg-surface text-ink-2 hover:text-ink"
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: arch.colorHex }}
                />
                <span>{t(`sampleTrace.archetypes.${arch.id}`)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Visual Step-by-Step EEG Sample Transformation Strip */}
      {active && steps.length > 0 && (
        <div
          data-testid="sample-journey-strip"
          className="mt-3 flex items-stretch gap-2 overflow-x-auto pb-1"
        >
          {/* Stage 0: Cohort Raw / Source Window */}
          <div className="flex w-44 shrink-0 flex-col justify-between rounded-xl border border-hairline bg-surface-2/75 p-2.5">
            <div className="flex items-center justify-between gap-1">
              <span
                className="text-[9.5px] font-bold tracking-wider uppercase"
                style={{ color: COHORT_TINT }}
              >
                {t("dataNode.eyebrow")}
              </span>
              <span className="font-mono text-[10px] text-ink-2">
                {active.id}
              </span>
            </div>
            <div className="my-1.5">
              <StepSampleMiniViz
                step="cohort"
                view={undefined}
                colorHex={active.colorHex}
                baseBands={baseBands}
                hasBlink={hasBlink}
                hasJawEmg={hasJawEmg}
              />
            </div>
            <div className="truncate font-mono text-[10px] text-ink-2">
              {`${active.person.slice(0, 8)} · ${active.label ?? "—"}`}
            </div>
          </div>

          {steps.map((step, idx) => {
            const meta = STEP_META[step.kind];
            const tint = CATEGORY_TINT[meta.category];
            const view = active.steps[step.id];
            return (
              <div key={step.id} className="flex shrink-0 items-center gap-2">
                <span aria-hidden="true" className="text-ink-3">
                  →
                </span>
                <div className="flex w-44 shrink-0 flex-col justify-between rounded-xl border border-hairline bg-surface-2/75 p-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="truncate text-[9.5px] font-bold tracking-wider uppercase"
                      style={{ color: tint }}
                    >
                      {`${String(idx + 1).padStart(2, "0")} · ${t(`stepNames.${step.kind}`)}`}
                    </span>
                  </div>
                  <div className="my-1.5">
                    <StepSampleMiniViz
                      step={step}
                      view={view}
                      colorHex={active.colorHex}
                      baseBands={baseBands}
                      hasBlink={hasBlink}
                      hasJawEmg={hasJawEmg}
                    />
                  </div>
                  <div className="truncate font-mono text-[10px] text-ink-2">
                    {summarizeStepValue(step, view)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
