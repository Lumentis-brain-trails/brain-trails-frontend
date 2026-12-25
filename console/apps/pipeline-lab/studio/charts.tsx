"use client";

/**
 * The studio's SVG figures. Every number they draw comes from `./lib/charts`;
 * these components only place it. Each takes a ref to its root `<svg>` so `FigureCard`
 * can export it as a standalone vector file.
 */
import {
  boxStats,
  divergingColor,
  extent,
  kernelDensity,
  linearScale,
  bowedArrow,
  linePath,
  logScale,
  MUSE_POSITIONS,
  niceTicks,
  pairedPersonMeans,
  ribbonPath,
  sequentialColor,
  type ConnectivityMatrix,
  type ErpWave,
  type PercolationCurve,
  type PsdCurve,
  type Topography,
  type TravelCurve,
} from "./lib/charts";
import type { LabGroupGraph } from "@console/lib/client";
import type { LabStateGraph } from "./lib/types";

type SvgRef = React.RefObject<SVGSVGElement | null>;

const PALETTE = [
  "#38bdf8",
  "#f472b6",
  "#34d399",
  "#fbbf24",
  "#a78bfa",
  "#fb7185",
];
const INK = "#cbd5e1";
const MUTED = "#64748b";
const GRID = "rgba(148,163,184,0.15)";

