/**
 * Visual DAG engine for the Brain Trails Research Platform (`research.braintrails.online`, OPS-0009).
 *
 * Manages all 16 Pipeline Lab step kinds, port type-checking (`signal`, `features`,
 * `reduced`, `graph`, `measures`), smart next-step recommendations, topological column
 * layout + Bezier edge geometry, parameter sweeps, and client-side graph validation.
 */
import type { LabGraphExperiment } from "./types";

export type Step = LabGraphExperiment["steps"][number];
export type StepKind = Step["kind"];

/** Data type carried along a wire between two pipeline steps. */
export type PortType = "signal" | "features" | "reduced" | "graph" | "measures";

export type StepCategory =
  "preprocessing" | "encoding" | "neuroscience" | "topology" | "statistics";

export interface StepMeta {
  kind: StepKind;
  category: StepCategory;
  produces: PortType;
  accepts: readonly PortType[];
  multiInput: boolean;
  shortPrefix: string;
  sweepable: readonly string[];
  probeable: readonly string[];
}

export const STEP_META: Record<StepKind, StepMeta> = {
  preprocess: {
    kind: "preprocess",
    category: "preprocessing",
    produces: "signal",
    accepts: [],
    multiInput: false,
    shortPrefix: "prep",
    sweepable: ["low_hz", "high_hz", "notch_hz", "reference"],
    probeable: ["low_hz", "high_hz", "asr_cutoff"],
  },
  quality_gate: {
    kind: "quality_gate",
    category: "preprocessing",
    produces: "features",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "gate",
    sweepable: [],
    probeable: [],
  },
  encode: {
    kind: "encode",
    category: "encoding",
    produces: "features",
    accepts: [],
    multiInput: false,
    shortPrefix: "enc",
    sweepable: ["model"],
    probeable: [],
  },
  join: {
    kind: "join",
    category: "encoding",
    produces: "features",
    accepts: ["features"],
    multiInput: true,
    shortPrefix: "join",
    sweepable: [],
    probeable: [],
  },
  spectral_neuro: {
    kind: "spectral_neuro",
    category: "neuroscience",
    produces: "features",
    accepts: ["signal", "features"],
    multiInput: false,
    shortPrefix: "spec",
    sweepable: [],
    probeable: [],
  },
  connectivity: {
    kind: "connectivity",
    category: "neuroscience",
    produces: "features",
    accepts: ["signal"],
    multiInput: false,
    shortPrefix: "conn",
    sweepable: ["metric"],
    probeable: [],
  },
  erp: {
    kind: "erp",
    category: "neuroscience",
    produces: "measures",
    accepts: ["signal"],
    multiInput: false,
    shortPrefix: "erp",
    sweepable: ["polarity"],
    probeable: ["reject_uv"],
  },
  classical: {
    kind: "classical",
    category: "neuroscience",
    produces: "measures",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "bands",
    sweepable: [],
    probeable: [],
  },
  reduce: {
    kind: "reduce",
    category: "topology",
    produces: "reduced",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "red",
    sweepable: ["scope", "variance", "method", "perplexity"],
    probeable: ["variance", "perplexity"],
  },
  graph: {
    kind: "graph",
    category: "topology",
    produces: "graph",
    accepts: ["reduced"],
    multiInput: false,
    shortPrefix: "map",
    sweepable: ["method", "epsilon", "delta", "k", "scale"],
    probeable: ["epsilon", "delta", "k", "scale"],
  },
  neurometrics: {
    kind: "neurometrics",
    category: "topology",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "nm",
    sweepable: ["fit"],
    probeable: [],
  },
  nf_target: {
    kind: "nf_target",
    category: "topology",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "nf",
    sweepable: ["alpha"],
    probeable: ["alpha"],
  },
  navigation: {
    kind: "navigation",
    category: "topology",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "nav",
    sweepable: ["lam"],
    probeable: ["lam"],
  },
  classify: {
    kind: "classify",
    category: "statistics",
    produces: "measures",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "clf",
    sweepable: ["classifier"],
    probeable: [],
  },
  stats: {
    kind: "stats",
    category: "statistics",
    produces: "measures",
    accepts: ["measures", "features"],
    multiInput: true,
    shortPrefix: "stats",
    sweepable: ["test", "correction"],
    probeable: [],
  },
  mixed_model: {
    kind: "mixed_model",
    category: "statistics",
    produces: "measures",
    accepts: ["measures", "features"],
    multiInput: true,
    shortPrefix: "lmm",
    sweepable: ["correlation"],
    probeable: [],
  },
};

