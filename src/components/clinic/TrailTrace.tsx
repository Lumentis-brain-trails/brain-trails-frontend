"use client";

/**
 * The signal behind a point of the trail: fifteen seconds of the four electrodes, with
 * the chosen second marked. Drawn as lines, so it prints with the map it belongs to.
 */
import { useTranslations } from "next-intl";
import { niceStep } from "@/lib/contours";
import type { SignalPreview } from "@/lib/types";
import styles from "./technicalMap.module.css";

const WIDTH = 900;
const HEIGHT = 190;
const LEFT = 46;
/** Room for the scale bar, beside the signal and not on it. */
const RIGHT = WIDTH - 62;
const BOTTOM = 22;

export function TrailTrace({ data, at }: { data: SignalPreview; at: number }) {
  const t = useTranslations("technicalMap");
  const { samples, sfreq, ch_names, t0 } = data;
  const n = samples[0]?.length ?? 0;
  if (n < 2) return null;
  const seconds = n / sfreq;
  const lane = (HEIGHT - BOTTOM) / Math.max(1, samples.length);
  const x = (s: number) => LEFT + ((s - t0) / seconds) * (RIGHT - LEFT);
  // one scale for the four: a noisy electrode looks noisy next to the others
  const spread = Math.max(
    20,
    ...samples.map((row) => {
      const sorted = row.map(Math.abs).sort((p, q) => p - q);
      return sorted[Math.floor(sorted.length * 0.98)] ?? 0;
    })
  );
  const unit = lane / 2 / spread;
  const bar = niceStep(spread, 1);
  const ticks: number[] = [];
  for (let s = Math.ceil(t0); s <= t0 + seconds; s += 1)
    if (s % 5 === 0) ticks.push(s);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={styles.trace}
      role="img"
      aria-label={t("trace.aria", {
        from: String(Math.round(t0)),
        to: String(Math.round(t0 + seconds)),
      })}
    >
      <rect
        x={x(at)}
        y={0}
        width={(RIGHT - LEFT) / seconds}
        height={HEIGHT - BOTTOM}
        fill="#d5dadd"
        data-testid="second"
      />
      {ticks.map((s) => (
        <g key={s}>
          <line
            x1={x(s)}
            x2={x(s)}
            y1={0}
            y2={HEIGHT - BOTTOM}
            stroke="#dfe4e6"
          />
          <text
            x={x(s)}
            y={HEIGHT - 6}
            className={styles.traceText}
            textAnchor="middle"
          >
            {t("trace.second", { s: String(s) })}
          </text>
        </g>
      ))}
      {samples.map((row, c) => {
        const mid = lane * (c + 0.5);
        const limit = lane * 0.75;
        return (
          <g key={ch_names[c]}>
            <text x={0} y={mid + 4} className={styles.traceText}>
              {ch_names[c]}
            </text>
            <path
              d={row
                .map((v, k) => {
                  const y = Math.max(-limit, Math.min(limit, -v * unit));
                  return `${k === 0 ? "M" : "L"}${x(t0 + k / sfreq).toFixed(1)} ${(mid + y).toFixed(1)}`;
                })
                .join("")}
              fill="none"
              stroke="#22323c"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
      <g>
        <line
          x1={RIGHT + 10}
          x2={RIGHT + 10}
          y1={8}
          y2={8 + bar * unit}
          stroke="#16201e"
          strokeWidth={3}
        />
        <text x={RIGHT + 17} y={20} className={styles.traceText}>
          {t("trace.microvolts", { v: bar })}
        </text>
      </g>
    </svg>
  );
}
