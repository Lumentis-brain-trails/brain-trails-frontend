import { describe, expect, test } from "vitest";
import { verifyManuscriptGroundTruth } from "./hallucinationGuard";

describe("Ground-truth numeric hallucination guard", () => {
  test("verifies preserved integers, rounded decimals, percentages, and < .001 p-values", () => {
    const facts = [
      { label: "Participants (N)", value: 18 },
      { label: "Analysis Windows", value: 1440 },
      { label: "gate.kept_share", value: 0.9421 },
      { label: "clf.auc_new_person", value: 0.8764 },
      { label: "spec.alpha q_fdr", value: 0.0002 },
    ];
    const faithfulDraft =
      "Across N = 18 participants (1,440 analysis windows, with 94.2% retained after artefact gating), " +
      "cross-participant ROC-AUC reached 0.88, and relative alpha power differed significantly (FDR q < .001).";

    const report = verifyManuscriptGroundTruth(faithfulDraft, facts);
    expect(report.allVerified).toBe(true);
    expect(report.scorePct).toBe(100);

    const hallucinatedDraft =
      "Across N = 45 participants (2,000 windows), ROC-AUC reached 0.99 (q = 0.04).";
    const badReport = verifyManuscriptGroundTruth(hallucinatedDraft, facts);
    expect(badReport.allVerified).toBe(false);
    expect(badReport.missingCount).toBe(5);
  });
});
