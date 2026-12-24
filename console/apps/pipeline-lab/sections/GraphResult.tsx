"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ErrorBanner, Segmented, Select, cn } from "@/components/ui";
import { useOps } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type {
  LabGraphExperiment,
  LabGraphResult,
  LabGroupGraph,
  LabNavigationField,
  LabRun,
  LabSample,
  LabVariant,
} from "@console/lib/client";
import {
  anotherOne,
  coverDrawing,
  coverFor,
  coverRows,
  fieldDrawing,
  graphSteps,
  probeTargets,
  sampleColour,
  toProbe,
  viewRows,
} from "../lib/graph";
import { GREY, dominant, metric } from "../lib/lab";
import { Licence, type LicenceLabel, Section, Summary } from "./RunView";

const ROWS_SHOWN = 60;

/**
 * A cover laid out in 2-D: balls by mass, coloured by their most frequent label, with
 * the followed windows' balls ringed in their own colours.
 */
export function CoverView({
  graph,
  labels,
  marks,
}: {
  graph: LabGroupGraph;
  labels: readonly string[];
  /** Ball index -> the colours of the windows sitting in it. */
  marks: Map<number, string[]>;
}) {
  const t = useTranslations("console.pipelineLab.trace");
  const width = 360;
  const height = 240;
  const { nodes, edges } = coverDrawing(graph, width, height);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={t("coverLabel", { group: graph.group, balls: nodes.length })}
      className="w-full rounded-md bg-surface-2"
    >
      {edges.map((e, i) => (
        <line
          key={i}
          x1={e.a.x}
          y1={e.a.y}
          x2={e.b.x}
          y2={e.b.y}
          stroke={GREY}
          strokeOpacity={0.45}
          strokeWidth={1}
        />
      ))}
      {nodes.map((n) => (
        <circle
          key={n.i}
          cx={n.x}
          cy={n.y}
          r={n.r}
          fill={dominant(graph.labels[n.i] ?? {}, labels)}
          fillOpacity={0.75}
        />
      ))}
      {nodes.flatMap((n) =>
        (marks.get(n.i) ?? []).map((colour, k) => (
          <circle
            key={`${n.i}-${k}`}
            data-testid="traced-ball"
            cx={n.x}
            cy={n.y}
            r={n.r + 3 + 3 * k}
            fill="none"
            stroke={colour}
            strokeWidth={2.5}
          />
        ))
      )}
    </svg>
  );
}

/**
 * A navigation field (the product's neurofeedback default): the group's wells, darker
 * where deeper, the arrows of the way that pays, and the target.
 */
export function FieldView({ field }: { field: LabNavigationField }) {
  const t = useTranslations("console.pipelineLab.navigation");
  const width = 360;
  const height = 360;
  const { cells, arrows, target } = fieldDrawing(field, width, height);
  return (
    <figure className="grid gap-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t("label", {
          group: field.group,
          lam: field.lam,
          basins: field.basins,
        })}
        className="w-full max-w-[420px] rounded-md bg-surface-2"
      >
        {cells.map((c, i) => (
          <rect
            key={i}
            x={c.x}
            y={c.y}
            width={c.w}
            height={c.h}
            fill={GREY}
            fillOpacity={0.12 + 0.6 * c.depth}
          />
        ))}
        {arrows.map((a, i) => (
          <g key={i} data-testid="field-arrow">
            <line
              x1={a.x1}
              y1={a.y1}
              x2={a.x2}
              y2={a.y2}
              stroke="currentColor"
              strokeOpacity={0.7}
              strokeWidth={1}
            />
            <circle cx={a.x2} cy={a.y2} r={1.4} fill="currentColor" />
          </g>
        ))}
        <circle
          cx={target.x}
          cy={target.y}
          r={6}
          fill="none"
          stroke="#ff3b30"
          strokeWidth={2.5}
        />
      </svg>
      <figcaption className="text-[13px] text-ink-3">
        {t("caption", {
          group: field.group,
          lam: field.lam,
          basins: field.basins,
        })}
      </figcaption>
    </figure>
  );
}

