/**
 * Publication-ready table formatters (APA 7th Markdown, CSV, and LaTeX `booktabs`) (OPS-0009).
 */
import type { LabVariant } from "./types";

export interface PairwiseStatRow {
  measure: string;
  test: string;
  label_a: string;
  label_b: string;
  n_a: number;
  n_b: number;
  n_paired: number;
  mean_a: number | null;
  sd_a: number | null;
  mean_b: number | null;
  sd_b: number | null;
  difference: number | null;
  ci_low: number | null;
  ci_high: number | null;
  statistic: number | null;
  df: number | null;
  p_value: number | null;
  p_adjusted: number | null;
  significant: boolean;
  effect_name: string;
  effect_size: number | null;
}

export interface MixedModelFixedRow {
  measure: string;
  term: string;
  estimate: number;
  se: number;
  t_value: number;
  df: number;
  p_value: number;
  q_fdr: number | null;
  icc: number;
  r2_marginal: number;
  r2_conditional: number;
}

export interface DecodingBenchmarkRow {
  variant: string;
  metric: string;
  classifier: string;
  auc: number | null;
  ci_low: number | null;
  ci_high: number | null;
  balanced_accuracy: number | null;
  f1: number | null;
  shuffled_null: number | null;
  time_only_null: number | null;
}

export function fmtNum(value: number | null | undefined, digits = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(digits);
}

export function fmtP(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return "—";
  if (p < 0.001) return "< .001";
  return p.toFixed(3);
}

export function sigStars(q: number | null | undefined): string {
  if (q === null || q === undefined || !Number.isFinite(q)) return "";
  if (q < 0.001) return "***";
  if (q < 0.01) return "**";
  if (q < 0.05) return "*";
  return "";
}

