"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  Card,
  ErrorBanner,
  KeyValue,
  Segmented,
  Select,
  Skeleton,
} from "@/components/ui";
import { useOps, useOpsEnv } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type {
  ArchiveBlock,
  ArchiveDetail,
  ArchiveSignal,
  ArchiveTrail,
} from "@console/lib/client";
import type { Open } from "../EegArchiveApp";
import {
  type ColourBy,
  SPANS,
  blockBox,
  clampSpan,
  clock,
  colourOf,
  percent,
  range,
  stepSpan,
  tracePath,
  trailPoints,
} from "../lib/archive";
import { FactSheet } from "./FactSheet";
import { DerivativeMarks, ProtocolName, QualityBadge } from "./RecordingList";

const WIDTH = 560;
const LANE = 64;
const TRAIL = 420;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="grid gap-4">
      <h3 className="type-heading">{title}</h3>
      {children}
    </Card>
  );
}

/** Block spans behind a plot, tinted in turn, labelled in their tooltip. */
function BlockBands({
  blocks,
  t0,
  t1,
  height,
}: {
  blocks: ArchiveBlock[];
  t0: number;
  t1: number;
  height: number;
}) {
  return (
    <g>
      {blocks.map((b, i) => {
        const box = blockBox(b, t0, t1, WIDTH);
        if (!box) return null;
        return (
          <rect
            key={i}
            x={box.x}
            y={0}
            width={box.w}
            height={height}
            fill={colourOf(i)}
            fillOpacity={0.08}
          >
            <title>{b.label ?? b.kind ?? ""}</title>
          </rect>
        );
      })}
    </g>
  );
}