/** Y axis gridlines with tick labels at nice values. */
function YAxis({
  ticks,
  sy,
  x0,
  x1,
  format = (v: number) => String(v),
}: {
  ticks: number[];
  sy: (v: number) => number;
  x0: number;
  x1: number;
  format?: (v: number) => string;
}) {
  return (
    <g>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={x0} x2={x1} y1={sy(v)} y2={sy(v)} stroke={GRID} />
          <text
            x={x0 - 6}
            y={sy(v) + 4}
            fill={MUTED}
            fontSize={11}
            textAnchor="end"
          >
            {format(v)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Legend row of coloured swatches. */
function Legend({ items, x, y }: { items: string[]; x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      {items.map((label, i) => (
        <g key={label} transform={`translate(${i * 120},0)`}>
          <rect
            width={10}
            height={10}
            rx={2}
            fill={PALETTE[i % PALETTE.length]}
          />
          <text x={15} y={9} fill={INK} fontSize={11}>
            {label}
          </text>
        </g>
      ))}
    </g>
  );
}

/**
 * Raincloud: per label a half-violin (kernel density), a box (quartiles, median), and the
 * jittered unit points; when two labels are compared, each person's mean is joined across
 * them and the significance stars of the test sit above the pair.
 */
export function Raincloud({
  svgRef,
  groups,
  measure,
  pair,
  stars,
}: {
  svgRef: SvgRef;
  groups: { label: string; values: number[]; persons: string[] }[];
  measure: string;
  pair?: [string, string];
  stars?: string;
}) {
  const W = 720;
  const H = 380;
  const m = { l: 64, r: 20, t: 36, b: 44 };
  const all = groups.flatMap((g) => g.values);
  const [lo, hi] = extent(all);
  const pad = (hi - lo) * 0.08 || 1;
  const sy = linearScale([lo - pad, hi + pad], [H - m.b, m.t]);
  const band = (W - m.l - m.r) / Math.max(1, groups.length);
  const cx = (i: number) => m.l + band * (i + 0.5);
  const half = Math.min(60, band * 0.35);
  const paired = pair ? pairedPersonMeans(groups, pair[0], pair[1]) : [];
  const ia = pair ? groups.findIndex((g) => g.label === pair[0]) : -1;
  const ib = pair ? groups.findIndex((g) => g.label === pair[1]) : -1;

  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={measure}
    >
      <YAxis
        ticks={niceTicks(lo - pad, hi + pad, 6)}
        sy={sy}
        x0={m.l}
        x1={W - m.r}
        format={(v) => v.toPrecision(3)}
      />
      <text
        x={14}
        y={H / 2}
        fill={INK}
        fontSize={12}
        transform={`rotate(-90 14 ${H / 2})`}
        textAnchor="middle"
      >
        {measure}
      </text>
      {ia >= 0 &&
        ib >= 0 &&
        paired.map((p) => (
          <line
            key={p.person}
            x1={cx(ia) + 4}
            x2={cx(ib) + 4}
            y1={sy(p.a)}
            y2={sy(p.b)}
            stroke="rgba(203,213,225,0.25)"
          />
        ))}
      {groups.map((g, i) => {
        const color = PALETTE[i % PALETTE.length];
        const density = kernelDensity(g.values);
        const stats = boxStats(g.values);
        const x = cx(i);
        const violin = density.length
          ? `M${x},${sy(density[0].x)}` +
            density
              .map(
                (d) =>
                  `L${(x - 8 - d.density * half).toFixed(2)},${sy(d.x).toFixed(2)}`
              )
              .join("") +
            `L${x - 8},${sy(density[density.length - 1].x)}Z`
          : "";
        return (
          <g key={g.label}>
            {violin && (
              <path d={violin} fill={color} fillOpacity={0.35} stroke={color} />
            )}
            {stats && (
              <g>
                <line
                  x1={x}
                  x2={x}
                  y1={sy(stats.min)}
                  y2={sy(stats.max)}
                  stroke={color}
                />
                <rect
                  x={x - 5}
                  width={10}
                  y={sy(stats.q3)}
                  height={Math.max(1, sy(stats.q1) - sy(stats.q3))}
                  fill="#0f172a"
                  stroke={color}
                />
                <line
                  x1={x - 5}
                  x2={x + 5}
                  y1={sy(stats.median)}
                  y2={sy(stats.median)}
                  stroke="#fff"
                  strokeWidth={2}
                />
              </g>
            )}
            {g.values.map((v, k) => (
              <circle
                key={k}
                cx={x + 14 + ((k * 7919) % 23)}
                cy={sy(v)}
                r={2.6}
                fill={color}
                fillOpacity={0.8}
              />
            ))}
            <text
              x={x}
              y={H - m.b + 18}
              fill={INK}
              fontSize={12}
              textAnchor="middle"
            >
              {g.label}
            </text>
            <text
              x={x}
              y={H - m.b + 32}
              fill={MUTED}
              fontSize={10}
              textAnchor="middle"
            >
              {`n = ${g.values.length}`}
            </text>
          </g>
        );
      })}
      {ia >= 0 && ib >= 0 && stars && (
        <g>
          <line
            x1={cx(ia)}
            x2={cx(ib)}
            y1={m.t - 8}
            y2={m.t - 8}
            stroke={INK}
          />
          <text
            x={(cx(ia) + cx(ib)) / 2}
            y={m.t - 12}
            fill={INK}
            fontSize={14}
            textAnchor="middle"
          >
            {stars}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * Four-electrode Muse scalp map per label: the head outline, nose up, each electrode a
 * disc coloured by its band power on a scale shared across labels.
 */
export function TopographyRow({
  svgRef,
  maps,
  band,
}: {
  svgRef: SvgRef;
  maps: Topography[];
  band: string;
}) {
  const R = 70;
  const cell = 2 * R + 40;
  const W = Math.max(cell, maps.length * cell);
  const H = 2 * R + 70;
  const values = maps.flatMap((m) => m.bands[band] ?? []);
  const [lo, hi] = extent(values);
  const norm = linearScale([lo, hi], [0, 1]);
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={band}
    >
      {maps.map((map, i) => {
        const cx = i * cell + cell / 2;
        const cy = R + 24;
        return (
          <g key={map.label}>
            <circle
              cx={cx}
              cy={cy}
              r={R}
              fill="none"
              stroke={INK}
              strokeWidth={1.5}
            />
            <path
              d={`M${cx - 10},${cy - R + 2}L${cx},${cy - R - 12}L${cx + 10},${cy - R + 2}`}
              fill="none"
              stroke={INK}
              strokeWidth={1.5}
            />
            {map.channels.map((ch, k) => {
              const pos = MUSE_POSITIONS[ch];
              const v = map.bands[band]?.[k];
              if (!pos || v === undefined) return null;
              return (
                <g key={ch}>
                  <circle
                    cx={cx + pos.x * R}
                    cy={cy + pos.y * R}
                    r={17}
                    fill={sequentialColor(norm(v))}
                    stroke="#0f172a"
                  />
                  <text
                    x={cx + pos.x * R}
                    y={cy + pos.y * R + 30}
                    fill={MUTED}
                    fontSize={10}
                    textAnchor="middle"
                  >
                    {ch}
                  </text>
                  <text
                    x={cx + pos.x * R}
                    y={cy + pos.y * R + 4}
                    fill={norm(v) > 0.45 ? "#0f172a" : "#f1f5f9"}
                    fontSize={10}
                    fontWeight={600}
                    textAnchor="middle"
                  >
                    {v.toFixed(2)}
                  </text>
                </g>
              );
            })}
            <text x={cx} y={H - 8} fill={INK} fontSize={12} textAnchor="middle">
              {map.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Welch PSD per label (log power, ±1 SEM ribbon) with the aperiodic 1/f fit dashed. */
export function PsdChart({
  svgRef,
  curves,
  xLabel,
  yLabel,
}: {
  svgRef: SvgRef;
  curves: PsdCurve[];
  xLabel: string;
  yLabel: string;
}) {
  const W = 720;
  const H = 380;
  const m = { l: 64, r: 20, t: 36, b: 44 };
  const xs = curves.flatMap((c) => c.freqs_hz);
  const ys = curves.flatMap((c) => [
    ...c.log_power_mean.map((v, i) => v + (c.log_power_sem[i] ?? 0)),
    ...c.log_power_mean.map((v, i) => v - (c.log_power_sem[i] ?? 0)),
  ]);
  const [x0, x1] = extent(xs);
  const [y0, y1] = extent(ys);
  const sx = linearScale([x0, x1], [m.l, W - m.r]);
  const sy = linearScale([y0, y1], [H - m.b, m.t]);
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={yLabel}
    >
      <YAxis ticks={niceTicks(y0, y1, 6)} sy={sy} x0={m.l} x1={W - m.r} />
      {niceTicks(x0, x1, 8).map((v) => (
        <text
          key={v}
          x={sx(v)}
          y={H - m.b + 16}
          fill={MUTED}
          fontSize={11}
          textAnchor="middle"
        >
          {v}
        </text>
      ))}
      <text
        x={(m.l + W - m.r) / 2}
        y={H - 6}
        fill={INK}
        fontSize={12}
        textAnchor="middle"
      >
        {xLabel}
      </text>
      <text
        x={14}
        y={H / 2}
        fill={INK}
        fontSize={12}
        transform={`rotate(-90 14 ${H / 2})`}
        textAnchor="middle"
      >
        {yLabel}
      </text>
      {curves.map((c, i) => {
        const color = PALETTE[i % PALETTE.length];
        const lo = c.log_power_mean.map(
          (v, k) => v - (c.log_power_sem[k] ?? 0)
        );
        const hi = c.log_power_mean.map(
          (v, k) => v + (c.log_power_sem[k] ?? 0)
        );
        return (
          <g key={c.label}>
            <path
              d={ribbonPath(c.freqs_hz, lo, hi, sx, sy)}
              fill={color}
              fillOpacity={0.18}
            />
            <path
              d={linePath(c.freqs_hz, c.log_power_mean, sx, sy)}
              fill="none"
              stroke={color}
              strokeWidth={2}
            />
            {c.aperiodic_fit && (
              <path
                d={linePath(c.freqs_hz, c.aperiodic_fit, sx, sy)}
                fill="none"
                stroke={color}
                strokeDasharray="5 4"
                strokeWidth={1.3}
              />
            )}
          </g>
        );
      })}
      <Legend items={curves.map((c) => c.label)} x={m.l} y={12} />
    </svg>
  );
}

/** Channel × channel connectivity matrix as a heatmap (0..1 metrics, diagonal blanked). */
export function ConnectivityHeatmap({
  svgRef,
  matrix,
}: {
  svgRef: SvgRef;
  matrix: ConnectivityMatrix;
}) {
  const n = matrix.channels.length;
  const cell = 56;
  const off = 60;
  const W = off + n * cell + 20;
  const H = off + n * cell + 20;
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${matrix.metric} ${matrix.band}`}
    >
      {matrix.channels.map((ch, i) => (
        <g key={ch}>
          <text
            x={off - 8}
            y={off + i * cell + cell / 2 + 4}
            fill={INK}
            fontSize={11}
            textAnchor="end"
          >
            {ch}
          </text>
          <text
            x={off + i * cell + cell / 2}
            y={off - 10}
            fill={INK}
            fontSize={11}
            textAnchor="middle"
          >
            {ch}
          </text>
        </g>
      ))}
      {matrix.matrix.map((row, i) =>
        row.map((v, j) => (
          <g key={`${i}-${j}`}>
            <rect
              x={off + j * cell}
              y={off + i * cell}
              width={cell - 2}
              height={cell - 2}
              rx={4}
              fill={i === j ? "#1e293b" : sequentialColor(v)}
            />
            {i !== j && (
              <text
                x={off + j * cell + cell / 2 - 1}
                y={off + i * cell + cell / 2 + 3}
                fill={v > 0.6 ? "#0f172a" : "#e2e8f0"}
                fontSize={11}
                textAnchor="middle"
              >
                {v.toFixed(2)}
              </text>
            )}
          </g>
        ))
      )}
    </svg>
  );
}

/**
 * Grand-average ERP of one channel per label (±1 SEM), stimulus onset at 0 ms, the
 * component's latency window shaded and negative up as ERP convention has it.
 */
export function ErpChart({
  svgRef,
  waves,
  channel,
  xLabel,
  yLabel,
}: {
  svgRef: SvgRef;
  waves: ErpWave[];
  channel: string;
  xLabel: string;
  yLabel: string;
}) {
  const W = 720;
  const H = 360;
  const m = { l: 64, r: 20, t: 36, b: 44 };
  const pick = (w: ErpWave) => w.channels.indexOf(channel);
  const series = waves
    .map((w) => ({ w, k: pick(w) }))
    .filter(({ k }) => k >= 0);
  const xs = series.flatMap(({ w }) => w.times_ms);
  const ys = series.flatMap(({ w, k }) =>
    (w.mean_uv[k] ?? [])
      .map((v, i) => [v - (w.sem_uv[k]?.[i] ?? 0), v + (w.sem_uv[k]?.[i] ?? 0)])
      .flat()
  );
  const [x0, x1] = extent(xs);
  const [y0, y1] = extent(ys);
  const sx = linearScale([x0, x1], [m.l, W - m.r]);
  // Negative up.
  const sy = linearScale([y0, y1], [m.t, H - m.b]);
  const win = series[0]?.w.window_ms;
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={channel}
    >
      {win && (
        <rect
          x={sx(win[0])}
          width={Math.max(0, sx(win[1]) - sx(win[0]))}
          y={m.t}
          height={H - m.t - m.b}
          fill="rgba(251,191,36,0.08)"
        />
      )}
      {x0 < 0 && (
        <rect
          x={m.l}
          width={sx(0) - m.l}
          y={m.t}
          height={H - m.t - m.b}
          fill="rgba(148,163,184,0.06)"
        />
      )}
      <YAxis ticks={niceTicks(y0, y1, 6)} sy={sy} x0={m.l} x1={W - m.r} />
      {x0 <= 0 && x1 >= 0 && (
        <line
          x1={sx(0)}
          x2={sx(0)}
          y1={m.t}
          y2={H - m.b}
          stroke={INK}
          strokeDasharray="3 3"
        />
      )}
      {niceTicks(x0, x1, 8).map((v) => (
        <text
          key={v}
          x={sx(v)}
          y={H - m.b + 16}
          fill={MUTED}
          fontSize={11}
          textAnchor="middle"
        >
          {v}
        </text>
      ))}
      <text
        x={(m.l + W - m.r) / 2}
        y={H - 6}
        fill={INK}
        fontSize={12}
        textAnchor="middle"
      >
        {xLabel}
      </text>
      <text
        x={14}
        y={H / 2}
        fill={INK}
        fontSize={12}
        transform={`rotate(-90 14 ${H / 2})`}
        textAnchor="middle"
      >
        {yLabel}
      </text>
      {series.map(({ w, k }, i) => {
        const color = PALETTE[i % PALETTE.length];
        const mean = w.mean_uv[k] ?? [];
        const sem = w.sem_uv[k] ?? [];
        return (
          <g key={w.label}>
            <path
              d={ribbonPath(
                w.times_ms,
                mean.map((v, j) => v - (sem[j] ?? 0)),
                mean.map((v, j) => v + (sem[j] ?? 0)),
                sx,
                sy
              )}
              fill={color}
              fillOpacity={0.18}
            />
            <path
              d={linePath(w.times_ms, mean, sx, sy)}
              fill="none"
              stroke={color}
              strokeWidth={2}
            />
          </g>
        );
      })}
      <Legend items={series.map(({ w }) => w.label)} x={m.l} y={12} />
    </svg>
  );
}

/** Horizontal bars of a signed effect per measure (e.g. Hedges' g), coloured by sign. */
export function EffectBars({
  svgRef,
  rows,
}: {
  svgRef: SvgRef;
  rows: { name: string; value: number; stars: string }[];
}) {
  const W = 720;
  const rowH = 26;
  const m = { l: 220, r: 60, t: 16, b: 16 };
  const H = m.t + m.b + rows.length * rowH;
  const lim = Math.max(0.1, ...rows.map((r) => Math.abs(r.value)));
  const sx = linearScale([-lim, lim], [m.l, W - m.r]);
  return (
    <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img">
      <line x1={sx(0)} x2={sx(0)} y1={m.t} y2={H - m.b} stroke={MUTED} />
      {rows.map((r, i) => (
        <g key={r.name} transform={`translate(0,${m.t + i * rowH})`}>
          <text
            x={m.l - 8}
            y={rowH / 2 + 4}
            fill={INK}
            fontSize={11}
            textAnchor="end"
          >
            {r.name}
          </text>
          <rect
            x={Math.min(sx(0), sx(r.value))}
            width={Math.abs(sx(r.value) - sx(0))}
            y={5}
            height={rowH - 10}
            rx={3}
            fill={divergingColor(r.value / lim)}
          />
          <text x={W - m.r + 6} y={rowH / 2 + 4} fill={INK} fontSize={11}>
            {`${r.value.toFixed(2)} ${r.stars}`}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** X axis tick labels at the given values, with the axis title under them. */
function XAxis({
  ticks,
  sx,
  y,
  label,
  mid,
  format = (v: number) => String(v),
}: {
  ticks: number[];
  sx: (v: number) => number;
  y: number;
  label: string;
  mid: number;
  format?: (v: number) => string;
}) {
  return (
    <g>
      {ticks.map((v) => (
        <text
          key={v}
          x={sx(v)}
          y={y + 16}
          fill={MUTED}
          fontSize={11}
          textAnchor="middle"
        >
          {format(v)}
        </text>
      ))}
      <text x={mid} y={y + 36} fill={INK} fontSize={12} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

function YTitle({ label, h }: { label: string; h: number }) {
  return (
    <text
      x={14}
      y={h / 2}
      fill={INK}
      fontSize={12}
      transform={`rotate(-90 14 ${h / 2})`}
      textAnchor="middle"
    >
      {label}
    </text>
  );
}

const fmt = (v: number) =>
  Math.abs(v) >= 100
    ? v.toFixed(0)
    : Math.abs(v) >= 1
      ? v.toFixed(1)
      : v.toPrecision(2);

/**
 * The travel curve of `dynamic_states`: the median distance the walk covers against the
 * time it has, both on log axes, one line per step. The lag's point (the `travel`
 * start's ball radius) is ringed.
 */
export function TravelChart({
  svgRef,
  curves,
  xLabel,
  yLabel,
  lagLabel,
}: {
  svgRef: SvgRef;
  curves: TravelCurve[];
  xLabel: string;
  yLabel: string;
  lagLabel: string;
}) {
  const W = 560;
  const H = 320;
  const m = { l: 64, r: 24, t: 34, b: 52 };
  const xs = curves.flatMap((c) => c.points.map((p) => p.seconds));
  const ys = curves
    .flatMap((c) => c.points.map((p) => p.distance))
    .filter((v) => v > 0);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys) * 0.8;
  const y1 = Math.max(...ys) * 1.25;
  const sx = logScale([x0, x1], [m.l, W - m.r]);
  const sy = logScale([y0, y1], [H - m.b, m.t]);
  const yTicks = [y0 / 0.8, Math.sqrt((y0 / 0.8) * (y1 / 1.25)), y1 / 1.25];
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={yLabel}
    >
      <YAxis ticks={yTicks} sy={sy} x0={m.l} x1={W - m.r} format={fmt} />
      <XAxis
        ticks={[...new Set(xs)].sort((a, b) => a - b)}
        sx={sx}
        y={H - m.b}
        label={xLabel}
        mid={(m.l + W - m.r) / 2}
      />
      <YTitle label={yLabel} h={H} />
      {curves.map((c, i) => {
        const color = PALETTE[i % PALETTE.length];
        const d = c.points
          .map((p, k) => `${k ? "L" : "M"} ${sx(p.seconds)} ${sy(p.distance)}`)
          .join(" ");
        return (
          <g key={c.step}>
            <path d={d} fill="none" stroke={color} strokeWidth={2} />
            {c.points.map((p) => (
              <g key={p.seconds}>
                <circle
                  cx={sx(p.seconds)}
                  cy={sy(p.distance)}
                  r={4}
                  fill={color}
                />
                {p.seconds === c.lag && (
                  <>
                    <circle
                      cx={sx(p.seconds)}
                      cy={sy(p.distance)}
                      r={8}
                      fill="none"
                      stroke={color}
                      strokeWidth={1.5}
                    />
                    <text
                      x={sx(p.seconds) + 10}
                      y={sy(p.distance) + 16}
                      fill={color}
                      fontSize={11}
                    >
                      {lagLabel}
                    </text>
                  </>
                )}
              </g>
            ))}
          </g>
        );
      })}
      <Legend items={curves.map((c) => c.step)} x={m.l} y={10} />
    </svg>
  );
}

/**
 * A percolation curve: the share of windows in the largest piece of the CkNN graph
 * against delta (log axis), with every link (solid) and without the links between
 * windows that share samples (dashed); the readings the backend names are marked.
 */
export function PercolationChart({
  svgRef,
  curve,
  xLabel,
  yLabel,
  allLabel,
  apartLabel,
}: {
  svgRef: SvgRef;
  curve: PercolationCurve;
  xLabel: string;
  yLabel: string;
  allLabel: string;
  apartLabel: string;
}) {
  const W = 640;
  const H = 320;
  const m = { l: 56, r: 24, t: 34, b: 52 };
  const deltas = curve.curve.map((r) => r[0]);
  const sx = logScale([deltas[0], deltas[deltas.length - 1]], [m.l, W - m.r]);
  const sy = linearScale([0, 1], [H - m.b, m.t]);
  const line = (col: 1 | 2) =>
    curve.curve
      .map((r, k) => `${k ? "L" : "M"} ${sx(r[0])} ${sy(r[col])}`)
      .join(" ");
  const lo = Math.ceil(Math.log10(deltas[0]) * 2) / 2;
  const hi = Math.floor(Math.log10(deltas[deltas.length - 1]) * 2) / 2;
  const xTicks: number[] = [];
  for (let e = lo; e <= hi + 1e-9; e += 0.5)
    xTicks.push(Number((10 ** e).toPrecision(2)));
  const marks = Object.entries(curve.marks).filter(
    (e): e is [string, number] =>
      typeof e[1] === "number" &&
      e[1] >= deltas[0] &&
      e[1] <= deltas[deltas.length - 1]
  );
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={yLabel}
    >
      <YAxis
        ticks={[0, 0.25, 0.5, 0.75, 1]}
        sy={sy}
        x0={m.l}
        x1={W - m.r}
        format={(v) => `${Math.round(v * 100)}%`}
      />
      <XAxis
        ticks={xTicks}
        sx={sx}
        y={H - m.b}
        label={xLabel}
        mid={(m.l + W - m.r) / 2}
        format={fmt}
      />
      <YTitle label={yLabel} h={H} />
      {marks.map(([name, d], i) => (
        <g key={name}>
          <line
            x1={sx(d)}
            x2={sx(d)}
            y1={m.t}
            y2={H - m.b}
            stroke={PALETTE[(i + 2) % PALETTE.length]}
            strokeDasharray="3 3"
            strokeOpacity={0.8}
          />
          <text
            x={sx(d) + 3}
            y={m.t + 10 + 12 * (i % 4)}
            fill={PALETTE[(i + 2) % PALETTE.length]}
            fontSize={10}
          >
            {name}
          </text>
        </g>
      ))}
      <path d={line(1)} fill="none" stroke={PALETTE[0]} strokeWidth={2} />
      <path
        d={line(2)}
        fill="none"
        stroke={PALETTE[1]}
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      <Legend items={[allLabel, apartLabel]} x={m.l} y={10} />
    </svg>
  );
}

/**
 * A group's Ball Mapper cover as the backend laid it out: balls sized by their windows,
 * coloured by the label most of their windows carry, joined where they share windows.
 */
export function CoverGraphChart({
  svgRef,
  graph,
  label,
}: {
  svgRef: SvgRef;
  graph: LabGroupGraph;
  label: string;
}) {
  const W = 640;
  const H = 420;
  const pad = 24;
  const sx = linearScale(extent(graph.x), [pad, W - pad]);
  const sy = linearScale(extent(graph.y), [H - pad, pad]);
  const maxMass = Math.max(1, ...graph.mass);
  const labels = [
    ...new Set(graph.labels.flatMap((l) => Object.keys(l ?? {}))),
  ].sort();
  const colourOf = (i: number) => {
    const counts = graph.labels[i] ?? {};
    let best = "";
    let n = -1;
    for (const [k, v] of Object.entries(counts))
      if (v > n) {
        best = k;
        n = v;
      }
    const at = labels.indexOf(best);
    return at < 0 ? MUTED : PALETTE[at % PALETTE.length];
  };
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H + 24}
      viewBox={`0 0 ${W} ${H + 24}`}
      role="img"
      aria-label={label}
    >
      {graph.edges.map(([a, b], i) => (
        <line
          key={i}
          x1={sx(graph.x[a])}
          y1={sy(graph.y[a])}
          x2={sx(graph.x[b])}
          y2={sy(graph.y[b])}
          stroke={MUTED}
          strokeOpacity={0.5}
        />
      ))}
      {graph.x.map((_, i) => (
        <circle
          key={i}
          cx={sx(graph.x[i])}
          cy={sy(graph.y[i])}
          r={3 + 9 * Math.sqrt(graph.mass[i] / maxMass)}
          fill={colourOf(i)}
          fillOpacity={0.8}
        />
      ))}
      <Legend items={labels.slice(0, 5)} x={pad} y={H + 6} />
    </svg>
  );
}

/**
 * The graph between `dynamic_states`'s states: a circle per state (area by its share of
 * the windows, labelled with its id and mean stay), an arrow per departure route (width
 * by `P(target | leaving source)`), a second ring on the states whose exits keep memory
 * of the states before (order 2 or 3).
 */
export function StateGraphChart({
  svgRef,
  graph,
  label,
  dwellLabel,
}: {
  svgRef: SvgRef;
  graph: LabStateGraph;
  label: string;
  /** Formats a state's label from its id and mean stay in seconds (null: never left). */
  dwellLabel: (id: number, dwell: number | null) => string;
}) {
  const W = 640;
  const H = 480;
  const pad = 48;
  const sx = linearScale([-1, 1], [pad, W - pad]);
  const sy = linearScale([-1, 1], [H - pad, pad]);
  const maxShare = Math.max(1e-9, ...graph.states.map((s) => s.share));
  const radius = (share: number) => 6 + 22 * Math.sqrt(share / maxShare);
  const at = new Map(
    graph.states.map((s) => [
      s.id,
      { x: sx(s.xy[0]), y: sy(s.xy[1]), r: radius(s.share), s },
    ])
  );
  return (
    <svg
      ref={svgRef}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
    >
      {graph.edges.map((e) => {
        const a = at.get(e.source);
        const b = at.get(e.target);
        if (!a || !b) return null;
        const arrow = bowedArrow(a, b, a.r + 2, b.r + 4);
        const w = 0.8 + 5 * e.p;
        return (
          <g key={`${e.source}-${e.target}`}>
            <path
              d={arrow.d}
              fill="none"
              stroke={INK}
              strokeOpacity={0.25 + 0.6 * e.p}
              strokeWidth={w}
            />
            <path
              d="M 0 0 L -9 -4.5 L -9 4.5 Z"
              fill={INK}
              fillOpacity={0.25 + 0.6 * e.p}
              transform={`translate(${arrow.hx},${arrow.hy}) rotate(${arrow.angle})`}
            />
          </g>
        );
      })}
      {[...at.values()].map(({ x, y, r, s }) => (
        <g key={s.id}>
          {s.order > 1 && (
            <circle
              cx={x}
              cy={y}
              r={r + 4}
              fill="none"
              stroke={PALETTE[3]}
              strokeWidth={1.5}
              strokeDasharray={s.order > 2 ? "3 2" : undefined}
            />
          )}
          <circle cx={x} cy={y} r={r} fill={PALETTE[0]} fillOpacity={0.8} />
          <text
            x={x}
            y={y + r + 13}
            fill={INK}
            fontSize={11}
            textAnchor="middle"
            stroke="#0b1020"
            strokeWidth={3}
            paintOrder="stroke"
          >
            {dwellLabel(s.id, s.dwell_s)}
          </text>
        </g>
      ))}
    </svg>
  );
}