function texEscape(text: string): string {
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&_#%{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Extract typed pairwise hypothesis-test rows from a completed `LabVariant`. */
export function extractPairwiseRows(variant: LabVariant): PairwiseStatRow[] {
  const stats = variant.statistics as
    { pairwise?: PairwiseStatRow[] } | null | undefined;
  return Array.isArray(stats?.pairwise) ? stats.pairwise : [];
}

/** Extract flattened Linear Mixed-Effects Model rows from a completed `LabVariant`. */
export function extractMixedModelRows(
  variant: LabVariant
): MixedModelFixedRow[] {
  const lmm = variant.mixed_models as
    | {
        models?: {
          measure: string;
          icc: number;
          r2_marginal: number;
          r2_conditional: number;
          condition_q_fdr?: number | null;
          fixed_effects?: {
            term: string;
            estimate: number;
            se: number;
            t_value: number;
            df: number;
            p_value: number;
          }[];
        }[];
      }
    | null
    | undefined;
  if (!Array.isArray(lmm?.models)) return [];
  const rows: MixedModelFixedRow[] = [];
  for (const mod of lmm.models) {
    for (const fx of mod.fixed_effects ?? []) {
      rows.push({
        measure: mod.measure,
        term: fx.term,
        estimate: fx.estimate,
        se: fx.se,
        t_value: fx.t_value,
        df: fx.df,
        p_value: fx.p_value,
        q_fdr: fx.term.startsWith("condition[")
          ? (mod.condition_q_fdr ?? null)
          : null,
        icc: mod.icc,
        r2_marginal: mod.r2_marginal,
        r2_conditional: mod.r2_conditional,
      });
    }
  }
  return rows;
}

/** Extract multi-variant ML decoding benchmark rows across all variants of a run. */
export function extractDecodingRows(
  variants: readonly LabVariant[]
): DecodingBenchmarkRow[] {
  const out: DecodingBenchmarkRow[] = [];
  variants.forEach((v, idx) => {
    const vName = v.name || `Variant ${idx + 1}`;
    const byName = new Map(v.scores.map((s) => [s.name, s]));
    for (const sc of v.scores) {
      if (
        !sc.name.endsWith(".auc_new_person") &&
        !sc.name.endsWith(".auc_personalized")
      ) {
        continue;
      }
      const prefix = sc.name.split(".")[0];
      const scheme = sc.name.endsWith("new_person")
        ? "new_person"
        : "personalized";
      const det = (sc.detail ?? {}) as Record<string, unknown>;
      const shuf =
        byName.get(`${prefix}.auc_shuffled_${scheme}`)?.value ?? null;
      const timeNull =
        byName.get(`${prefix}.auc_time_only_${scheme}`)?.value ?? null;
      out.push({
        variant: vName,
        metric: scheme,
        classifier: String(det.classifier ?? "logistic"),
        auc: sc.value ?? null,
        ci_low: typeof det.ci_low === "number" ? det.ci_low : null,
        ci_high: typeof det.ci_high === "number" ? det.ci_high : null,
        balanced_accuracy:
          typeof det.balanced_accuracy === "number"
            ? det.balanced_accuracy
            : null,
        f1: typeof det.f1 === "number" ? det.f1 : null,
        shuffled_null: shuf,
        time_only_null: timeNull,
      });
    }
  });
  return out;
}

/** Format pairwise hypothesis tests as APA Markdown, CSV, and LaTeX `booktabs`. */
export function formatHypothesisExports(
  rows: readonly PairwiseStatRow[],
  caption = "Person-aggregated inferential comparisons across EEG measures."
): { markdown: string; csv: string; latex: string } {
  const mdHeader =
    "| Measure | Contrast | Test | Mean A (SD) | Mean B (SD) | Stat (df) | Effect | p | q (adj) |\n" +
    "| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |";
  const mdBody = rows.map((r) => {
    const stars = sigStars(r.p_adjusted);
    return `| \`${r.measure}\` | ${r.label_a} vs ${r.label_b} | ${r.test} | ${fmtNum(r.mean_a)} (${fmtNum(r.sd_a)}) | ${fmtNum(r.mean_b)} (${fmtNum(r.sd_b)}) | ${fmtNum(r.statistic, 2)} (${fmtNum(r.df, 1)}) | ${r.effect_name} = ${fmtNum(r.effect_size)} | ${fmtP(r.p_value)} | ${fmtP(r.p_adjusted)}${stars} |`;
  });

  const csvCols = [
    "measure",
    "label_a",
    "label_b",
    "test",
    "n_a",
    "n_b",
    "n_paired",
    "mean_a",
    "sd_a",
    "mean_b",
    "sd_b",
    "difference",
    "ci_low",
    "ci_high",
    "statistic",
    "df",
    "p_value",
    "p_adjusted",
    "effect_name",
    "effect_size",
    "significant",
  ] as const;
  const csvLines = [
    csvCols.join(","),
    ...rows.map((r) => csvCols.map((k) => csvCell(r[k])).join(",")),
  ];

  const texRows = rows.map(
    (r) =>
      `    ${texEscape(r.measure)} & ${texEscape(`${r.label_a} vs ${r.label_b}`)} & ${texEscape(r.test)} & ${fmtNum(r.mean_a)} & ${fmtNum(r.mean_b)} & ${fmtNum(r.statistic, 2)} & ${fmtNum(r.effect_size)} & ${texEscape(fmtP(r.p_adjusted))} \\\\`
  );
  const latex = [
    "\\begin{table}[htbp]",
    "  \\centering",
    `  \\caption{${texEscape(caption)}}`,
    "  \\begin{tabular}{lllrrrrr}",
    "    \\toprule",
    "    Measure & Contrast & Test & $M_A$ & $M_B$ & Stat & Effect & $q_{\\text{adj}}$ \\\\",
    "    \\midrule",
    ...texRows,
    "    \\bottomrule",
    "  \\end{tabular}",
    "\\end{table}",
  ].join("\n");

  return {
    markdown: [mdHeader, ...mdBody].join("\n"),
    csv: csvLines.join("\n"),
    latex,
  };
}

/** Format Linear Mixed-Effects Model parameters as Markdown, CSV, and LaTeX `booktabs`. */
export function formatMixedModelExports(rows: readonly MixedModelFixedRow[]): {
  markdown: string;
  csv: string;
  latex: string;
} {
  const mdHeader =
    "| Measure | Term | Beta (SE) | t (df) | p | q (FDR) | Subject ICC | R2m / R2c |\n" +
    "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |";
  const mdBody = rows.map(
    (r) =>
      `| \`${r.measure}\` | ${r.term} | ${fmtNum(r.estimate)} (${fmtNum(r.se)}) | ${fmtNum(r.t_value, 2)} (${fmtNum(r.df, 1)}) | ${fmtP(r.p_value)} | ${fmtP(r.q_fdr)} | ${fmtNum(r.icc, 2)} | ${fmtNum(r.r2_marginal, 2)} / ${fmtNum(r.r2_conditional, 2)} |`
  );

  const csvLines = [
    "measure,term,estimate,se,t_value,df,p_value,q_fdr,icc,r2_marginal,r2_conditional",
    ...rows.map((r) =>
      [
        r.measure,
        r.term,
        r.estimate,
        r.se,
        r.t_value,
        r.df,
        r.p_value,
        r.q_fdr,
        r.icc,
        r.r2_marginal,
        r.r2_conditional,
      ]
        .map(csvCell)
        .join(",")
    ),
  ];

  const texRows = rows.map(
    (r) =>
      `    ${texEscape(r.measure)} & ${texEscape(r.term)} & ${fmtNum(r.estimate)} & ${fmtNum(r.se)} & ${fmtNum(r.t_value, 2)} & ${texEscape(fmtP(r.p_value))} & ${fmtNum(r.icc, 2)} \\\\`
  );
  const latex = [
    "\\begin{table}[htbp]",
    "  \\centering",
    "  \\caption{Profiled-REML Linear Mixed-Effects Model parameter estimates.}",
    "  \\begin{tabular}{llrrrrr}",
    "    \\toprule",
    "    Measure & Fixed Effect & $\\beta$ & SE & $t$ & $p$ & ICC \\\\",
    "    \\midrule",
    ...texRows,
    "    \\bottomrule",
    "  \\end{tabular}",
    "\\end{table}",
  ].join("\n");

  return {
    markdown: [mdHeader, ...mdBody].join("\n"),
    csv: csvLines.join("\n"),
    latex,
  };
}

/** Export a variant's pseudonymised unit-level data matrix as CSV. */
export function formatUnitsCsv(variant: LabVariant): string {
  const colNames = variant.columns.map((c) => c.name);
  const header = ["person", "session", "block", "label", ...colNames]
    .map(csvCell)
    .join(",");
  const lines = variant.rows.map((u) =>
    [
      u.person,
      u.session ?? "",
      u.block ?? "",
      u.label ?? "",
      ...colNames.map((_, idx) => u.values[idx] ?? ""),
    ]
      .map(csvCell)
      .join(",")
  );
  return [header, ...lines].join("\n");
}

export interface CorrelationStatRow {
  var_a: string;
  var_b: string;
  n: number;
  r: number;
  p_value: number;
  q_fdr: number | null;
}

/** Extract correlation / partial-correlation pairs from `mixed_models`. */
export function extractCorrelationRows(
  variant: LabVariant
): CorrelationStatRow[] {
  const lmm = variant.mixed_models as
    { correlations?: { pairs?: CorrelationStatRow[] } } | null | undefined;
  return Array.isArray(lmm?.correlations?.pairs) ? lmm.correlations.pairs : [];
}

/** Format correlation pairs as APA Markdown, CSV, and LaTeX `booktabs`. */
export function formatCorrelationExports(
  rows: readonly CorrelationStatRow[],
  method = "pearson"
): { markdown: string; csv: string; latex: string } {
  const mdHeader =
    "| Variable A | Variable B | n | r | p | q (FDR) |\n" +
    "| :--- | :--- | :---: | :---: | :---: | :---: |";
  const mdBody = rows.map(
    (r) =>
      `| \`${r.var_a}\` | \`${r.var_b}\` | ${r.n} | ${fmtNum(r.r)} | ${fmtP(r.p_value)} | ${fmtP(r.q_fdr)}${sigStars(r.q_fdr)} |`
  );
  const csvLines = [
    "var_a,var_b,n,r,p_value,q_fdr",
    ...rows.map((r) =>
      [r.var_a, r.var_b, r.n, r.r, r.p_value, r.q_fdr].map(csvCell).join(",")
    ),
  ];
  const texRows = rows.map(
    (r) =>
      `    ${texEscape(r.var_a)} & ${texEscape(r.var_b)} & ${r.n} & ${fmtNum(r.r)} & ${texEscape(fmtP(r.p_value))} & ${texEscape(fmtP(r.q_fdr))} \\\\`
  );
  const latex = [
    "\\begin{table}[htbp]",
    "  \\centering",
    `  \\caption{${texEscape(`Bivariate/partial (${method}) correlation matrix across EEG measures and covariates.`)}}`,
    "  \\begin{tabular}{llrrrr}",
    "    \\toprule",
    "    Variable A & Variable B & $n$ & $r$ & $p$ & $q_{\\text{FDR}}$ \\\\",
    "    \\midrule",
    ...texRows,
    "    \\bottomrule",
    "  \\end{tabular}",
    "\\end{table}",
  ].join("\n");
  return {
    markdown: [mdHeader, ...mdBody].join("\n"),
    csv: csvLines.join("\n"),
    latex,
  };
}

/** Format Multi-Classifier Decoding benchmarks as APA Markdown, CSV, and LaTeX `booktabs`. */
export function formatDecodingExports(rows: readonly DecodingBenchmarkRow[]): {
  markdown: string;
  csv: string;
  latex: string;
} {
  const mdHeader =
    "| Variant | Scheme | Classifier | ROC-AUC | 95% CI | Bal. Acc | F1 | Shuffled Null | Time Null |\n" +
    "| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |";
  const mdBody = rows.map(
    (r) =>
      `| ${r.variant} | ${r.metric} | \`${r.classifier}\` | ${fmtNum(r.auc)} | [${fmtNum(r.ci_low)}, ${fmtNum(r.ci_high)}] | ${fmtNum(r.balanced_accuracy)} | ${fmtNum(r.f1)} | ${fmtNum(r.shuffled_null)} | ${fmtNum(r.time_only_null)} |`
  );
  const csvLines = [
    "variant,scheme,classifier,auc,ci_low,ci_high,balanced_accuracy,f1,shuffled_null,time_only_null",
    ...rows.map((r) =>
      [
        r.variant,
        r.metric,
        r.classifier,
        r.auc,
        r.ci_low,
        r.ci_high,
        r.balanced_accuracy,
        r.f1,
        r.shuffled_null,
        r.time_only_null,
      ]
        .map(csvCell)
        .join(",")
    ),
  ];
  const texRows = rows.map(
    (r) =>
      `    ${texEscape(r.variant)} & ${texEscape(r.metric)} & ${texEscape(r.classifier)} & ${fmtNum(r.auc)} & ${fmtNum(r.balanced_accuracy)} & ${fmtNum(r.f1)} & ${fmtNum(r.shuffled_null)} \\\\`
  );
  const latex = [
    "\\begin{table}[htbp]",
    "  \\centering",
    "  \\caption{Cross-validated neural decoding benchmark and leak-free null checks.}",
    "  \\begin{tabular}{lllrrrr}",
    "    \\toprule",
    "    Variant & Scheme & Classifier & AUC & Bal. Acc & F1 & Shuffled Null \\\\",
    "    \\midrule",
    ...texRows,
    "    \\bottomrule",
    "  \\end{tabular}",
    "\\end{table}",
  ].join("\n");
  return {
    markdown: [mdHeader, ...mdBody].join("\n"),
    csv: csvLines.join("\n"),
    latex,
  };
}
