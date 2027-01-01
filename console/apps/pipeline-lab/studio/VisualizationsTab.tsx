"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Select,
  Spinner,
} from "@/components/ui";
import { useErrorText } from "@console/components/useErrorText";
import {
  connectivities,
  correlationGrid,
  erpWaves,
  featureImportances,
  measureByLabel,
  percolationCurves,
  psdCurves,
  rocCurves,
  stateGraphs,
  topographies,
  travelCurves,
} from "./lib/charts";
import { STEP_META, parseSweepInput } from "./lib/dag";
import {
  graphResultOf,
  measureColumns,
  runIsActive,
  unitLabels,
} from "./lib/studio";
import { extractPairwiseRows, fmtNum, fmtP, sigStars } from "./lib/tables";
import type {
  LabPin,
  LabProbe,
  LabProbeResult,
  LabRun,
  LabSample,
} from "./lib/types";
import { SampleJourneyPanel, type ArchetypeId } from "./SampleJourneyPanel";
import {
  CorrelationMatrixChart,
  CoverGraphChart,
  EffectBars,
  ErpChart,
  FeatureImportanceChart,
  HeadConnectivityChart,
  PercolationChart,
  PsdChart,
  Raincloud,
  RocAndNullChart,
  StateGraphChart,
  TopographyRow,
  TravelChart,
} from "./charts";
import { FigureCard, Panel } from "./shared";
import { useStudio } from "./StudioContext";