export const ALL_STEP_KINDS: readonly StepKind[] = [
  "preprocess",
  "encode",
  "quality_gate",
  "spectral_neuro",
  "connectivity",
  "erp",
  "classical",
  "join",
  "reduce",
  "graph",
  "neurometrics",
  "navigation",
  "nf_target",
  "classify",
  "stats",
  "mixed_model",
];

export const ENCODE_MODELS = [
  "petrus",
  "band_power",
  "alpha",
  "luna-base",
  "labram-base",
  "cbramod",
  "ubm-tiny",
  "ubm-small",
  "ubm-base",
  "luna-base~random",
  "labram-base~random",
  "cbramod~random",
  "ubm-tiny~random",
  "ubm-small~random",
  "ubm-base~random",
] as const;

export const CLASSIFIERS = [
  "logistic",
  "svm_linear",
  "svm_rbf",
  "lda",
  "random_forest",
] as const;

export const STATS_TESTS = [
  "auto",
  "paired_t",
  "welch_t",
  "wilcoxon",
  "mann_whitney",
  "rm_anova",
  "oneway_anova",
  "friedman",
  "kruskal",
] as const;

export const STATS_CORRECTIONS = [
  "fdr_bh",
  "holm",
  "bonferroni",
  "permutation",
  "none",
] as const;

export const FLAG_REASONS = [
  "contact",
  "gap",
  "blink",
  "eye_movement",
  "muscle_jaw",
  "muscle_forehead",
  "motion",
] as const;

export const COVARIATE_KEYS = ["sleep", "fatigue", "stress", "focus"] as const;

export const MAX_STEPS = 24;
export const MAX_VARIANTS = 6;

/** Visual hex color for each port data type on the DAG canvas. */
export const PORT_COLORS: Record<PortType, string> = {
  signal: "#38bdf8",
  features: "#a78bfa",
  reduced: "#f472b6",
  graph: "#fb923c",
  measures: "#34d399",
};

/** Extract upstream input step IDs for any step kind. */
export function inputsOf(step: Step): string[] {
  if (!("input" in step) || step.input === undefined) return [];
  return Array.isArray(step.input) ? [...step.input] : [step.input];
}

/** Check whether `sourceKind` can feed into `targetKind`. */
export function canConnectKinds(
  sourceKind: StepKind,
  targetKind: StepKind
): boolean {
  const outType = STEP_META[sourceKind].produces;
  return STEP_META[targetKind].accepts.includes(outType);
}

/** Return compatible existing upstream steps that `kind` can wire to. */
export function compatibleSources(
  steps: readonly Step[],
  kind: StepKind,
  excludeId?: string
): Step[] {
  const accepts = STEP_META[kind].accepts;
  if (accepts.length === 0) return [];
  return steps.filter(
    (s) => s.id !== excludeId && accepts.includes(STEP_META[s.kind].produces)
  );
}

/** Suggest the best next step kinds to attach downstream of `step`. */
export function recommendedNextKinds(step: Step): StepKind[] {
  const k = step.kind;
  switch (k) {
    case "preprocess":
      return ["spectral_neuro", "connectivity", "erp"];
    case "encode":
      return ["quality_gate", "spectral_neuro", "classify", "reduce"];
    case "quality_gate":
      return ["spectral_neuro", "classify", "reduce", "classical"];
    case "spectral_neuro":
    case "connectivity":
      return ["stats", "mixed_model", "classify", "reduce"];
    case "erp":
    case "classical":
    case "neurometrics":
    case "navigation":
    case "nf_target":
      return ["stats", "mixed_model"];
    case "join":
      return ["classify", "reduce", "stats"];
    case "reduce":
      return ["graph"];
    case "graph":
      return ["neurometrics", "navigation", "nf_target"];
    case "classify":
    case "stats":
    case "mixed_model":
      return [];
  }
}