/** A window's chip: its colour and id; pressed when it is the one being read. */
function SampleChip({
  sample,
  active,
  onClick,
}: {
  sample: LabSample;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[13px]",
        active ? "border-ink-1 bg-surface-2" : "border-hairline"
      )}
    >
      <span
        aria-hidden
        className="inline-block h-3 w-3 rounded-full"
        style={{ background: sampleColour(sample.colour) }}
      />
      {sample.id}
    </button>
  );
}

/**
 * The traced windows: one shown at first, "Another one" adds the next of the run's pool.
 * The chosen window is read step by step, in the graph's order; every graph step's
 * cover rings the balls of every window shown, in its colour.
 */
export function Samples({
  variant,
  order,
  kinds,
  labels,
}: {
  variant: LabVariant;
  order: string[];
  kinds: Record<string, string>;
  labels: readonly string[];
}) {
  const t = useTranslations("console.pipelineLab.trace");
  const samples = variant.samples ?? [];
  const graphs = variant.graphs ?? [];
  const [shown, setShown] = useState<string[]>(
    samples.length ? [samples[0].id] : []
  );
  const [current, setCurrent] = useState<string | null>(samples[0]?.id ?? null);
  if (samples.length === 0)
    return <p className="text-[14px] text-ink-3">{t("none")}</p>;
  const next = anotherOne(samples, shown);
  const visible = samples.filter((s) => shown.includes(s.id));
  const sample = samples.find((s) => s.id === current) ?? visible[0];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {visible.map((s) => (
          <SampleChip
            key={s.id}
            sample={s}
            active={s.id === sample.id}
            onClick={() => setCurrent(s.id)}
          />
        ))}
        <Button
          variant="secondary"
          size="sm"
          disabled={next === null}
          onClick={() => {
            if (!next) return;
            setShown((ids) => [...ids, next]);
            setCurrent(next);
          }}
        >
          {next === null ? t("allShown") : t("another")}
        </Button>
      </div>
      <p className="text-[14px] text-ink-2">
        {t("whose", {
          person: sample.person,
          session: sample.session ?? 0,
          block: sample.block_name ?? sample.block ?? "–",
          label: sample.label ?? "–",
        })}
      </p>
      <ol className="grid gap-3">
        {order.map((stepId, n) => {
          const view = sample.steps[stepId];
          if (!view) return null;
          const graph =
            kinds[stepId] === "graph"
              ? coverFor(graphs, stepId, view.group)
              : null;
          const marks = new Map<number, string[]>();
          if (graph)
            for (const s of visible) {
              const v = s.steps[stepId];
              if (v && v.group === graph.group && typeof v.ball === "number")
                marks.set(v.ball, [
                  ...(marks.get(v.ball) ?? []),
                  sampleColour(s.colour),
                ]);
            }
          return (
            <li
              key={stepId}
              className="grid gap-2 rounded-md border border-hairline p-3"
            >
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[13px] text-ink-3">
                  {n + 1}
                </span>
                <span className="font-medium">{stepId}</span>
                <span className="text-[13px] text-ink-3">{kinds[stepId]}</span>
              </div>
              <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-0.5 text-[13px]">
                {viewRows(view).map(([key, text]) => (
                  <div key={key} className="contents">
                    <dt className="text-ink-3">{key}</dt>
                    <dd className="truncate font-mono">{text}</dd>
                  </div>
                ))}
              </dl>
              {graph && (
                <CoverView graph={graph} labels={labels} marks={marks} />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The run's scores and checks: failed first (bt-ops' order), each with its status. */
function Checks({ variant }: { variant: LabVariant }) {
  const t = useTranslations("console.pipelineLab.graphRun");
  const tone: Record<string, string> = {
    failed: "text-danger",
    passed: "text-ok",
    unknown: "text-ink-3",
    info: "text-ink-3",
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid gap-1">
        <h4 className="text-[13px] font-semibold text-ink-2">{t("scores")}</h4>
        {variant.scores.length === 0 && (
          <p className="text-[13px] text-ink-3">{t("noScores")}</p>
        )}
        {variant.scores.map((s) => (
          <div key={s.name} className="flex justify-between gap-4 text-[14px]">
            <span className="font-mono">{s.name}</span>
            <span className="tabular-nums">{metric(s.value)}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-1">
        <h4 className="text-[13px] font-semibold text-ink-2">
          {t("observations")}
        </h4>
        {variant.observations.map((o) => (
          <div key={o.name} className="flex justify-between gap-4 text-[14px]">
            <span className="font-mono">{o.name}</span>
            <span className={cn("tabular-nums", tone[o.status])}>
              {o.value === null ? "" : metric(o.value)}{" "}
              {o.status !== "info" && t(`status.${o.status}`)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Every graph step's cover side by side (backend OPS-0006 amendment (e)): method,
 * nodes, components, Betti-1, radius and how much the radii vary, with the run-wide
 * cover drawn below when bt-ops drew it.
 */
export function Covers({
  variant,
  config,
  labels,
}: {
  variant: LabVariant;
  config: LabGraphExperiment;
  labels: readonly string[];
}) {
  const t = useTranslations("console.pipelineLab");
  const rows = coverRows(variant, config);
  const columns = [
    "nodes",
    "components",
    "betti1",
    "betti1PerNode",
    "radius",
    "spread",
    "delta",
  ] as const;
  const drawn = rows.filter((r) => r.graph);
  return (
    <div className="grid gap-3">
      <p className="text-[13px] text-ink-3">{t("graphRun.coversHint")}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[14px]">
          <thead>
            <tr className="text-left text-[13px] text-ink-3">
              <th className="pr-4 font-medium">{t("graphRun.cover")}</th>
              <th className="pr-4 font-medium">{t("graphRun.method")}</th>
              {columns.map((c) => (
                <th key={c} className="pr-4 text-right font-medium">
                  {t(`graphRun.${c}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.step} className="border-t border-hairline">
                <td className="pr-4 font-mono">{r.step}</td>
                <td className="pr-4">
                  {t(`editor.covers.${r.method}`)}
                  {r.k !== null && (
                    <span className="text-ink-3">
                      {t("graphRun.withK", { k: r.k })}
                    </span>
                  )}
                </td>
                {columns.map((c) => (
                  <td key={c} className="pr-4 text-right tabular-nums">
                    {r[c] === null ? "–" : metric(r[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {drawn.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {drawn.map((r) => (
            <figure key={r.step} className="grid gap-1">
              <figcaption className="text-[13px] text-ink-3">
                <span className="font-mono">{r.step}</span> ·{" "}
                {t(`editor.covers.${r.method}`)}
              </figcaption>
              <CoverView graph={r.graph!} labels={labels} marks={new Map()} />
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

/** The output table: one row per unit, one column per output value (first rows). */
function Table({ variant }: { variant: LabVariant }) {
  const t = useTranslations("console.pipelineLab.graphRun");
  const rows = variant.rows.slice(0, ROWS_SHOWN);
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-ink-3">
              <th className="py-1 pr-3 font-medium">{t("person")}</th>
              <th className="py-1 pr-3 font-medium">{t("session")}</th>
              <th className="py-1 pr-3 font-medium">{t("block")}</th>
              <th className="py-1 pr-3 font-medium">{t("label")}</th>
              {variant.columns.map((c) => (
                <th key={c.name} className="py-1 pr-3 font-mono font-medium">
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-hairline">
                <td className="py-1 pr-3 font-mono">{r.person}</td>
                <td className="py-1 pr-3">{r.session ?? "–"}</td>
                <td className="py-1 pr-3">{r.block_name ?? r.block ?? "–"}</td>
                <td className="py-1 pr-3">{r.label ?? "–"}</td>
                {r.values.map((v, k) => (
                  <td key={k} className="py-1 pr-3 tabular-nums">
                    {metric(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {variant.rows.length > rows.length && (
        <p className="text-[13px] text-ink-3">
          {t("rowsShown", { shown: rows.length, total: variant.rows.length })}
        </p>
      )}
    </div>
  );
}

/** Start a probe: pick a step's parameter, bt-ops precomputes its stops. */
function ProbeLauncher({
  runId,
  config,
  onOpen,
}: {
  runId: string;
  config: LabGraphExperiment;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("console.pipelineLab.probe");
  const errorText = useErrorText();
  const ops = useOps();
  const queryClient = useQueryClient();
  const targets = probeTargets(config);
  const [chosen, setChosen] = useState(0);
  const start = useMutation({
    mutationFn: () => {
      const target = targets[chosen];
      return ops.post<LabRun>(
        "lab/probes",
        toProbe(runId, target.step, target.param)
      );
    },
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ["lab-runs"] });
      onOpen(run.id);
    },
  });
  if (targets.length === 0) return null;
  return (
    <div className="grid gap-2">
      <p className="text-[14px] text-ink-2">{t("intro")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-56">
          <Select
            aria-label={t("what")}
            value={String(chosen)}
            onChange={(e) => setChosen(Number(e.target.value))}
          >
            {targets.map((target, i) => (
              <option key={`${target.step}.${target.param}`} value={i}>
                {t("target", { step: target.step, param: target.param })}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={start.isPending}
          onClick={() => start.mutate()}
        >
          {t("start")}
        </Button>
      </div>
      {start.isError && <ErrorBanner message={errorText(start.error)} />}
    </div>
  );
}

/**
 * A done graph run: what it read, the variants (one per sweep combination), each with
 * its checks, its traced windows step by step and its table; and probes to slide a
 * parameter of it.
 */
export function GraphResult({
  runId,
  result,
  config,
  onOpen,
}: {
  runId: string;
  result: LabGraphResult;
  config: LabGraphExperiment;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("console.pipelineLab");
  const [at, setAt] = useState("0");
  const variant = result.variants[Number(at)] ?? result.variants[0];
  const kinds = Object.fromEntries(config.steps.map((s) => [s.id, s.kind]));
  const order = config.steps.map((s) => s.id);
  const labels = result.summary.labels.map((l) => l.label);
  const seconds = Object.values(result.timing).reduce((a, b) => a + b, 0);
  return (
    <div className="grid gap-4">
      {result.licence && (
        <Licence licence={result.licence as unknown as LicenceLabel} />
      )}
      <Summary result={result} />
      {result.variants.length > 1 && (
        <div className="overflow-x-auto">
          <Segmented
            label={t("graphRun.variants")}
            value={at}
            onChange={setAt}
            options={result.variants.map((v, i) => ({
              value: String(i),
              label: v.name || t("graphRun.base"),
            }))}
          />
        </div>
      )}
      {(variant.warnings ?? []).length > 0 && (
        <p className="font-mono text-[13px] text-ink-3">
          {t("graphRun.warnings", {
            list: (variant.warnings ?? []).join(", "),
          })}
        </p>
      )}
      {graphSteps(config).length > 0 && (
        <Section title={t("graphRun.covers")}>
          <Covers variant={variant} config={config} labels={labels} />
        </Section>
      )}
      <Section title={t("graphRun.checks")}>
        <Checks variant={variant} />
      </Section>
      <Section title={t("trace.title")}>
        <Samples
          key={at}
          variant={variant}
          order={order}
          kinds={kinds}
          labels={labels}
        />
      </Section>
      {(variant.fields ?? []).length > 0 && (
        <Section title={t("navigation.title")}>
          <div className="grid gap-4 md:grid-cols-2">
            {(variant.fields ?? []).map((f) => (
              <FieldView key={`${f.step}-${f.group}`} field={f} />
            ))}
          </div>
        </Section>
      )}
      <Section title={t("probe.title")}>
        <ProbeLauncher runId={runId} config={config} onOpen={onOpen} />
      </Section>
      <Section title={t("graphRun.table")}>
        <Table variant={variant} />
      </Section>
      <p className="text-[13px] text-ink-3">
        {t("run.took", { seconds: seconds.toFixed(1) })}
      </p>
    </div>
  );
}
