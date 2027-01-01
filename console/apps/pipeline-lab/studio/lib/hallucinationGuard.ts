/**
 * Ground-Truth Numeric Hallucination Guard for LLM-polished Methods & Results prose (OPS-0009).
 *
 * Whenever a researcher polishes a grounded Methods & Results draft using a personal LLM
 * subscription (Claude / ChatGPT / Gemini) or a BYOK / local Jev model, this verifier checks
 * that every critical ground-truth number from the actual run ($N$, windows, AUCs, FDR
 * $q$-values, effect sizes) is faithfully preserved without fabrication or drift.
 */

export interface GroundTruthFact {
  label: string;
  value: number;
}

export interface FactCheckItem {
  label: string;
  expected: number;
  status: "verified" | "missing";
  matchedToken?: string;
}

export interface HallucinationReport {
  items: FactCheckItem[];
  verifiedCount: number;
  missingCount: number;
  allVerified: boolean;
  scorePct: number;
}

/** Extract all decimal/integer numeric literals from manuscript text (including `.042` and `< .001`). */
export function extractNumbersFromProse(text: string): {
  raw: string;
  value: number;
  isSubThousandth: boolean;
  isPercent: boolean;
}[] {
  const out: {
    raw: string;
    value: number;
    isSubThousandth: boolean;
    isPercent: boolean;
  }[] = [];
  const subMatches = text.matchAll(/<\s*0?\.001\b/g);
  for (const m of subMatches) {
    out.push({
      raw: m[0],
      value: 0.0005,
      isSubThousandth: true,
      isPercent: false,
    });
  }
  const numRegex =
    /(?<![A-Za-z0-9_])-?(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)%?/g;
  for (const m of text.matchAll(numRegex)) {
    const tok = m[0];
    if (!tok || tok === "." || tok === "-") continue;
    const isPercent = tok.endsWith("%");
    const cleaned = tok.replace(/,/g, "").replace(/%$/, "");
    const num = Number(cleaned);
    if (Number.isFinite(num)) {
      out.push({
        raw: tok,
        value: num,
        isSubThousandth: false,
        isPercent,
      });
    }
  }
  return out;
}

/** Compare a single ground-truth statistic against extracted manuscript numbers within rounding tolerance. */
function matchFact(
  fact: GroundTruthFact,
  extracted: ReturnType<typeof extractNumbersFromProse>
): string | null {
  const target = fact.value;
  const isIntegerFact = Number.isInteger(target) && Math.abs(target) >= 2;

  for (const item of extracted) {
    if (isIntegerFact) {
      if (Math.abs(item.value - target) < 1e-6) return item.raw;
      continue;
    }
    // Small p / q value written as `< .001` or `< 0.001`
    if (target >= 0 && target < 0.001 && item.isSubThousandth) {
      return item.raw;
    }
    // Share written as percentage, e.g. 0.9922 -> 99.2%
    if (
      item.isPercent &&
      target >= 0 &&
      target <= 1 &&
      Math.abs(item.value - target * 100) <= 0.15
    ) {
      return item.raw;
    }
    // Standard 2-to-4 decimal rounding tolerance (e.g. 0.8746 -> 0.875 or 0.87)
    const tol = Math.max(0.0055, Math.abs(target) * 0.006);
    if (Math.abs(item.value - target) <= tol) {
      return item.raw;
    }
  }
  return null;
}

/** Audit an LLM-polished Methods & Results draft against the run's ground-truth numeric facts. */
export function verifyManuscriptGroundTruth(
  prose: string,
  groundTruth: readonly GroundTruthFact[]
): HallucinationReport {
  if (groundTruth.length === 0) {
    return {
      items: [],
      verifiedCount: 0,
      missingCount: 0,
      allVerified: true,
      scorePct: 100,
    };
  }
  const extracted = extractNumbersFromProse(prose);
  const items: FactCheckItem[] = groundTruth.map((fact) => {
    const matched = matchFact(fact, extracted);
    return matched !== null
      ? {
          label: fact.label,
          expected: fact.value,
          status: "verified",
          matchedToken: matched,
        }
      : {
          label: fact.label,
          expected: fact.value,
          status: "missing",
        };
  });
  const verifiedCount = items.filter((i) => i.status === "verified").length;
  const missingCount = items.length - verifiedCount;
  return {
    items,
    verifiedCount,
    missingCount,
    allVerified: missingCount === 0,
    scorePct: Math.round((verifiedCount / items.length) * 100),
  };
}