/** One signal (raw or clean), a lane per channel, markers as hairlines. */
function Traces({
  title,
  signal,
  values,
  blocks,
}: {
  title: string;
  signal: ArchiveSignal;
  values: (number | null)[][];
  blocks: ArchiveBlock[];
}) {
  const t = useTranslations("console.eegArchive.signal");
  const height = LANE * signal.channels.length;
  return (
    <figure className="grid gap-1.5">
      <figcaption className="text-[13px] font-semibold text-ink-2">
        {title}
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={t("aria", { title })}
        className="w-full rounded-[var(--radius-control)] bg-surface-2"
      >
        <BlockBands
          blocks={blocks}
          t0={signal.start_s}
          t1={signal.end_s}
          height={height}
        />
        {signal.markers.map((m, i) => {
          const x =
            ((m.t - signal.start_s) / (signal.end_s - signal.start_s || 1)) *
            WIDTH;
          return (
            <line
              key={i}
              x1={x}
              x2={x}
              y1={0}
              y2={height}
              className="stroke-ink-3"
              strokeOpacity={0.5}
              strokeWidth={0.6}
            >
              <title>{`${m.type} · ${m.t.toFixed(2)} s`}</title>
            </line>
          );
        })}
        {signal.channels.map((ch, c) => (
          <g key={ch}>
            <path
              d={tracePath(
                signal.t,
                values[c] ?? [],
                signal.start_s,
                signal.end_s,
                WIDTH,
                c * LANE + 6,
                LANE - 12,
                range(values[c] ?? [])
              )}
              fill="none"
              className="stroke-ink"
              strokeWidth={0.8}
            />
            <text x={4} y={c * LANE + 14} className="fill-ink-3 text-[10px]">
              {ch}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

/**
 * The raw and clean signal side by side for a span the reader moves; bt-ops sends at
 * most a few thousand points per channel (min/max pairs when it downsamples), each lane
 * scaled to its own range.
 */
function SignalView({
  recordingKey,
  detail,
}: {
  recordingKey: string;
  detail: ArchiveDetail;
}) {
  const t = useTranslations("console.eegArchive.signal");
  const errorText = useErrorText();
  const envOps = useOps();
  const { cacheKey } = useOpsEnv();
  const total = detail.recording.duration_s ?? null;
  const [start, setStart] = useState(0);
  const [span, setSpan] = useState<number>(30);
  const signal = useQuery({
    queryKey: ["archive-signal", cacheKey, recordingKey, start, span],
    queryFn: () =>
      envOps.get<ArchiveSignal>(
        `archive/recordings/${recordingKey}/signal?start=${start}&duration=${span}&points=2000`
      ),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const blocks = [...detail.blocks];

  return (
    <Section title={t("title")}>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setStart(stepSpan(start, span, total, -1))}
          disabled={start <= 0}
        >
          {t("earlier")}
        </Button>
        <span className="text-[13px] tabular-nums text-ink-2">
          {t("span", {
            from: clock(start),
            to: clock(Math.min(start + span, total ?? start + span)),
            total: clock(total),
          })}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setStart(stepSpan(start, span, total, 1))}
          disabled={total !== null && start + span >= total}
        >
          {t("later")}
        </Button>
        <div className="w-36">
          <Select
            aria-label={t("length")}
            value={String(span)}
            onChange={(e) => {
              const next = Number(e.target.value);
              setSpan(next);
              setStart((s) => clampSpan(s, next, total));
            }}
          >
            {SPANS.map((s) => (
              <option key={s} value={s}>
                {t("seconds", { n: s })}
              </option>
            ))}
          </Select>
        </div>
        {detail.blocks.length > 0 && (
          <div className="w-48">
            <Select
              aria-label={t("jump")}
              value=""
              onChange={(e) => {
                const b = detail.blocks[Number(e.target.value)];
                if (b) setStart(Math.max(0, Math.floor(b.t_start_s)));
              }}
            >
              <option value="">{t("jump")}</option>
              {detail.blocks.map((b, i) => (
                <option key={i} value={i}>
                  {`${b.label ?? b.kind ?? "–"} · ${clock(b.t_start_s)}`}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      {signal.isPending ? (
        <Skeleton className="h-64" />
      ) : signal.isError ? (
        <ErrorBanner message={errorText(signal.error)} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Traces
              title={t("raw")}
              signal={signal.data}
              values={signal.data.raw}
              blocks={blocks}
            />
            {signal.data.clean ? (
              <Traces
                title={t("clean")}
                signal={signal.data}
                values={signal.data.clean}
                blocks={blocks}
              />
            ) : (
              <p className="self-center text-[14px] text-ink-3">
                {t("noClean")}
              </p>
            )}
          </div>
          <p className="text-[12px] text-ink-3">
            {signal.data.downsampled ? t("downsampled") : t("samples")}
            {` · ${t("markers", { n: signal.data.markers.length })}`}
            {signal.data.markers_truncated && ` · ${t("markersTruncated")}`}
          </p>
        </>
      )}
    </Section>
  );
}

/**
 * The REVE trail: a PCA of the stored window embeddings, computed by bt-ops on
 * request, a dot per window coloured by its block or its trial label.
 */
function TrailView({ recordingKey }: { recordingKey: string }) {
  const t = useTranslations("console.eegArchive.trail");
  const errorText = useErrorText();
  const envOps = useOps();
  const { cacheKey } = useOpsEnv();
  const [by, setBy] = useState<ColourBy>("block");
  const trail = useQuery({
    queryKey: ["archive-trail", cacheKey, recordingKey],
    queryFn: () =>
      envOps.get<ArchiveTrail>(`archive/recordings/${recordingKey}/trail`),
    retry: false,
  });
  if (trail.isPending) return <Skeleton className="h-80" />;
  if (trail.isError)
    return (
      <Section title={t("title")}>
        <ErrorBanner message={errorText(trail.error)} />
      </Section>
    );
  const { labels, points } = trailPoints(trail.data, by, TRAIL);
  const path = points
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join("");
  return (
    <Section title={t("title")}>
      <Segmented
        label={t("colourBy")}
        value={by}
        onChange={setBy}
        options={[
          { value: "block", label: t("byBlock") },
          { value: "trial", label: t("byTrial") },
        ]}
      />
      <div className="grid items-start gap-4 md:grid-cols-[auto_1fr]">
        <svg
          viewBox={`0 0 ${TRAIL} ${TRAIL}`}
          role="img"
          aria-label={t("aria")}
          className="aspect-square w-full max-w-[440px] rounded-[var(--radius-control)] bg-surface-2"
        >
          <path
            d={path}
            fill="none"
            className="stroke-ink-3"
            strokeOpacity={0.25}
            strokeWidth={0.6}
          />
          {points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={2.2}
              fill={p.colour}
              fillOpacity={p.labelled ? 0.8 : 0.3}
            />
          ))}
        </svg>
        <div className="grid gap-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
            {labels.map((label, i) => (
              <li key={label} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: colourOf(i) }}
                />
                {label}
              </li>
            ))}
            <li className="flex items-center gap-1.5 text-ink-3">
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ background: colourOf(-1), opacity: 0.5 }}
              />
              {t("noLabel")}
            </li>
          </ul>
          <div>
            <KeyValue
              label={t("windows")}
              value={
                trail.data.thinned
                  ? t("thinned", {
                      drawn: trail.data.t.length,
                      n: trail.data.n_windows,
                    })
                  : trail.data.n_windows
              }
            />
            <KeyValue
              label={t("embedder")}
              value={trail.data.embedder ?? "–"}
              mono
            />
            <KeyValue
              label={t("explained")}
              value={`${percent(trail.data.explained[0])} · ${percent(trail.data.explained[1])}`}
            />
          </div>
        </div>
      </div>
    </Section>
  );
}

/** One recording: its row, blocks and quality, its fact sheet, signals and trail. */
export function RecordingView({
  recordingKey,
  open,
}: {
  recordingKey: string;
  open: Open;
}) {
  const t = useTranslations("console.eegArchive.recording");
  const errorText = useErrorText();
  const envOps = useOps();
  const { cacheKey } = useOpsEnv();
  const detail = useQuery({
    queryKey: ["archive-recording", cacheKey, recordingKey],
    queryFn: () =>
      envOps.get<ArchiveDetail>(`archive/recordings/${recordingKey}`),
    retry: false,
  });
  const back = (
    <div>
      <Button variant="ghost" size="sm" onClick={() => open(null)}>
        {t("back")}
      </Button>
    </div>
  );
  if (detail.isPending) return <Skeleton className="h-64" />;
  if (detail.isError)
    return (
      <div className="grid gap-4">
        {back}
        <ErrorBanner message={errorText(detail.error)} />
      </div>
    );
  const d = detail.data;
  const r = d.recording;
  const q = d.quality;
  return (
    <div className="grid gap-6">
      {back}
      <Section title={t("title", { key: r.key })}>
        <div className="grid gap-x-8 sm:grid-cols-2">
          <KeyValue
            label={t("person")}
            value={
              <button
                type="button"
                onClick={() => open({ person: r.person_key })}
                className="font-mono text-[13px] text-accent hover:underline"
              >
                {r.person_key}
              </button>
            }
          />
          <KeyValue label={t("month")} value={r.month} />
          <KeyValue
            label={t("who")}
            value={[r.age_band, r.sex].filter(Boolean).join(" · ") || "–"}
          />
          <KeyValue label={t("device")} value={r.device} />
          <KeyValue label={t("protocol")} value={<ProtocolName row={r} />} />
          <KeyValue label={t("duration")} value={clock(r.duration_s)} />
          <KeyValue label={t("status")} value={r.status} />
          <KeyValue
            label={t("derivatives")}
            value={<DerivativeMarks row={r} />}
          />
          <KeyValue label={t("cleaner")} value={d.cleaner ?? "–"} mono />
          <KeyValue
            label={t("windows")}
            value={
              d.n_windows
                ? t("windowsValue", {
                    n: d.n_windows,
                    window: d.window_s ?? 0,
                    step: d.step_s ?? 0,
                  })
                : "–"
            }
          />
        </div>
        {d.blocks.length > 0 && (
          <ul className="grid gap-1 text-[14px]">
            {d.blocks.map((b, i) => (
              <li key={i} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ background: colourOf(i) }}
                />
                <span className="font-medium">{b.label ?? b.kind ?? "–"}</span>
                <span className="text-ink-3 tabular-nums">
                  {`${clock(b.t_start_s)} – ${clock(b.t_end_s)}`}
                  {b.kind && b.label ? ` · ${b.kind}` : ""}
                </span>
              </li>
            ))}
            {d.superseded.length > 0 && (
              <li className="text-[13px] text-ink-3">
                {t("superseded", { n: d.superseded.length })}
              </li>
            )}
          </ul>
        )}
      </Section>
      {q && (
        <Section title={t("quality")}>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <KeyValue
              label={t("verdict")}
              value={<QualityBadge verdict={q.verdict} />}
            />
            <KeyValue label={t("contact")} value={percent(q.good_contact)} />
            {Object.entries(q.good_contact_by_channel).map(([ch, v]) => (
              <KeyValue
                key={ch}
                label={t("contactOf", { channel: ch })}
                value={percent(v)}
              />
            ))}
            <KeyValue label={t("artefact")} value={percent(q.artefact)} />
            <KeyValue
              label={t("gaps")}
              value={t("gapsValue", {
                n: q.gap_count ?? 0,
                seconds: Math.round(q.gap_s ?? 0),
                share: percent(q.gap_share),
              })}
            />
          </div>
        </Section>
      )}
      <FactSheet of="recording" subjectKey={r.key} />
      {d.signals ? (
        <>
          {r.derivatives.raw && <SignalView recordingKey={r.key} detail={d} />}
          {r.derivatives.reve && <TrailView recordingKey={r.key} />}
        </>
      ) : (
        <Card>
          <p className="text-[14px] text-ink-2">{t("noSignals")}</p>
        </Card>
      )}
    </div>
  );
}
