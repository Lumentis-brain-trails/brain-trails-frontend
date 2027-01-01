"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Input, cn } from "@/components/ui";
import { fileSlug, graphResultOf } from "./lib/studio";
import { downloadTextArtifact } from "./lib/svgExport";
import {
  extractCorrelationRows,
  extractDecodingRows,
  extractMixedModelRows,
  extractPairwiseRows,
  fmtNum,
  fmtP,
  formatCorrelationExports,
  formatDecodingExports,
  formatHypothesisExports,
  formatMixedModelExports,
  formatUnitsCsv,
  sigStars,
} from "./lib/tables";
import { CopyButton, Panel } from "./shared";
import { useStudio } from "./StudioContext";
import { NoResult, VariantPicker } from "./VisualizationsTab";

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
  "py-2 pr-4 text-left text-[11.5px] font-semibold text-ink-2 whitespace-nowrap";
const TD = "py-2 pr-4 text-[13px] whitespace-nowrap tabular-nums";

/**
 * Tab 5: Interactive publication tables — Hypothesis tests, Profiled-REML Mixed Models,
 * Bivariate/Partial Correlations, Decoding Benchmarks across variants, and an interactive
 * Pseudonymised Unit Data Explorer — with search, significance filtering, and 1-click
 * LaTeX `booktabs`, APA Markdown, and CSV exports.
 */
