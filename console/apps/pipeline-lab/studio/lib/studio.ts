/**
 * Small pure helpers shared by the Research Studio's tabs (OPS-0009).
 */
import type { LabGraphResult, LabRun, LabVariant } from "./types";
import type { GroundTruthFact } from "./hallucinationGuard";

/** The studio's two top-level stages: full-page setup first, then tabbed working mode. */
export type StudioStage = "setup" | "workspace";

/** The studio's five working-mode tabs, shown only after setup completes. */
export const STUDIO_TABS = [
  "cohort",
  "canvas",
  "figures",
  "tables",
  "community",
] as const;

export type StudioTab = (typeof STUDIO_TABS)[number];

/** Whether `value` names a studio tab (for `?tab=` deep links). */
export function isStudioTab(value: unknown): value is StudioTab {
  return (STUDIO_TABS as readonly unknown[]).includes(value);
}

/** A run still owned by the worker: the only state in which the studio polls. */
export function runIsActive(
  run: Pick<LabRun, "status"> | null | undefined
): boolean {
  return run?.status === "queued" || run?.status === "running";
}

/** The step-graph result of a finished run, or null for a form run or a run without one. */
export function graphResultOf(
  run: Pick<LabRun, "status" | "result"> | null | undefined
): LabGraphResult | null {
  const result = run?.result as Partial<LabGraphResult> | null | undefined;
  if (run?.status !== "done" || !result || !Array.isArray(result.variants)) {
    return null;
  }
  return result as LabGraphResult;
}

/** Measure columns a figure can plot: every column of the variant, by name. */
export function measureColumns(
  variant: LabVariant | null | undefined
): string[] {
  return variant ? variant.columns.map((c) => c.name) : [];
}

/** Distinct unit labels of a variant, sorted. */
export function unitLabels(variant: LabVariant | null | undefined): string[] {
  if (!variant) return [];
  const labels = new Set<string>();
  for (const row of variant.rows) if (row.label) labels.add(row.label);
  return [...labels].sort();
}

/**
 * The manuscript's ground-truth list narrowed to `{label, value}` facts the hallucination
 * guard can check; anything without a finite numeric value is dropped.
 */
export function groundTruthFacts(raw: readonly unknown[]): GroundTruthFact[] {
  const facts: GroundTruthFact[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { label, value } = item as { label?: unknown; value?: unknown };
    if (
      typeof label === "string" &&
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      facts.push({ label, value });
    }
  }
  return facts;
}

/** A filesystem-safe slug for exported figure and table filenames. */
export function fileSlug(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "figure";
}

/** Split comma-separated tags into a trimmed, de-duplicated, lower-case list. */
export function parseTags(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
    ),
  ].slice(0, 12);
}