/** Picks one of a run's variants (sweeps make several). */
export function VariantPicker({
  names,
  value,
  onChange,
}: {
  names: string[];
  value: number;
  onChange: (i: number) => void;
}) {
  const t = useTranslations("console.pipelineLab.studio");
  if (names.length < 2) return null;
  return (
    <Field label={t("variant")} className="w-64">
      <Select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {names.map((n, i) => (
          <option key={n} value={i}>
            {n}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Shown while no finished run is selected. */
export function NoResult() {
  const t = useTranslations("console.pipelineLab.studio.noResult");
  const { run } = useStudio();
  if (runIsActive(run)) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink">
        <Spinner /> {t("running")}
      </div>
    );
  }
  return <EmptyState title={t("title")} text={t("text")} />;
}

/** Interactive multi-stop parameter probe launcher, live slider, and 1-click Pin (`POST /lab/probes`). */
function ProbeExplorer({ parentRunId }: { parentRunId: string }) {
  const t = useTranslations("console.pipelineLab.studio.figures.probe");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const { client, env, experiment, setExperiment, setRunId } = useStudio();

  const probeTargets = useMemo(() => {
    const out: {
      key: string;
      stepId: string;
      param: LabProbe["param"];
      kind: string;
    }[] = [];
    for (const step of experiment.steps) {
      for (const param of STEP_META[step.kind].probeable) {
        if (
          step.kind === "graph" &&
          ((param === "delta" && step.method === "fixed") ||
            (param === "epsilon" && step.method !== "fixed"))
        ) {
          continue;
        }
        out.push({
          key: `${step.id}.${param}`,
          stepId: step.id,
          param: param as LabProbe["param"],
          kind: step.kind,
        });
      }
    }
    return out;
  }, [experiment.steps]);

  const [targetKey, setTargetKey] = useState(probeTargets[0]?.key ?? "");
  const [stopsRaw, setStopsRaw] = useState("0.6, 0.85, 1.0, 1.25, 1.5");
  const [probeRunId, setProbeRunId] = useState<string | null>(null);
  const [stopIdx, setStopIdx] = useState(0);

  const chosen =
    probeTargets.find((p) => p.key === targetKey) ?? probeTargets[0];

  const probeRun = useQuery({
    queryKey: ["studio-probe", env, probeRunId],
    queryFn: () => client.get<LabRun>(`lab/runs/${probeRunId}`),
    enabled: env !== null && probeRunId !== null,
    refetchInterval: (q) => (runIsActive(q.state.data) ? 2000 : false),
  });

  const launchProbe = useMutation({
    mutationFn: () => {
      if (!chosen) throw new Error("No probeable parameter");
      const parsed = parseSweepInput(
        chosen.param,
        stopsRaw,
        chosen.kind as Parameters<typeof parseSweepInput>[2]
      ).filter((v): v is number => typeof v === "number");
      const payload: LabProbe = {
        kind: "probe",
        parent: parentRunId,
        step: chosen.stepId,
        param: chosen.param,
        stops: parsed.length > 0 ? parsed : null,
        title: "",
      };
      return client.post<LabRun>("lab/probes", payload);
    },
    onSuccess: (created) => {
      setProbeRunId(created.id);
      setStopIdx(0);
    },
  });

  const probeResult =
    probeRun.data?.status === "done" &&
    probeRun.data.result &&
    "kind" in probeRun.data.result &&
    probeRun.data.result.kind === "probe"
      ? (probeRun.data.result as LabProbeResult)
      : null;

  const stops = probeResult?.stops ?? [];
  const currentStop = stops[Math.min(stopIdx, Math.max(0, stops.length - 1))];

  const pinStop = useMutation({
    mutationFn: (value: number | null) => {
      if (!chosen) throw new Error("No target");
      const body: LabPin = {
        step: chosen.stepId,
        param: chosen.param,
        value,
        probe: probeRunId,
        tuned_on_outcome: false,
      };
      return client.post<LabRun>(`lab/runs/${parentRunId}/pin`, body);
    },
    onSuccess: (pinnedRun) => {
      if (
        pinnedRun.config &&
        "version" in pinnedRun.config &&
        pinnedRun.config.version === 2
      ) {
        setExperiment(pinnedRun.config);
      }
      setRunId(pinnedRun.id);
      void queryClient.invalidateQueries({ queryKey: ["studio-runs", env] });
    },
  });

  if (probeTargets.length === 0) return null;

  return (
    <Panel title={t("title")} subtitle={t("intro")}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("target")} className="w-56">
          <Select
            value={chosen?.key ?? ""}
            onChange={(e) => setTargetKey(e.target.value)}
          >
            {probeTargets.map((pt) => (
              <option key={pt.key} value={pt.key}>
                {pt.key}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("stops")} className="min-w-60 flex-1">
          <Input
            value={stopsRaw}
            onChange={(e) => setStopsRaw(e.target.value)}
          />
        </Field>
        <Button
          size="sm"
          disabled={
            !chosen || launchProbe.isPending || runIsActive(probeRun.data)
          }
          onClick={() => launchProbe.mutate()}
        >
          {(launchProbe.isPending || runIsActive(probeRun.data)) && <Spinner />}
          {t("run")}
        </Button>
      </div>
      {launchProbe.error && (
        <div className="mt-3">
          <ErrorBanner message={errorText(launchProbe.error)} />
        </div>
      )}
      {pinStop.error && (
        <div className="mt-3">
          <ErrorBanner message={errorText(pinStop.error)} />
        </div>
      )}
      {stops.length > 0 && currentStop && chosen && (
        <div className="mt-4 space-y-3 rounded-xl border border-hairline bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-sm font-semibold text-ink">
              {t("stopLabel", {
                index: stopIdx + 1,
                param: chosen.key,
                value:
                  currentStop.value === null
                    ? "auto"
                    : String(currentStop.value),
              })}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={pinStop.isPending}
              onClick={() => pinStop.mutate(currentStop.value ?? null)}
            >
              {t("pin", {
                value:
                  currentStop.value === null
                    ? "auto"
                    : String(currentStop.value),
              })}
            </Button>
          </div>
          <input
            type="range"
            min={0}
            max={stops.length - 1}
            value={stopIdx}
            onChange={(e) => setStopIdx(Number(e.target.value))}
            className="w-full accent-[var(--trail-b)]"
          />
          {currentStop.error ? (
            <ErrorBanner message={currentStop.error} />
          ) : (
            <div className="grid gap-2 sm:grid-cols-3 md:grid-cols-4">
              {Object.entries({
                ...(currentStop.shape ?? {}),
                ...(currentStop.scores ?? {}),
              }).map(([name, val]) => (
                <div
                  key={name}
                  className="rounded-lg border border-hairline bg-surface-2 px-3 py-2"
                >
                  <div className="truncate font-mono text-[11px] text-ink-3">
                    {name}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                    {fmtNum(val)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/**
 * Tab 4: Complete publication figures workbench — Executive KPI strip, Raincloud + paired
 * lines, Signed Effect Sizes, Muse Scalp Topographies, Welch PSD + 1/f fit, Head Synchrony
 * Chords + Matrix, Grand-Average ERPs, Cross-Validated ROC + Confusion Matrix + Null
 * Benchmarks, Feature Importances, Correlation Heatmap, Dynamic States, Travel, Percolation,
 * Ball Mapper Cover, and Interactive Parameter Probe.
 */
export function VisualizationsTab() {
  const t = useTranslations("console.pipelineLab.studio.figures");
  const { run, experiment } = useStudio();
  const result = graphResultOf(run);
  const [variantIndex, setVariantIndex] = useState(0);
  const [measure, setMeasure] = useState("");
  const [band, setBand] = useState("alpha");
  const [connIndex, setConnIndex] = useState(0);
  const [channel, setChannel] = useState("AF7");
  const [percIndex, setPercIndex] = useState(0);
  const [graphIndex, setGraphIndex] = useState(0);
  const [stateIndex, setStateIndex] = useState(0);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [archetype, setArchetype] = useState<ArchetypeId>("clean_alpha");

  if (!result || result.variants.length === 0) return <NoResult />;
  const variant =
    result.variants[Math.min(variantIndex, result.variants.length - 1)];
  const variantSamples: LabSample[] =
    (variant.samples as LabSample[] | undefined) ?? [];
  const columns = measureColumns(variant);
  const column = columns.includes(measure) ? measure : (columns[0] ?? "");
  const groups = measureByLabel(variant, column);
  const labels = unitLabels(variant);
  const q = experiment.question;
  const pair: [string, string] | undefined =
    q?.kind === "ab" &&
    q.a &&
    q.b &&
    labels.includes(q.a) &&
    labels.includes(q.b)
      ? [q.a, q.b]
      : labels.length >= 2
        ? [labels[0], labels[1]]
        : undefined;
  const pairwise = extractPairwiseRows(variant);
  const testRow = pairwise.find((r) => r.measure === column);
  const effects = pairwise
    .filter((r) => r.effect_size !== null)
    .map((r) => ({
      name: r.measure,
      value: r.effect_size as number,
      stars: sigStars(r.p_adjusted ?? r.p_value),
    }));
  const maps = topographies(variant);
  const bands = [...new Set(maps.flatMap((m) => Object.keys(m.bands)))];
  const psds = psdCurves(variant);
  const conns = connectivities(variant);
  const conn = conns[Math.min(connIndex, Math.max(0, conns.length - 1))];
  const erps = erpWaves(variant);
  const channels = [...new Set(erps.flatMap((e) => e.channels))];
  const rocs = rocCurves(variant);
  const imps = featureImportances(variant);
  const corr = correlationGrid(variant);
  const sgraphs = stateGraphs(variant);
  const sgraph = sgraphs[Math.min(stateIndex, Math.max(0, sgraphs.length - 1))];
  const travels = travelCurves(
    variant,
    experiment.steps as { id: string; kind: string; lag?: number }[]
  );
  const percs = percolationCurves(variant);
  const perc = percs[Math.min(percIndex, Math.max(0, percs.length - 1))];
  const covers = variant.graphs ?? [];
  const cover = covers[Math.min(graphIndex, Math.max(0, covers.length - 1))];

  // Executive KPIs
  const bestPairwise = [...pairwise]
    .filter((r) => (r.p_adjusted ?? r.p_value) !== null)
    .sort(
      (a, b) =>
        (a.p_adjusted ?? a.p_value ?? 1) - (b.p_adjusted ?? b.p_value ?? 1)
    )[0];
  const bestRoc = [...rocs].sort((a, b) => b.auc - a.auc)[0];

  return (
    <div className="space-y-6">
      {/* Executive Summary KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-hairline bg-surface-2/55 p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
            {t("kpi.people")}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {result.summary.n_people}
          </div>
          <div className="mt-0.5 text-[12px] text-ink-2">
            {t("kpi.recordings", { n: result.summary.n_recordings })}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface-2/55 p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
            {t("kpi.windows")}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {result.summary.n_windows.toLocaleString()}
          </div>
          <div className="mt-0.5 truncate font-mono text-[11.5px] text-ink-2">
            {result.summary.embedder}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface-2/55 p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
            {t("kpi.topFinding")}
          </div>
          <div className="mt-1 truncate text-lg font-bold text-ink">
            {bestPairwise
              ? `${bestPairwise.measure} ${sigStars(bestPairwise.p_adjusted ?? bestPairwise.p_value)}`
              : t("kpi.none")}
          </div>
          <div className="mt-0.5 text-[12px] text-ink-2">
            {bestPairwise
              ? `q = ${fmtP(bestPairwise.p_adjusted ?? bestPairwise.p_value)} · ${bestPairwise.effect_name} = ${fmtNum(bestPairwise.effect_size, 2)}`
              : t("kpi.none")}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface-2/55 p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
            {t("kpi.bestAuc")}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {bestRoc ? bestRoc.auc.toFixed(3) : t("kpi.none")}
          </div>
          <div className="mt-0.5 text-[12px] text-ink-2">
            {bestRoc
              ? `${bestRoc.scheme} · ${bestRoc.classifier}`
              : t("kpi.none")}
          </div>
        </div>
      </div>

      {/* Traced Cohort EEG Sample Journey across every pipeline stage */}
      <SampleJourneyPanel
        steps={experiment.steps}
        experiment={experiment}
        realSamples={variantSamples}
        activeSampleId={activeSampleId}
        onSelectRealSample={setActiveSampleId}
        simulateOpen={true}
        archetype={archetype}
        onSelectArchetype={setArchetype}
      />

      {/* Variant & Primary Measure Selector */}
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <VariantPicker
            names={result.variants.map((v) => v.name)}
            value={variantIndex}
            onChange={setVariantIndex}
          />
          {columns.length > 0 && (
            <Field label={t("measure")} className="w-72">
              <Select
                value={column}
                onChange={(e) => setMeasure(e.target.value)}
              >
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <p className="text-[12px] text-ink-2">
            {t("units", { n: variant.rows.length, columns: columns.length })}
          </p>
        </div>
        {variant.warnings && variant.warnings.length > 0 && (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[12px] text-amber-300">
            {variant.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </Panel>

      {groups.length > 0 && (
        <FigureCard
          title={t("raincloudTitle", { measure: column })}
          caption={
            testRow
              ? t("raincloudCaption", {
                  test: testRow.test,
                  p: (testRow.p_adjusted ?? testRow.p_value ?? NaN).toFixed(4),
                  effect: testRow.effect_name,
                  size: (testRow.effect_size ?? NaN).toFixed(2),
                })
              : t("raincloudNoTest")
          }
        >
          {(ref) => (
            <Raincloud
              svgRef={ref}
              groups={groups}
              measure={column}
              pair={pair}
              stars={
                testRow
                  ? sigStars(testRow.p_adjusted ?? testRow.p_value)
                  : undefined
              }
            />
          )}
        </FigureCard>
      )}

      {effects.length > 0 && (
        <FigureCard title={t("effectsTitle")} caption={t("effectsCaption")}>
          {(ref) => <EffectBars svgRef={ref} rows={effects} />}
        </FigureCard>
      )}

      {rocs.length > 0 && (
        <FigureCard title={t("rocTitle")} caption={t("rocCaption")}>
          {(ref) => (
            <RocAndNullChart
              svgRef={ref}
              series={rocs}
              xLabel={t("fpr")}
              yLabel={t("tpr")}
            />
          )}
        </FigureCard>
      )}

      {imps.map((imp) => (
        <FigureCard
          key={imp.step}
          title={t("impTitle", {
            step: imp.step,
            classifier: imp.classifier,
          })}
          caption={t("impCaption")}
        >
          {(ref) => <FeatureImportanceChart svgRef={ref} items={imp.items} />}
        </FigureCard>
      ))}

      {maps.length > 0 && (
        <FigureCard title={t("topoTitle", { band })} caption={t("topoCaption")}>
          {(ref) => (
            <div>
              <div className="mb-3 flex flex-wrap gap-2">
                {bands.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBand(b)}
                    className={
                      b === band
                        ? "rounded-full bg-[var(--trail-b)] px-3 py-1 text-[12px] font-semibold text-slate-950"
                        : "rounded-full border border-hairline bg-surface-2 px-3 py-1 text-[12px] text-ink"
                    }
                  >
                    {b}
                  </button>
                ))}
              </div>
              <TopographyRow
                svgRef={ref}
                maps={maps}
                band={bands.includes(band) ? band : (bands[0] ?? band)}
              />
            </div>
          )}
        </FigureCard>
      )}

      {psds.length > 0 && (
        <FigureCard title={t("psdTitle")} caption={t("psdCaption")}>
          {(ref) => (
            <PsdChart
              svgRef={ref}
              curves={psds}
              xLabel={t("hz")}
              yLabel={t("logPower")}
            />
          )}
        </FigureCard>
      )}

      {conn && (
        <FigureCard
          title={t("chordTitle", {
            metric: conn.metric,
            band: conn.band,
            label: conn.label,
          })}
          caption={t("connCaption", { n: conn.n_windows })}
        >
          {(ref) => (
            <div>
              {conns.length > 1 && (
                <Select
                  className="mb-3 h-8 w-72 text-[13px]"
                  value={connIndex}
                  onChange={(e) => setConnIndex(Number(e.target.value))}
                >
                  {conns.map((c, i) => (
                    <option key={`${c.label}-${c.band}-${c.metric}`} value={i}>
                      {`${c.label} · ${c.band} · ${c.metric}`}
                    </option>
                  ))}
                </Select>
              )}
              <HeadConnectivityChart svgRef={ref} matrix={conn} />
            </div>
          )}
        </FigureCard>
      )}

      {erps.length > 0 && (
        <FigureCard
          title={t("erpTitle", { channel })}
          caption={t("erpCaption")}
        >
          {(ref) => (
            <div>
              <Select
                className="mb-3 h-8 w-40 text-[13px]"
                value={channels.includes(channel) ? channel : channels[0]}
                onChange={(e) => setChannel(e.target.value)}
              >
                {channels.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
              <ErpChart
                svgRef={ref}
                waves={erps}
                channel={channels.includes(channel) ? channel : channels[0]}
                xLabel={t("ms")}
                yLabel={t("uv")}
              />
            </div>
          )}
        </FigureCard>
      )}

      {corr && (
        <FigureCard
          title={t("corrTitle", { method: corr.method })}
          caption={t("corrCaption")}
        >
          {(ref) => <CorrelationMatrixChart svgRef={ref} grid={corr} />}
        </FigureCard>
      )}

      {sgraph && (
        <FigureCard
          title={t("statesTitle", { step: sgraph.step, group: sgraph.group })}
          caption={[
            t("statesCaption", {
              states: sgraph.states.length,
              edges: sgraph.edges.length,
              lag: sgraph.lag,
            }),
            sgraph.states_cut > 0 || sgraph.edges_cut > 0
              ? t("statesCut", {
                  states: sgraph.states_cut,
                  edges: sgraph.edges_cut,
                })
              : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {(ref) => (
            <div>
              {sgraphs.length > 1 && (
                <Select
                  className="mb-3 h-8 w-72 text-[13px]"
                  value={stateIndex}
                  onChange={(e) => setStateIndex(Number(e.target.value))}
                >
                  {sgraphs.map((g, i) => (
                    <option key={`${g.step}-${g.group}`} value={i}>
                      {`${g.step} · ${g.group}`}
                    </option>
                  ))}
                </Select>
              )}
              <StateGraphChart
                svgRef={ref}
                graph={sgraph}
                label={t("statesTitle", {
                  step: sgraph.step,
                  group: sgraph.group,
                })}
                dwellLabel={(id, dwell) =>
                  dwell === null
                    ? t("stateNeverLeft", { id })
                    : t("stateDwell", { id, s: dwell.toFixed(1) })
                }
              />
            </div>
          )}
        </FigureCard>
      )}

      {travels.length > 0 && (
        <FigureCard title={t("travelTitle")} caption={t("travelCaption")}>
          {(ref) => (
            <TravelChart
              svgRef={ref}
              curves={travels}
              xLabel={t("seconds")}
              yLabel={t("distance")}
              lagLabel={t("travelLag")}
            />
          )}
        </FigureCard>
      )}

      {perc && (
        <FigureCard
          title={t("percTitle", { step: perc.step, group: perc.group })}
          caption={t("percCaption", { k: perc.k })}
        >
          {(ref) => (
            <div>
              {percs.length > 1 && (
                <Select
                  className="mb-3 h-8 w-72 text-[13px]"
                  value={percIndex}
                  onChange={(e) => setPercIndex(Number(e.target.value))}
                >
                  {percs.map((c, i) => (
                    <option key={`${c.step}-${c.group}`} value={i}>
                      {`${c.step} · ${c.group}`}
                    </option>
                  ))}
                </Select>
              )}
              <PercolationChart
                svgRef={ref}
                curve={perc}
                xLabel={t("delta")}
                yLabel={t("largestPiece")}
                allLabel={t("allLinks")}
                apartLabel={t("apartLinks")}
              />
            </div>
          )}
        </FigureCard>
      )}

      {cover && (
        <FigureCard
          title={t("coverTitle", { step: cover.step, group: cover.group })}
          caption={t("coverCaption", {
            balls: cover.x.length,
            links: cover.edges.length,
          })}
        >
          {(ref) => (
            <div>
              {covers.length > 1 && (
                <Select
                  className="mb-3 h-8 w-72 text-[13px]"
                  value={graphIndex}
                  onChange={(e) => setGraphIndex(Number(e.target.value))}
                >
                  {covers.map((g, i) => (
                    <option key={`${g.step}-${g.group}`} value={i}>
                      {`${g.step} · ${g.group}`}
                    </option>
                  ))}
                </Select>
              )}
              <CoverGraphChart
                svgRef={ref}
                graph={cover}
                label={t("coverTitle", {
                  step: cover.step,
                  group: cover.group,
                })}
              />
            </div>
          )}
        </FigureCard>
      )}

      {run?.id && <ProbeExplorer parentRunId={run.id} />}
    </div>
  );
}