export function TablesTab() {
  const t = useTranslations("console.pipelineLab.studio.tables");
  const { run } = useStudio();
  const result = graphResultOf(run);
  const [variantIndex, setVariantIndex] = useState(0);
  const [filterText, setFilterText] = useState("");
  const [sigOnly, setSigOnly] = useState(false);

  if (!result || result.variants.length === 0) return <NoResult />;
  const variant =
    result.variants[Math.min(variantIndex, result.variants.length - 1)];
  const query = filterText.trim().toLowerCase();

  const allPairwise = extractPairwiseRows(variant);
  const pairwise = allPairwise.filter((r) => {
    if (query && !r.measure.toLowerCase().includes(query)) return false;
    if (sigOnly && (r.p_adjusted ?? r.p_value ?? 1) >= 0.05) return false;
    return true;
  });

  const allLmm = extractMixedModelRows(variant);
  const lmm = allLmm.filter((r) => {
    if (
      query &&
      !r.measure.toLowerCase().includes(query) &&
      !r.term.toLowerCase().includes(query)
    )
      return false;
    if (sigOnly && (r.q_fdr ?? r.p_value) >= 0.05) return false;
    return true;
  });

  const allCorr = extractCorrelationRows(variant);
  const corrRows = allCorr.filter((r) => {
    if (
      query &&
      !r.var_a.toLowerCase().includes(query) &&
      !r.var_b.toLowerCase().includes(query)
    )
      return false;
    if (sigOnly && (r.q_fdr ?? r.p_value) >= 0.05) return false;
    return true;
  });

  const decoding = extractDecodingRows(result.variants);
  const title = run?.title || "run";
  const previewCols = variant.columns.slice(0, 10);
  const previewRows = variant.rows.slice(0, 50);

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <VariantPicker
            names={result.variants.map((v) => v.name)}
            value={variantIndex}
            onChange={setVariantIndex}
          />
          <Input
            className="h-9 w-64 text-[13px]"
            placeholder={t("searchPlaceholder")}
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-hairline bg-surface px-3 text-[12.5px] font-medium text-ink">
            <input
              type="checkbox"
              checked={sigOnly}
              onChange={(e) => setSigOnly(e.target.checked)}
            />
            {t("sigOnly")}
          </label>
        </div>
      </Panel>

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
          <p className="text-[13px] text-ink-2">{t("hypothesisEmpty")}</p>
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
                {pairwise.map((r) => {
                  const isSig = (r.p_adjusted ?? r.p_value ?? 1) < 0.05;
                  return (
                    <tr
                      key={`${r.measure}-${r.label_a}-${r.label_b}`}
                      className={cn(
                        "border-t border-hairline transition-colors hover:bg-surface/60",
                        isSig && "bg-emerald-500/5"
                      )}
                    >
                      <td className={cn(TD, "font-mono font-medium")}>
                        {r.measure}
                      </td>
                      <td className={TD}>{r.test}</td>
                      <td className={TD}>{`${r.label_a} − ${r.label_b}`}</td>
                      <td className={TD}>
                        {r.n_paired || `${r.n_a}/${r.n_b}`}
                      </td>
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
                      <td
                        className={cn(
                          TD,
                          isSig && "font-semibold text-emerald-400"
                        )}
                      >
                        {fmtP(r.p_adjusted)} {sigStars(r.p_adjusted)}
                      </td>
                      <td
                        className={TD}
                      >{`${r.effect_name} = ${fmtNum(r.effect_size, 2)}`}</td>
                    </tr>
                  );
                })}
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
          <p className="text-[13px] text-ink-2">{t("lmmEmpty")}</p>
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
                    className="border-t border-hairline transition-colors hover:bg-surface/60"
                  >
                    <td className={cn(TD, "font-mono font-medium")}>
                      {r.measure}
                    </td>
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

      <Panel
        title={t("corrTitle")}
        action={
          corrRows.length > 0 && (
            <ExportButtons
              exports={formatCorrelationExports(corrRows)}
              name={`${title}-correlations`}
            />
          )
        }
      >
        {corrRows.length === 0 ? (
          <p className="text-[13px] text-ink-2">{t("corrEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {(["varA", "varB", "n", "r", "p", "q"] as const).map((h) => (
                    <th key={h} className={TH}>
                      {t(`cols.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {corrRows.map((r) => (
                  <tr
                    key={`${r.var_a}-${r.var_b}`}
                    className="border-t border-hairline transition-colors hover:bg-surface/60"
                  >
                    <td className={cn(TD, "font-mono")}>{r.var_a}</td>
                    <td className={cn(TD, "font-mono")}>{r.var_b}</td>
                    <td className={TD}>{r.n}</td>
                    <td className={TD}>{fmtNum(r.r)}</td>
                    <td className={TD}>{fmtP(r.p_value)}</td>
                    <td className={TD}>
                      {fmtP(r.q_fdr)} {sigStars(r.q_fdr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title={t("decodingTitle")}
        action={
          decoding.length > 0 && (
            <ExportButtons
              exports={formatDecodingExports(decoding)}
              name={`${title}-decoding`}
            />
          )
        }
      >
        {decoding.length === 0 ? (
          <p className="text-[13px] text-ink-2">{t("decodingEmpty")}</p>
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
                    className="border-t border-hairline transition-colors hover:bg-surface/60"
                  >
                    <td className={TD}>{r.variant}</td>
                    <td className={TD}>{r.metric}</td>
                    <td className={cn(TD, "font-mono")}>{r.classifier}</td>
                    <td className={cn(TD, "font-semibold")}>{fmtNum(r.auc)}</td>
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
        subtitle={t("unitsText", {
          rows: variant.rows.length,
          columns: variant.columns.length,
        })}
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
        {previewRows.length > 0 && (
          <div className="max-h-96 overflow-auto rounded-xl border border-hairline bg-surface">
            <table className="w-full">
              <thead className="sticky top-0 bg-surface-2">
                <tr>
                  {(["person", "session", "block", "label"] as const).map(
                    (h) => (
                      <th key={h} className={cn(TH, "pl-3")}>
                        {t(`cols.${h}`)}
                      </th>
                    )
                  )}
                  {previewCols.map((c) => (
                    <th key={c.name} className={cn(TH, "font-mono")}>
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, idx) => (
                  <tr
                    key={`${row.person}-${row.session}-${row.block}-${idx}`}
                    className="border-t border-hairline hover:bg-surface-2/50"
                  >
                    <td className={cn(TD, "pl-3 font-mono text-[12px]")}>
                      {row.person.slice(0, 8)}
                    </td>
                    <td className={cn(TD, "pl-3")}>{row.session ?? "—"}</td>
                    <td className={cn(TD, "pl-3")}>{row.block ?? "—"}</td>
                    <td className={cn(TD, "pl-3 font-medium")}>
                      {row.label ?? "—"}
                    </td>
                    {previewCols.map((c, cIdx) => (
                      <td key={c.name} className={TD}>
                        {fmtNum(row.values[cIdx] ?? null)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
