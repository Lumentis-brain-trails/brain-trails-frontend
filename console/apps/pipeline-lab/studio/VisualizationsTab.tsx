"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Field, Select, Spinner, EmptyState } from "@/components/ui";
import {
  connectivities,
  erpWaves,
  measureByLabel,
  percolationCurves,
  psdCurves,
  stateGraphs,
  topographies,
  travelCurves,
} from "./lib/charts";
import {
  graphResultOf,
  measureColumns,
  runIsActive,
  unitLabels,
} from "./lib/studio";
import { extractPairwiseRows, sigStars } from "./lib/tables";
import {
  ConnectivityHeatmap,
  CoverGraphChart,
  EffectBars,
  PercolationChart,
  StateGraphChart,
  TravelChart,
  ErpChart,
  PsdChart,
  Raincloud,
  TopographyRow,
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
      <div className="flex items-center gap-3 py-16 text-slate-300">
        <Spinner /> {t("running")}
      </div>
    );
  }
  return <EmptyState title={t("title")} text={t("text")} />;
}

/**
 * Tab 4: publication figures of the selected run — raincloud with paired-subject lines and
 * significance stars, effect sizes, Muse scalp maps, PSD with 1/f fit, connectivity and
 * ERP — each exportable as SVG.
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

  if (!result || result.variants.length === 0) return <NoResult />;
  const variant =
    result.variants[Math.min(variantIndex, result.variants.length - 1)];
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

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <VariantPicker
            names={result.variants.map((v) => v.name)}
            value={variantIndex}
            onChange={setVariantIndex}
          />
          <Field label={t("measure")} className="w-72">
            <Select value={column} onChange={(e) => setMeasure(e.target.value)}>
              {columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-[12px] text-slate-400">
            {t("units", { n: variant.rows.length, columns: columns.length })}
          </p>
        </div>
        {variant.warnings && variant.warnings.length > 0 && (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[12px] text-amber-200">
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

      {maps.length > 0 && (
        <FigureCard title={t("topoTitle", { band })} caption={t("topoCaption")}>
          {(ref) => (
            <div>
              <div className="mb-3 flex gap-2">
                {bands.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBand(b)}
                    className={
                      b === band
                        ? "rounded-full bg-sky-500/80 px-3 py-1 text-[12px] text-white"
                        : "rounded-full bg-white/5 px-3 py-1 text-[12px] text-slate-300"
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
          title={t("connTitle", {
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
              <ConnectivityHeatmap svgRef={ref} matrix={conn} />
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
    </div>
  );
}
