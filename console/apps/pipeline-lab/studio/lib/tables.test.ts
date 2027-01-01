import { describe, expect, test } from "vitest";
import type { LabVariant } from "./types";
import {
  extractCorrelationRows,
  extractDecodingRows,
  extractMixedModelRows,
  extractPairwiseRows,
  formatCorrelationExports,
  formatDecodingExports,
  formatHypothesisExports,
  formatMixedModelExports,
  formatUnitsCsv,
  sigStars,
} from "./tables";

describe("Publication table formatters", () => {
  test("extracts and formats APA Markdown, CSV, and LaTeX booktabs tables", () => {
    const mockVariant = {
      name: "Primary",
      overrides: {},
      columns: [{ name: "spec.alpha", scope: "run" }],
      rows: [
        { person: "P1", session: 1, block: 1, label: "rest", values: [0.42] },
        { person: "P1", session: 1, block: 2, label: "task", values: [0.19] },
      ],
      scores: [
        {
          name: "clf.auc_new_person",
          value: 0.884,
          detail: {
            classifier: "svm_rbf",
            ci_low: 0.81,
            ci_high: 0.95,
            balanced_accuracy: 0.85,
            f1: 0.84,
          },
        },
        { name: "clf.auc_shuffled_new_person", value: 0.498, detail: {} },
        { name: "clf.auc_time_only_new_person", value: 0.512, detail: {} },
      ],
      observations: [],
      warnings: [],
      graphs: [],
      statistics: {
        pairwise: [
          {
            measure: "spec.alpha",
            test: "paired_t",
            label_a: "rest",
            label_b: "task",
            n_a: 12,
            n_b: 12,
            n_paired: 12,
            mean_a: 0.412,
            sd_a: 0.08,
            mean_b: 0.195,
            sd_b: 0.06,
            difference: 0.217,
            ci_low: 0.15,
            ci_high: 0.28,
            statistic: 6.42,
            df: 11,
            p_value: 0.00005,
            p_adjusted: 0.0002,
            significant: true,
            effect_name: "cohens_dz",
            effect_size: 1.85,
          },
        ],
      },
      mixed_models: {
        models: [
          {
            measure: "spec.alpha",
            icc: 0.72,
            r2_marginal: 0.38,
            r2_conditional: 0.83,
            condition_q_fdr: 0.0004,
            fixed_effects: [
              {
                term: "condition[task vs rest]",
                estimate: -0.217,
                se: 0.031,
                t_value: -7.0,
                df: 21,
                p_value: 0.0001,
              },
            ],
          },
        ],
      },
    } as unknown as LabVariant;

    const pw = extractPairwiseRows(mockVariant);
    expect(pw.length).toBe(1);
    const hyp = formatHypothesisExports(pw);
    expect(hyp.markdown).toContain("`spec.alpha`");
    expect(hyp.markdown).toContain("< .001***");
    expect(hyp.latex).toContain("\\toprule");
    expect(hyp.csv).toContain("spec.alpha,rest,task");

    const lmm = extractMixedModelRows(mockVariant);
    expect(lmm.length).toBe(1);
    const lmmExp = formatMixedModelExports(lmm);
    expect(lmmExp.latex).toContain("\\beta");
    expect(lmmExp.csv).toContain("condition[task vs rest]");

    const dec = extractDecodingRows([mockVariant]);
    expect(dec[0].classifier).toBe("svm_rbf");
    expect(dec[0].shuffled_null).toBe(0.498);
    const decExp = formatDecodingExports(dec);
    expect(decExp.latex).toContain("Shuffled Null");

    const corrVariant = {
      ...mockVariant,
      mixed_models: {
        correlations: {
          pairs: [
            {
              var_a: "spec.alpha",
              var_b: "sleep",
              n: 20,
              r: 0.54,
              p_value: 0.008,
              q_fdr: 0.02,
            },
          ],
        },
      },
    } as unknown as LabVariant;
    const corrRows = extractCorrelationRows(corrVariant);
    expect(corrRows).toHaveLength(1);
    expect(formatCorrelationExports(corrRows, "partial").markdown).toContain(
      "`spec.alpha`"
    );

    const unitsCsv = formatUnitsCsv(mockVariant);
    expect(unitsCsv).toContain("person,session,block,label,spec.alpha");
    expect(sigStars(0.02)).toBe("*");
    expect(sigStars(0.005)).toBe("**");
    expect(sigStars(0.2)).toBe("");
  });
});
