"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import { fileSlug, graphResultOf } from "./lib/studio";
import { downloadTextArtifact } from "./lib/svgExport";
import {
  extractDecodingRows,
  extractMixedModelRows,
  extractPairwiseRows,
  fmtNum,
  fmtP,
  formatHypothesisExports,
  formatMixedModelExports,
  formatUnitsCsv,
  sigStars,
} from "./lib/tables";
import { CopyButton, Panel } from "./shared";
import { useStudio } from "./StudioContext";
import { NoResult, VariantPicker } from "./VisualizationsTab";

/** The three exports of a publication table: LaTeX, APA Markdown, CSV download. */
function ExportButtons({
  exports,
  name,
}: {
  exports: { markdown: string; csv: string; latex: string };
  name: string;
}) {
  const t = useTranslations("console.pipelineLab.studio.tables");
  return (
    <div className="flex flex-wrap gap-2">
      <CopyButton text={exports.latex} label={t("copyLatex")} />
      <CopyButton text={exports.markdown} label={t("copyApa")} />
      <Button
        variant="secondary"
        size="sm"
        onClick={() =>
          downloadTextArtifact(
            `${fileSlug(name)}.csv`,
            exports.csv,
            "text/csv;charset=utf-8"
          )
        }
      >
        {t("downloadCsv")}
      </Button>
    </div>
  );
}

const TH =
  "py-2 pr-4 text-left text-[12px] font-medium text-slate-400 whitespace-nowrap";
const TD = "py-1.5 pr-4 text-[13px] whitespace-nowrap tabular-nums";

/**
 * Tab 5: the run's numbers as tables — person-aggregated hypothesis tests, linear mixed
 * models (fixed effects, ICC, R²), decoding benchmarks across variants, and the unit-level
 * data matrix — each copyable as LaTeX `booktabs` or APA Markdown, or downloadable as CSV.
 */