/** Generate a clean, collision-free step ID (`spec`, `spec2`, ...). */
export function nextStepId(steps: readonly Step[], kind: StepKind): string {
  const prefix = STEP_META[kind].shortPrefix;
  const taken = new Set(steps.map((s) => s.id));
  if (!taken.has(prefix)) return prefix;
  for (let i = 2; ; i++) {
    const candidate = `${prefix}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Instantiate a new step of `kind` with sensible neuroscience defaults and auto-wiring. */
export function createStep(
  steps: readonly Step[],
  kind: StepKind,
  preferredSourceId?: string
): Step {
  const id = nextStepId(steps, kind);
  const compat = compatibleSources(steps, kind);
  const chosen =
    (preferredSourceId && compat.some((s) => s.id === preferredSourceId)
      ? preferredSourceId
      : compat.at(-1)?.id) ?? "";

  switch (kind) {
    case "preprocess":
      return {
        id,
        kind: "preprocess",
        low_hz: 1.0,
        high_hz: 45.0,
        notch_hz: "both",
        reference: "native",
        blink_correction: true,
        asr: false,
        asr_cutoff: 12.0,
        reject_flags: ["contact", "gap"],
      };
    case "quality_gate":
      return {
        id,
        kind: "quality_gate",
        input: chosen,
        reject: [
          "contact",
          "gap",
          "eye_movement",
          "muscle_jaw",
          "muscle_forehead",
          "motion",
        ],
      };
    case "encode":
      return { id, kind: "encode", model: "band_power" };
    case "join":
      return {
        id,
        kind: "join",
        input: compat.slice(-2).map((s) => s.id),
      };
    case "spectral_neuro":
      return { id, kind: "spectral_neuro", input: chosen };
    case "connectivity":
      return {
        id,
        kind: "connectivity",
        input: chosen,
        metric: "wpli",
        bands: ["theta", "alpha", "beta"],
      };
    case "erp":
      return {
        id,
        kind: "erp",
        input: chosen,
        event_type: "stimulus",
        tmin_ms: -200,
        tmax_ms: 800,
        win_start_ms: 200,
        win_end_ms: 350,
        polarity: "negative",
        reject_uv: 120,
      };
    case "classical":
      return { id, kind: "classical", input: chosen };
    case "reduce":
      return {
        id,
        kind: "reduce",
        input: chosen,
        scope: "run",
        variance: 0.9,
        method: "pca",
        perplexity: 30,
      };
    case "graph":
      return {
        id,
        kind: "graph",
        input: chosen,
        method: "cknn",
        epsilon: null,
        delta: null,
        k: 12,
        scale: 1.0,
      };
    case "neurometrics":
      return {
        id,
        kind: "neurometrics",
        input: chosen,
        measures: [
          "entropy",
          "recurrence",
          "diameter",
          "stretching",
          "occupancy_entropy",
          "surprisal",
        ],
        fit: "full",
      };
    case "nf_target":
      return {
        id,
        kind: "nf_target",
        input: chosen,
        score: "d_prime",
        alpha: 1.0,
      };
    case "navigation":
      return {
        id,
        kind: "navigation",
        input: chosen,
        lam: 4.0,
        temperature: 0.08,
        target: "a",
      };
    case "classify":
      return {
        id,
        kind: "classify",
        input: chosen,
        classifier: "logistic",
        validation: ["new_person", "personalized"],
      };
    case "stats":
      return {
        id,
        kind: "stats",
        input: chosen ? [chosen] : [],
        test: "auto",
        correction: "fdr_bh",
        alpha: 0.05,
        permutations: 2000,
      };
    case "mixed_model":
      return {
        id,
        kind: "mixed_model",
        input: chosen ? [chosen] : [],
        include_session: true,
        covariates: ["sleep", "fatigue", "stress", "focus"],
        correlation: "pearson",
      };
  }
}

/** Update fields on step `id`; renaming `id` rewrites all downstream wires automatically. */
export function updateStepInDag(
  steps: readonly Step[],
  id: string,
  patch: Record<string, unknown>
): Step[] {
  const newId =
    typeof patch.id === "string" && patch.id.trim() && patch.id !== id
      ? patch.id.trim()
      : null;
  return steps.map((step) => {
    let next = (step.id === id ? { ...step, ...patch } : step) as Step;
    if (newId && "input" in next && next.input !== undefined) {
      const inp = next.input;
      next = {
        ...next,
        input: Array.isArray(inp)
          ? inp.map((x) => (x === id ? newId : x))
          : inp === id
            ? newId
            : inp,
      } as Step;
    }
    return next;
  });
}

/** Wire `sourceId -> targetId` if port types are compatible, maintaining topological order. */
export function connectStepsInDag(
  steps: readonly Step[],
  sourceId: string,
  targetId: string
): Step[] {
  if (sourceId === targetId) return [...steps];
  const src = steps.find((s) => s.id === sourceId);
  const dst = steps.find((s) => s.id === targetId);
  if (!src || !dst) return [...steps];
  if (!canConnectKinds(src.kind, dst.kind)) return [...steps];

  const meta = STEP_META[dst.kind];
  const updated = steps.map((s) => {
    if (s.id !== targetId) return s;
    if (meta.multiInput) {
      const cur = inputsOf(s);
      const nextInputs = cur.includes(sourceId) ? cur : [...cur, sourceId];
      return { ...s, input: nextInputs } as Step;
    }
    return { ...s, input: sourceId } as Step;
  });
  return sortTopologically(updated);
}

/** Disconnect `sourceId` from `targetId`. */
export function disconnectStepsInDag(
  steps: readonly Step[],
  sourceId: string,
  targetId: string
): Step[] {
  return steps.map((s) => {
    if (s.id !== targetId || !("input" in s)) return s;
    if (Array.isArray(s.input)) {
      return { ...s, input: s.input.filter((x) => x !== sourceId) } as Step;
    }
    return s.input === sourceId ? ({ ...s, input: "" } as Step) : s;
  });
}

/** Remove step `id` and clean multi-input arrays referencing it. */
export function removeStepFromDag(steps: readonly Step[], id: string): Step[] {
  return steps
    .filter((s) => s.id !== id)
    .map((s) => {
      if (!("input" in s) || s.input === undefined) return s;
      if (Array.isArray(s.input)) {
        return { ...s, input: s.input.filter((x) => x !== id) } as Step;
      }
      return s;
    });
}

/** Topologically order steps so every upstream node precedes its consumers (`bt-ops` contract). */
export function sortTopologically(steps: readonly Step[]): Step[] {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: Step[] = [];

  function visit(step: Step) {
    if (visited.has(step.id)) return;
    if (visiting.has(step.id)) return; // Cycle detected; keep original relative spot
    visiting.add(step.id);
    for (const upId of inputsOf(step)) {
      const up = byId.get(upId);
      if (up) visit(up);
    }
    visiting.delete(step.id);
    visited.add(step.id);
    ordered.push(step);
  }

  for (const s of steps) visit(s);
  return ordered;
}

/** Count how many parallel experimental variants all step sweeps expand into. */
export function countVariants(steps: readonly Step[]): number {
  return steps.reduce((acc, step) => {
    const sweep = step.sweep ?? {};
    return Object.values(sweep).reduce<number>(
      (prod, vals) => prod * Math.max(1, Array.isArray(vals) ? vals.length : 1),
      acc
    );
  }, 1);
}

/** Parse comma-separated parameter sweep input into typed scalar values. */
export function parseSweepInput(param: string, raw: string): unknown[] {
  const tokens = raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const numericParams = new Set([
    "low_hz",
    "high_hz",
    "variance",
    "perplexity",
    "epsilon",
    "delta",
    "k",
    "scale",
    "alpha",
    "lam",
  ]);
  const nullableAuto = param === "epsilon" || param === "delta";
  return tokens.map((tok) => {
    if (numericParams.has(param)) {
      if (nullableAuto && tok.toLowerCase() === "auto") return null;
      return Number(tok);
    }
    return tok;
  });
}

export interface DagIssue {
  code:
    | "empty"
    | "too_many_steps"
    | "duplicate_id"
    | "missing_input"
    | "incompatible_port"
    | "join_needs_two"
    | "too_many_variants"
    | "classify_needs_ab";
  stepId?: string;
  detail: string;
}

/** Validate a DAG prior to queueing on `bt-ops`. */
export function validateDag(
  steps: readonly Step[],
  questionKind: "explore" | "ab" | "retest"
): DagIssue[] {
  const issues: DagIssue[] = [];
  if (steps.length === 0) {
    issues.push({
      code: "empty",
      detail: "Add at least one step to the pipeline.",
    });
    return issues;
  }
  if (steps.length > MAX_STEPS) {
    issues.push({
      code: "too_many_steps",
      detail: `A graph can hold at most ${MAX_STEPS} steps.`,
    });
  }
  const seen = new Map<string, Step>();
  for (const step of steps) {
    if (seen.has(step.id)) {
      issues.push({
        code: "duplicate_id",
        stepId: step.id,
        detail: `Duplicate step ID "${step.id}".`,
      });
    }
    seen.set(step.id, step);
  }
  for (const step of steps) {
    const meta = STEP_META[step.kind];
    const inps = inputsOf(step);
    if (step.kind === "join" && inps.length < 2) {
      issues.push({
        code: "join_needs_two",
        stepId: step.id,
        detail: `Join step "${step.id}" needs at least 2 feature inputs.`,
      });
    } else if (
      meta.accepts.length > 0 &&
      step.kind !== "stats" &&
      step.kind !== "mixed_model" &&
      (inps.length === 0 || inps.some((i) => !i))
    ) {
      issues.push({
        code: "missing_input",
        stepId: step.id,
        detail: `Step "${step.id}" has no connected input.`,
      });
    }
    for (const upId of inps) {
      if (!upId) continue;
      const up = seen.get(upId);
      if (!up) {
        issues.push({
          code: "missing_input",
          stepId: step.id,
          detail: `Step "${step.id}" references missing step "${upId}".`,
        });
      } else if (!canConnectKinds(up.kind, step.kind)) {
        issues.push({
          code: "incompatible_port",
          stepId: step.id,
          detail: `"${up.id}" (${STEP_META[up.kind].produces}) cannot feed "${step.id}".`,
        });
      }
    }
    if (step.kind === "classify" && questionKind !== "ab") {
      issues.push({
        code: "classify_needs_ab",
        stepId: step.id,
        detail: `Decoding step "${step.id}" requires an A vs B contrast question.`,
      });
    }
  }
  if (countVariants(steps) > MAX_VARIANTS) {
    issues.push({
      code: "too_many_variants",
      detail: `Sweeps expand to ${countVariants(steps)} variants (max ${MAX_VARIANTS}).`,
    });
  }
  return issues;
}

export interface PositionedNode {
  step: Step;
  column: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PositionedEdge {
  id: string;
  fromId: string;
  toId: string;
  portType: PortType;
  color: string;
  pathD: string;
}

export interface DagLayout {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  width: number;
  height: number;
}

const NODE_W = 228;
const NODE_H = 104;
const COL_GAP = 86;
const ROW_GAP = 32;
const PAD_X = 36;
const PAD_Y = 36;

/** Compute deterministic left-to-right topological node positions and smooth cubic Bezier wires. */
export function layoutDag(steps: readonly Step[]): DagLayout {
  if (steps.length === 0) {
    return { nodes: [], edges: [], width: 640, height: 320 };
  }
  const ordered = sortTopologically(steps);
  const depth = new Map<string, number>();
  for (const s of ordered) {
    const inps = inputsOf(s).filter((id) => depth.has(id));
    const d =
      inps.length === 0 ? 0 : Math.max(...inps.map((id) => depth.get(id)!)) + 1;
    depth.set(s.id, d);
  }
  const columns = new Map<number, Step[]>();
  let maxCol = 0;
  for (const s of ordered) {
    const c = depth.get(s.id) ?? 0;
    maxCol = Math.max(maxCol, c);
    const list = columns.get(c) ?? [];
    list.push(s);
    columns.set(c, list);
  }
  const maxRows = Math.max(
    1,
    ...Array.from(columns.values()).map((col) => col.length)
  );
  const totalHeight = Math.max(
    320,
    PAD_Y * 2 + maxRows * NODE_H + (maxRows - 1) * ROW_GAP
  );
  const totalWidth = Math.max(
    680,
    PAD_X * 2 + (maxCol + 1) * NODE_W + maxCol * COL_GAP
  );

  const nodes: PositionedNode[] = [];
  const nodeMap = new Map<string, PositionedNode>();

  for (let c = 0; c <= maxCol; c++) {
    const colSteps = columns.get(c) ?? [];
    const colHeight =
      colSteps.length * NODE_H + Math.max(0, colSteps.length - 1) * ROW_GAP;
    const startY = Math.round((totalHeight - colHeight) / 2);
    const x = PAD_X + c * (NODE_W + COL_GAP);
    colSteps.forEach((step, r) => {
      const y = startY + r * (NODE_H + ROW_GAP);
      const pos: PositionedNode = {
        step,
        column: c,
        row: r,
        x,
        y,
        width: NODE_W,
        height: NODE_H,
      };
      nodes.push(pos);
      nodeMap.set(step.id, pos);
    });
  }

  const edges: PositionedEdge[] = [];
  for (const s of ordered) {
    const dst = nodeMap.get(s.id);
    if (!dst) continue;
    const inps = inputsOf(s);
    inps.forEach((srcId, idx) => {
      const src = nodeMap.get(srcId);
      if (!src) return;
      const x1 = src.x + src.width;
      const y1 = src.y + src.height / 2;
      const x2 = dst.x;
      const offset = inps.length > 1 ? (idx - (inps.length - 1) / 2) * 14 : 0;
      const y2 = dst.y + dst.height / 2 + offset;
      const dx = Math.max(44, (x2 - x1) * 0.52);
      const portType = STEP_META[src.step.kind].produces;
      edges.push({
        id: `${srcId}->${s.id}`,
        fromId: srcId,
        toId: s.id,
        portType,
        color: PORT_COLORS[portType],
        pathD: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
      });
    });
  }

  return { nodes, edges, width: totalWidth, height: totalHeight };
}

/** Default starter `LabGraphExperiment` so researchers land on an immediately runnable pipeline. */
export function defaultExperiment(): LabGraphExperiment {
  return {
    version: 2,
    title: "Spectral 1/f, Frontal Alpha Asymmetry & Hypothesis Testing",
    project: "research-studio",
    unit: "recording_block",
    question: {
      kind: "ab",
      label: "block_kind",
      a: "baseline",
      b: "gonogo",
      min_days: 5,
      max_days: 30,
    },
    filters: {
      research_consent_only: true,
      max_recordings: 50,
    },
    steps: [
      { id: "bands", kind: "encode", model: "band_power" },
      {
        id: "gate",
        kind: "quality_gate",
        input: "bands",
        reject: [
          "contact",
          "gap",
          "eye_movement",
          "muscle_jaw",
          "muscle_forehead",
          "motion",
        ],
      },
      { id: "spec", kind: "spectral_neuro", input: "gate" },
      {
        id: "stats",
        kind: "stats",
        input: ["spec"],
        test: "auto",
        correction: "fdr_bh",
        alpha: 0.05,
        permutations: 2000,
      },
      {
        id: "lmm",
        kind: "mixed_model",
        input: ["spec"],
        include_session: true,
        covariates: ["sleep", "fatigue", "stress", "focus"],
        correlation: "pearson",
      },
    ],
  };
}