export function TablesTab() {
  const t = useTranslations("console.pipelineLab.studio.tables");
  const { run } = useStudio();
  const result = graphResultOf(run);
  const [variantIndex, setVariantIndex] = useState(0);
  if (!result || result.variants.length === 0) return <NoResult />;
  const variant =
    result.variants[Math.min(variantIndex, result.variants.length - 1)];
  const pairwise = extractPairwiseRows(variant);
  const lmm = extractMixedModelRows(variant);
  const decoding = extractDecodingRows(result.variants);
  const title = run?.title ?? "run";

  return (
    <div className="space-y-6">
      <VariantPicker
        names={result.variants.map((v) => v.name)}
        value={variantIndex}
        onChange={setVariantIndex}
      />

      <Panel
        title={t("hypothesisTitle")}
        action={
          pairwise.length > 0 && (
            <ExportButtons
              exports={formatHypothesisExports(pairwise)}
              name={`${title}-tests`}
            />
          )
        }
      >
        {pairwise.length === 0 ? (
          <p className="text-[13px] text-slate-400">{t("hypothesisEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {(
                    [
                      "measure",
                      "test",
                      "contrast",
                      "n",
                      "difference",
                      "ci",
                      "statistic",
                      "p",
                      "q",
                      "effect",
                    ] as const
                  ).map((h) => (
                    <th key={h} className={TH}>
                      {t(`cols.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pairwise.map((r) => (
                  <tr
                    key={`${r.measure}-${r.label_a}-${r.label_b}`}
                    className="border-t border-white/5"
                  >
                    <td className={TD}>{r.measure}</td>
                    <td className={TD}>{r.test}</td>
                    <td className={TD}>{`${r.label_a} − ${r.label_b}`}</td>
                    <td className={TD}>{r.n_paired || `${r.n_a}/${r.n_b}`}</td>
                    <td className={TD}>{fmtNum(r.difference)}</td>
                    <td
                      className={TD}
                    >{`[${fmtNum(r.ci_low)}, ${fmtNum(r.ci_high)}]`}</td>
                    <td className={TD}>
                      {r.df !== null
                        ? `${fmtNum(r.statistic, 2)} (${fmtNum(r.df, 1)})`
                        : fmtNum(r.statistic, 2)}
                    </td>
                    <td className={TD}>{fmtP(r.p_value)}</td>
                    <td className={TD}>
                      {fmtP(r.p_adjusted)} {sigStars(r.p_adjusted)}
                    </td>
                    <td
                      className={TD}
                    >{`${r.effect_name} = ${fmtNum(r.effect_size, 2)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title={t("lmmTitle")}
        action={
          lmm.length > 0 && (
            <ExportButtons
              exports={formatMixedModelExports(lmm)}
              name={`${title}-lmm`}
            />
          )
        }
      >
        {lmm.length === 0 ? (
          <p className="text-[13px] text-slate-400">{t("lmmEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {(
                    [
                      "measure",
                      "term",
                      "estimate",
                      "se",
                      "t",
                      "df",
                      "p",
                      "q",
                      "icc",
                      "r2m",
                      "r2c",
                    ] as const
                  ).map((h) => (
                    <th key={h} className={TH}>
                      {t(`cols.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lmm.map((r) => (
                  <tr
                    key={`${r.measure}-${r.term}`}
                    className="border-t border-white/5"
                  >
                    <td className={TD}>{r.measure}</td>
                    <td className={TD}>{r.term}</td>
                    <td className={TD}>{fmtNum(r.estimate)}</td>
                    <td className={TD}>{fmtNum(r.se)}</td>
                    <td className={TD}>{fmtNum(r.t_value, 2)}</td>
                    <td className={TD}>{fmtNum(r.df, 1)}</td>
                    <td className={TD}>{fmtP(r.p_value)}</td>
                    <td className={TD}>
                      {fmtP(r.q_fdr)} {sigStars(r.q_fdr)}
                    </td>
                    <td className={TD}>{fmtNum(r.icc, 2)}</td>
                    <td className={TD}>{fmtNum(r.r2_marginal, 2)}</td>
                    <td className={TD}>{fmtNum(r.r2_conditional, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title={t("decodingTitle")}>
        {decoding.length === 0 ? (
          <p className="text-[13px] text-slate-400">{t("decodingEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {(
                    [
                      "variant",
                      "scheme",
                      "classifier",
                      "auc",
                      "ci",
                      "bacc",
                      "f1",
                      "shuffled",
                      "timeOnly",
                    ] as const
                  ).map((h) => (
                    <th key={h} className={TH}>
                      {t(`cols.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {decoding.map((r) => (
                  <tr
                    key={`${r.variant}-${r.metric}-${r.classifier}`}
                    className="border-t border-white/5"
                  >
                    <td className={TD}>{r.variant}</td>
                    <td className={TD}>{r.metric}</td>
                    <td className={TD}>{r.classifier}</td>
                    <td className={TD}>{fmtNum(r.auc)}</td>
                    <td
                      className={TD}
                    >{`[${fmtNum(r.ci_low)}, ${fmtNum(r.ci_high)}]`}</td>
                    <td className={TD}>{fmtNum(r.balanced_accuracy)}</td>
                    <td className={TD}>{fmtNum(r.f1)}</td>
                    <td className={TD}>{fmtNum(r.shuffled_null)}</td>
                    <td className={TD}>{fmtNum(r.time_only_null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title={t("unitsTitle")}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadTextArtifact(
                `${fileSlug(title)}-units.csv`,
                formatUnitsCsv(variant),
                "text/csv;charset=utf-8"
              )
            }
          >
            {t("downloadCsv")}
          </Button>
        }
      >
        <p className="text-[13px] text-slate-400">
          {t("unitsText", {
            rows: variant.rows.length,
            columns: variant.columns.length,
          })}
        </p>
      </Panel>
    </div>
  );
}
