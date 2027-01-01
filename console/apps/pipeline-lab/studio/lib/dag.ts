/**
 * Visual DAG engine for the Brain Trails Research Platform (`research.braintrails.online`, OPS-0009).
 *
 * Manages all 21 Pipeline Lab step kinds (backend `console/apps/pipeline_lab/graph.py`), port type-checking (`signal`, `features`,
 * `reduced`, `graph`, `measures`), smart next-step recommendations, topological column
 * layout + Bezier edge geometry, parameter sweeps, and client-side graph validation.
 */
import type { LabGraphExperiment } from "./types";

export type Step = LabGraphExperiment["steps"][number];
export type StepKind = Step["kind"];

/** Data type carried along a wire between two pipeline steps. */
export type PortType =
  | "signal"
  | "windows"
  | "epochs"
  | "features"
  | "reduced"
  | "graph"
  | "measures";

/**
 * The lane a step sits in: the question it answers about the data, read left to right
 * (Studio redesign, Andrea 2026-12-24).
 */
export type StepCategory =
  "clean" | "cut" | "describe" | "map" | "dynamics" | "test";

/** The lanes in reading order, as the palette lists them. */
export const CATEGORIES: readonly StepCategory[] = [
  "clean",
  "cut",
  "describe",
  "map",
  "dynamics",
  "test",
];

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
    category: "clean",
    produces: "signal",
    accepts: [],
    multiInput: false,
    shortPrefix: "prep",
    sweepable: [
      "low_hz",
      "high_hz",
      "notch_hz",
      "reference",
      "blink_correction",
      "asr",
    ],
    probeable: ["low_hz", "high_hz", "asr_cutoff"],
  },
  quality_gate: {
    kind: "quality_gate",
    category: "clean",
    produces: "features",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "gate",
    sweepable: [],
    probeable: [],
  },
  window: {
    kind: "window",
    category: "cut",
    produces: "windows",
    accepts: ["signal"],
    multiInput: false,
    shortPrefix: "win",
    sweepable: ["window_s", "step_s"],
    probeable: [],
  },
  epoch: {
    kind: "epoch",
    category: "cut",
    produces: "epochs",
    accepts: ["signal"],
    multiInput: false,
    shortPrefix: "ep",
    sweepable: ["tmin_ms", "tmax_ms", "reject_uv"],
    probeable: ["reject_uv"],
  },
  encode: {
    kind: "encode",
    category: "describe",
    produces: "features",
    accepts: ["windows", "signal"],
    multiInput: false,
    shortPrefix: "enc",
    sweepable: ["model"],
    probeable: [],
  },
  join: {
    kind: "join",
    category: "describe",
    produces: "features",
    accepts: ["features"],
    multiInput: true,
    shortPrefix: "join",
    sweepable: [],
    probeable: [],
  },
  spectral_neuro: {
    kind: "spectral_neuro",
    category: "describe",
    produces: "features",
    accepts: ["windows", "signal", "features"],
    multiInput: false,
    shortPrefix: "spec",
    sweepable: [],
    probeable: [],
  },
  connectivity: {
    kind: "connectivity",
    category: "describe",
    produces: "features",
    accepts: ["windows", "signal"],
    multiInput: false,
    shortPrefix: "conn",
    sweepable: ["metric"],
    probeable: [],
  },
  erp: {
    kind: "erp",
    category: "describe",
    produces: "measures",
    accepts: ["epochs", "signal"],
    multiInput: false,
    shortPrefix: "erp",
    sweepable: ["polarity"],
    probeable: ["reject_uv"],
  },
  classical: {
    kind: "classical",
    category: "describe",
    produces: "measures",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "bands",
    sweepable: [],
    probeable: [],
  },
  reduce: {
    kind: "reduce",
    category: "map",
    produces: "reduced",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "red",
    sweepable: ["scope", "variance", "method", "perplexity"],
    probeable: ["variance", "perplexity"],
  },
  graph: {
    kind: "graph",
    category: "map",
    produces: "graph",
    accepts: ["reduced"],
    multiInput: false,
    shortPrefix: "map",
    sweepable: [
      "method",
      "epsilon",
      "delta",
      "k",
      "scale",
      "delta_from",
      "k_scope",
      "k_exclude_overlap",
      "density_power",
    ],
    probeable: ["epsilon", "delta", "k", "scale"],
  },
  percolation: {
    kind: "percolation",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "perc",
    sweepable: ["k", "overlap"],
    probeable: [],
  },
  reliability: {
    kind: "reliability",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "rel",
    sweepable: ["piece_s", "states"],
    probeable: [],
  },
  growth: {
    kind: "growth",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "grow",
    sweepable: ["k_growth"],
    probeable: [],
  },
  redraw: {
    kind: "redraw",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "redraw",
    sweepable: ["delta_rule", "encoding", "encoding_drift"],
    probeable: [],
  },
  dynamic_states: {
    kind: "dynamic_states",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "dyn",
    sweepable: [
      "start",
      "clusters",
      "memory",
      "rounds",
      "lag",
      "merge",
      "horizon",
    ],
    probeable: [],
  },
  neurometrics: {
    kind: "neurometrics",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "nm",
    sweepable: ["fit"],
    probeable: [],
  },
  nf_target: {
    kind: "nf_target",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "nf",
    sweepable: ["alpha"],
    probeable: ["alpha"],
  },
  navigation: {
    kind: "navigation",
    category: "dynamics",
    produces: "measures",
    accepts: ["graph"],
    multiInput: false,
    shortPrefix: "nav",
    sweepable: ["lam"],
    probeable: ["lam"],
  },
  classify: {
    kind: "classify",
    category: "test",
    produces: "measures",
    accepts: ["features"],
    multiInput: false,
    shortPrefix: "clf",
    sweepable: ["classifier"],
    probeable: [],
  },
  stats: {
    kind: "stats",
    category: "test",
    produces: "measures",
    accepts: ["measures", "features"],
    multiInput: true,
    shortPrefix: "stats",
    sweepable: ["test", "correction"],
    probeable: [],
  },
  mixed_model: {
    kind: "mixed_model",
    category: "test",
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
  "quality_gate",
  "window",
  "epoch",
  "encode",
  "spectral_neuro",
  "connectivity",
  "erp",
  "classical",
  "join",
  "reduce",
  "graph",
  "percolation",
  "neurometrics",
  "navigation",
  "nf_target",
  "dynamic_states",
  "reliability",
  "growth",
  "redraw",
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
  "mind-base",
  "petrus~random",
  "luna-base~random",
  "labram-base~random",
  "cbramod~random",
  "ubm-tiny~random",
  "ubm-small~random",
  "ubm-base~random",
  "mind-base~random",
] as const;

export const CLASSIFIERS = [
  "logistic",
  "svm_linear",
  "svm_rbf",
  "lda",
  "random_forest",
  "mlp",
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

/** What `reliability` may measure on each piece (backend `PieceMeasure`). */
export const PIECE_MEASURES_ALL = [
  "occupancy",
  "mixing_time",
  "occupancy_entropy",
  "entropy",
  "recurrence",
] as const;
/** `reliability`'s default measures (backend `DEFAULT_PIECE_MEASURES`). */
export const PIECE_MEASURES = ["occupancy", "mixing_time"] as const;

/**
 * How the inspector edits one parameter, with the backend's limits (`graph.py`): a
 * choice among `options`, a number in `[min, max]` (`nullable`: empty means the
 * backend picks, shown as "auto"), or a switch. A parameter missing here is edited
 * as text or JSON.
 */
export type ParamSpec =
  | { type: "enum"; options: readonly string[] }
  | {
      type: "number";
      min?: number;
      max?: number;
      integer?: boolean;
      nullable?: boolean;
      exclusiveMin?: boolean;
    }
  | { type: "bool" }
  | { type: "multi"; options: readonly string[] };

const num = (
  min: number,
  max: number,
  more: Partial<Extract<ParamSpec, { type: "number" }>> = {}
): ParamSpec => ({ type: "number", min, max, ...more });
const int = (
  min: number,
  max: number,
  more: Partial<Extract<ParamSpec, { type: "number" }>> = {}
): ParamSpec => ({ type: "number", min, max, integer: true, ...more });
const oneOf = (...options: string[]): ParamSpec => ({ type: "enum", options });
const BOOL: ParamSpec = { type: "bool" };

/** The parameters the inspector knows, per step kind (backend field limits). */
export const PARAM_SPECS: Partial<Record<StepKind, Record<string, ParamSpec>>> =
  {
    preprocess: {
      low_hz: num(0.1, 30),
      high_hz: num(10, 95),
      notch_hz: oneOf("none", "50", "60", "both"),
      reference: oneOf("native", "average", "linked_ears"),
      blink_correction: BOOL,
      asr: BOOL,
      asr_cutoff: num(4, 40),
      reject_flags: { type: "multi", options: FLAG_REASONS },
    },
    quality_gate: { reject: { type: "multi", options: FLAG_REASONS } },
    window: {
      window_s: num(1, 30),
      step_s: num(0.25, 10),
    },
    epoch: {
      event_type: oneOf(
        "stimulus",
        "outcome",
        "response",
        "artefact_mark",
        "any"
      ),
      tmin_ms: num(-1000, 0),
      tmax_ms: num(100, 2000),
      baseline_correction: BOOL,
      reject_uv: num(20, 1000),
    },
    encode: { model: oneOf(...ENCODE_MODELS) },
    reduce: {
      scope: oneOf("run", "person", "recording"),
      variance: num(0.5, 0.99, { exclusiveMin: true }),
      method: oneOf("pca", "tsne"),
      perplexity: num(5, 100),
    },
    graph: {
      method: oneOf("fixed", "variable", "cknn"),
      epsilon: num(0, 1e6, { nullable: true, exclusiveMin: true }),
      delta: num(0, 100, { nullable: true, exclusiveMin: true }),
      k: int(2, 50),
      scale: num(0.2, 5),
      delta_from: oneOf("nodes", "percolation"),
      k_scope: oneOf("recording", "map"),
      k_per_windows: int(60, 20_000),
      k_exclude_overlap: int(0, 30, { nullable: true }),
      density_power: num(0, 1),
    },
    neurometrics: { fit: oneOf("full", "forward") },
    nf_target: { alpha: num(1e-4, 1e4) },
    navigation: {
      lam: num(0, 20),
      temperature: num(0, 0.25),
      target: oneOf("a", "deepest"),
    },
    percolation: {
      k: int(2, 50, { nullable: true }),
      overlap: int(0, 30),
      share: num(0.5, 0.999),
    },
    reliability: {
      piece_s: int(20, 1200),
      step_s: num(0, 10, { exclusiveMin: true }),
      states: oneOf("history", "full"),
      measures: { type: "multi", options: PIECE_MEASURES_ALL },
    },
    growth: {
      piece_s: int(20, 1200),
      step_s: num(0, 10, { exclusiveMin: true }),
      k_growth: oneOf("fixed", "proportional", "per_recording"),
      reference_s: num(60, 7200, { nullable: true }),
      overlap: int(0, 30),
    },
    redraw: {
      delta_rule: oneOf("kept", "recordings"),
      encoding: oneOf("refit", "kept"),
      encoding_drift: num(0, 1),
    },
    dynamic_states: {
      start: oneOf("travel", "cover", "kmeans"),
      clusters: int(2, 200),
      travel_scale: num(0, 10, { exclusiveMin: true }),
      memory: BOOL,
      rounds: int(1, 4),
      lag: int(1, 30),
      merge: BOOL,
      horizon: int(2, 120),
      target: oneOf("exit", "future"),
      graph_lag: int(1, 30),
    },
    classify: { classifier: oneOf(...CLASSIFIERS) },
    stats: {
      test: oneOf(...STATS_TESTS),
      correction: oneOf(...STATS_CORRECTIONS),
      alpha: num(0, 0.5, { exclusiveMin: true }),
      permutations: int(200, 10_000),
    },
    connectivity: { metric: oneOf("wpli", "plv", "coherence") },
    erp: { polarity: oneOf("negative", "positive", "abs") },
    mixed_model: {
      include_session: BOOL,
      correlation: oneOf("pearson", "spearman", "partial"),
    },
  };

/** The spec of `param` on a step of `kind`, if the inspector knows it. */
export function paramSpec(
  kind: StepKind,
  param: string
): ParamSpec | undefined {
  return PARAM_SPECS[kind]?.[param];
}

/** Whether `value` is within the spec's limits (always true for an unknown spec). */
export function withinSpec(
  spec: ParamSpec | undefined,
  value: unknown
): boolean {
  if (!spec) return true;
  if (spec.type === "number") {
    if (value === null) return spec.nullable === true;
    if (typeof value !== "number" || !Number.isFinite(value)) return false;
    if (spec.integer && !Number.isInteger(value)) return false;
    if (spec.min !== undefined) {
      if (spec.exclusiveMin ? value <= spec.min : value < spec.min)
        return false;
    }
    return spec.max === undefined || value <= spec.max;
  }
  if (spec.type === "enum") return spec.options.includes(String(value));
  if (spec.type === "bool") return typeof value === "boolean";
  return (
    Array.isArray(value) && value.every((v) => spec.options.includes(String(v)))
  );
}

export const COVARIATE_KEYS = ["sleep", "fatigue", "stress", "focus"] as const;

export const MAX_STEPS = 24;
export const MAX_VARIANTS = 6;

/** Visual hex color for each port data type on the DAG canvas. */
export const PORT_COLORS: Record<PortType, string> = {
  signal: "var(--trail-a)",
  windows: "color-mix(in srgb, var(--trail-a) 55%, var(--trail-b))",
  epochs: "color-mix(in srgb, var(--trail-a) 40%, var(--trail-d))",
  features: "var(--trail-b)",
  reduced: "color-mix(in srgb, var(--trail-b) 45%, var(--trail-c))",
  graph: "var(--trail-c)",
  measures: "var(--trail-d)",
};

/** Extract upstream input step IDs for any step kind. */
export function inputsOf(step: Step): string[] {
  if (!("input" in step) || step.input === undefined || step.input === null) {
    return [];
  }
  if (Array.isArray(step.input)) return [...step.input];
  if (step.kind === "encode" && step.input === "") return [];
  return [step.input];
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
      return ["window", "epoch", "spectral_neuro", "connectivity", "erp"];
    case "window":
      return ["encode", "spectral_neuro", "connectivity"];
    case "epoch":
      return ["erp"];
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
    case "percolation":
    case "reliability":
    case "growth":
    case "redraw":
    case "dynamic_states":
      return ["stats", "mixed_model"];
    case "join":
      return ["classify", "reduce", "stats"];
    case "reduce":
      return ["graph"];
    case "graph":
      return [
        "dynamic_states",
        "percolation",
        "neurometrics",
        "navigation",
        "growth",
        "redraw",
        "reliability",
        "nf_target",
      ];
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
    case "window":
      return {
        id,
        kind: "window",
        input: chosen,
        window_s: 4.0,
        step_s: 1.0,
      };
    case "epoch":
      return {
        id,
        kind: "epoch",
        input: chosen,
        event_type: "stimulus",
        tmin_ms: -200,
        tmax_ms: 800,
        baseline_correction: true,
        reject_uv: 120,
      };
    case "encode":
      return {
        id,
        kind: "encode",
        ...(chosen ? { input: chosen } : {}),
        model: "band_power",
      };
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
        k: 10,
        scale: 1.0,
        delta_from: "nodes",
        k_scope: "recording",
        k_per_windows: 480,
        k_exclude_overlap: null,
        density_power: 1.0,
      };
    case "percolation":
      return {
        id,
        kind: "percolation",
        input: chosen,
        k: null,
        overlap: 3,
        share: 0.95,
      };
    case "reliability":
      return {
        id,
        kind: "reliability",
        input: chosen,
        piece_s: 120,
        step_s: 1.0,
        states: "history",
        measures: [...PIECE_MEASURES],
      };
    case "growth":
      return {
        id,
        kind: "growth",
        input: chosen,
        piece_s: 120,
        step_s: 1.0,
        k_growth: "per_recording",
        reference_s: null,
        overlap: 3,
      };
    case "redraw":
      return {
        id,
        kind: "redraw",
        input: chosen,
        delta_rule: "recordings",
        encoding: "refit",
        encoding_drift: 0.0,
      };
    case "dynamic_states":
      return {
        id,
        kind: "dynamic_states",
        input: chosen,
        start: "travel",
        clusters: 12,
        travel_scale: 1.0,
        memory: false,
        rounds: 1,
        lag: 4,
        merge: true,
        horizon: 8,
        target: "exit",
        graph_lag: 1,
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
    if (s.input === sourceId) {
      return {
        ...s,
        input: s.kind === "encode" ? null : "",
      } as Step;
    }
    return s;
  });
}

/** Remove step `id` and clean references pointing to it. */
export function removeStepFromDag(steps: readonly Step[], id: string): Step[] {
  return steps
    .filter((s) => s.id !== id)
    .map((s) => {
      if (!("input" in s) || s.input === undefined || s.input === null) {
        return s;
      }
      if (Array.isArray(s.input)) {
        return { ...s, input: s.input.filter((x) => x !== id) } as Step;
      }
      if (s.kind === "encode" && s.input === id) {
        return { ...s, input: null } as Step;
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

/**
 * Parse comma-separated sweep values into the parameter's own type: numbers ("auto" is
 * null where the backend picks), switches (true/false, yes/no, on/off), text otherwise.
 * `kind` gives the spec; without it the old numeric list is used.
 */
export function parseSweepInput(
  param: string,
  raw: string,
  kind?: StepKind
): unknown[] {
  const tokens = raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const spec = kind ? paramSpec(kind, param) : undefined;
  const legacyNumeric = new Set([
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
  const numeric = spec ? spec.type === "number" : legacyNumeric.has(param);
  const nullable =
    spec?.type === "number"
      ? spec.nullable === true
      : param === "epsilon" || param === "delta";
  return tokens.map((tok) => {
    if (spec?.type === "bool") return /^(true|yes|on|1)$/i.test(tok);
    if (numeric) {
      if (nullable && tok.toLowerCase() === "auto") return null;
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
    | "classify_needs_ab"
    | "out_of_range"
    | "cover_conflict";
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
      step.kind !== "encode" &&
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
    const specs = PARAM_SPECS[step.kind] ?? {};
    for (const [param, spec] of Object.entries(specs)) {
      if (!(param in step)) continue;
      const value = (step as unknown as Record<string, unknown>)[param];
      if (!withinSpec(spec, value)) {
        issues.push({
          code: "out_of_range",
          stepId: step.id,
          detail: `Step "${step.id}": ${param} is outside the backend's limits.`,
        });
      }
    }
    if (step.kind === "graph") {
      const wrong =
        (step.method === "fixed" && step.delta != null) ||
        (step.method !== "fixed" && step.epsilon != null) ||
        (step.delta_from === "percolation" && step.method !== "cknn");
      if (wrong) {
        issues.push({
          code: "cover_conflict",
          stepId: step.id,
          detail: `Step "${step.id}": epsilon is the fixed cover's radius, delta the adaptive covers', and delta from percolation needs cknn.`,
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
  /** Where the wire leaves its source and enters its target, and its middle. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  my: number;
}

export interface SourceNodeLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type DagOrientation = "horizontal" | "vertical";

export interface DagLayout {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  width: number;
  height: number;
  orientation?: DagOrientation;
  sourceNode?: SourceNodeLayout;
  sourceEdges?: PositionedEdge[];
}

const NODE_W = 240;
const NODE_H = 116;
const COL_GAP = 88;
const ROW_GAP = 38;
const PAD_X = 52;
const PAD_Y = 52;

const V_NODE_W = 280;
const V_NODE_H = 108;
const V_EXPANDED_H = 198;
const V_LEVEL_GAP = 56;
const V_SIBLING_GAP = 32;
const H_EXPANDED_H = 198;

/** Compute deterministic topological node positions (horizontal or vertical, supporting expanded cards) and smooth cubic Bezier wires. */
export function layoutDag(
  steps: readonly Step[],
  options?: {
    withSource?: boolean;
    orientation?: DagOrientation;
    expandedIds?: ReadonlySet<string>;
  }
): DagLayout {
  const withSource = options?.withSource === true;
  const orientation: DagOrientation = options?.orientation ?? "horizontal";
  const expandedIds = options?.expandedIds;
  const srcExp = Boolean(expandedIds?.has("__data__"));
  if (steps.length === 0) {
    if (orientation === "vertical") {
      const sh = srcExp ? V_EXPANDED_H : V_NODE_H;
      return {
        nodes: [],
        edges: [],
        width: 560,
        height: Math.max(300, sh + 96),
        orientation,
        ...(withSource
          ? {
              sourceNode: {
                x: Math.round((560 - V_NODE_W) / 2),
                y: 36,
                width: V_NODE_W,
                height: sh,
              },
              sourceEdges: [],
            }
          : {}),
      };
    }
    const sh = srcExp ? H_EXPANDED_H : NODE_H;
    const hEmpty = Math.max(320, sh + 96);
    return {
      nodes: [],
      edges: [],
      width: 640,
      height: hEmpty,
      orientation,
      ...(withSource
        ? {
            sourceNode: {
              x: PAD_X,
              y: Math.round((hEmpty - sh) / 2),
              width: NODE_W,
              height: sh,
            },
            sourceEdges: [],
          }
        : {}),
    };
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
  const colShift = withSource ? 1 : 0;
  const totalCols = maxCol + 1 + colShift;

  if (orientation === "vertical") {
    const vPadX = 40;
    const vPadY = 36;
    const totalWidth = Math.max(
      580,
      vPadX * 2 + maxRows * V_NODE_W + Math.max(0, maxRows - 1) * V_SIBLING_GAP
    );
    const nodes: PositionedNode[] = [];
    const nodeMap = new Map<string, PositionedNode>();

    const srcHeight = srcExp ? V_EXPANDED_H : V_NODE_H;
    let curY = vPadY + (withSource ? srcHeight + V_LEVEL_GAP : 0);

    for (let c = 0; c <= maxCol; c++) {
      const levelSteps = columns.get(c) ?? [];
      const rowWidth =
        levelSteps.length * V_NODE_W +
        Math.max(0, levelSteps.length - 1) * V_SIBLING_GAP;
      const startX = Math.round((totalWidth - rowWidth) / 2);
      let levelMaxH = V_NODE_H;
      levelSteps.forEach((step, r) => {
        const h = expandedIds?.has(step.id) ? V_EXPANDED_H : V_NODE_H;
        if (h > levelMaxH) levelMaxH = h;
        const x = startX + r * (V_NODE_W + V_SIBLING_GAP);
        const pos: PositionedNode = {
          step,
          column: c + colShift,
          row: r,
          x,
          y: curY,
          width: V_NODE_W,
          height: h,
        };
        nodes.push(pos);
        nodeMap.set(step.id, pos);
      });
      curY += levelMaxH + V_LEVEL_GAP;
    }
    const totalHeight = Math.max(320, curY - V_LEVEL_GAP + vPadY);

    const edges: PositionedEdge[] = [];
    for (const s of ordered) {
      const dst = nodeMap.get(s.id);
      if (!dst) continue;
      const inps = inputsOf(s);
      inps.forEach((srcId, idx) => {
        const src = nodeMap.get(srcId);
        if (!src) return;
        const x1 = src.x + src.width / 2;
        const y1 = src.y + src.height;
        const offset = inps.length > 1 ? (idx - (inps.length - 1) / 2) * 18 : 0;
        const x2 = dst.x + dst.width / 2 + offset;
        const y2 = dst.y;
        const portType = STEP_META[src.step.kind].produces;
        edges.push({
          id: `${srcId}->${s.id}`,
          fromId: srcId,
          toId: s.id,
          portType,
          color: PORT_COLORS[portType],
          pathD: wirePath(x1, y1, x2, y2, "vertical"),
          x1,
          y1,
          x2,
          y2,
          mx: (x1 + x2) / 2,
          my: (y1 + y2) / 2,
        });
      });
    }

    if (withSource) {
      const sourceNode: SourceNodeLayout = {
        x: Math.round((totalWidth - V_NODE_W) / 2),
        y: vPadY,
        width: V_NODE_W,
        height: srcHeight,
      };
      const sourceEdges: PositionedEdge[] = [];
      for (const s of ordered) {
        if (inputsOf(s).length > 0) continue;
        const dst = nodeMap.get(s.id);
        if (!dst) continue;
        const x1 = sourceNode.x + sourceNode.width / 2;
        const y1 = sourceNode.y + sourceNode.height;
        const x2 = dst.x + dst.width / 2;
        const y2 = dst.y;
        const portType: PortType =
          s.kind === "preprocess" ? "signal" : "features";
        sourceEdges.push({
          id: `__data__->${s.id}`,
          fromId: "__data__",
          toId: s.id,
          portType,
          color: PORT_COLORS[portType],
          pathD: wirePath(x1, y1, x2, y2, "vertical"),
          x1,
          y1,
          x2,
          y2,
          mx: (x1 + x2) / 2,
          my: (y1 + y2) / 2,
        });
      }
      return {
        nodes,
        edges,
        width: totalWidth,
        height: totalHeight,
        orientation,
        sourceNode,
        sourceEdges,
      };
    }
    return {
      nodes,
      edges,
      width: totalWidth,
      height: totalHeight,
      orientation,
    };
  }
  const colHeights: number[] = [];
  for (let c = 0; c <= maxCol; c++) {
    const colSteps = columns.get(c) ?? [];
    const hSum = colSteps.reduce(
      (acc, st) => acc + (expandedIds?.has(st.id) ? H_EXPANDED_H : NODE_H),
      0
    );
    colHeights.push(hSum + Math.max(0, colSteps.length - 1) * ROW_GAP);
  }
  const srcH = srcExp ? H_EXPANDED_H : NODE_H;
  const totalHeight = Math.max(320, PAD_Y * 2 + Math.max(srcH, ...colHeights));
  const totalWidth = Math.max(
    680,
    PAD_X * 2 + totalCols * NODE_W + Math.max(0, totalCols - 1) * COL_GAP
  );

  const nodes: PositionedNode[] = [];
  const nodeMap = new Map<string, PositionedNode>();

  for (let c = 0; c <= maxCol; c++) {
    const colSteps = columns.get(c) ?? [];
    const colHeight = colHeights[c] ?? NODE_H;
    let curY = Math.round((totalHeight - colHeight) / 2);
    const x = PAD_X + (c + colShift) * (NODE_W + COL_GAP);
    colSteps.forEach((step, r) => {
      const h = expandedIds?.has(step.id) ? H_EXPANDED_H : NODE_H;
      const pos: PositionedNode = {
        step,
        column: c + colShift,
        row: r,
        x,
        y: curY,
        width: NODE_W,
        height: h,
      };
      curY += h + ROW_GAP;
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
        x1,
        y1,
        x2,
        y2,
        mx: (x1 + x2) / 2,
        my: (y1 + y2) / 2,
      });
    });
  }

  if (withSource) {
    const sourceNode: SourceNodeLayout = {
      x: PAD_X,
      y: Math.round((totalHeight - srcH) / 2),
      width: NODE_W,
      height: srcH,
    };
    const sourceEdges: PositionedEdge[] = [];
    for (const s of ordered) {
      if (inputsOf(s).length > 0) continue;
      const dst = nodeMap.get(s.id);
      if (!dst) continue;
      const x1 = sourceNode.x + sourceNode.width;
      const y1 = sourceNode.y + sourceNode.height / 2;
      const x2 = dst.x;
      const y2 = dst.y + dst.height / 2;
      const dx = Math.max(44, (x2 - x1) * 0.52);
      const portType: PortType =
        s.kind === "preprocess" ? "signal" : "features";
      sourceEdges.push({
        id: `__data__->${s.id}`,
        fromId: "__data__",
        toId: s.id,
        portType,
        color: PORT_COLORS[portType],
        pathD: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
        x1,
        y1,
        x2,
        y2,
        mx: (x1 + x2) / 2,
        my: (y1 + y2) / 2,
      });
    }
    return {
      nodes,
      edges,
      width: totalWidth,
      height: totalHeight,
      sourceNode,
      sourceEdges,
    };
  }

  return { nodes, edges, width: totalWidth, height: totalHeight };
}

/** Default starter `LabGraphExperiment` so researchers land on an immediately runnable pipeline. */
export function defaultExperiment(): LabGraphExperiment {
  return {
    version: 2,
    // A starting graph with no name of its own: the person names their experiment.
    title: "",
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
    trace: {
      pool: 8,
      seed: 0,
      ids: [],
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

/** The node under `(x, y)` in the canvas's coordinates, if any. */
export function nodeAt(
  layout: DagLayout,
  x: number,
  y: number
): PositionedNode | undefined {
  return layout.nodes.find(
    (n) => x >= n.x && x <= n.x + n.width && y >= n.y && y <= n.y + n.height
  );
}

/** The wire being drawn from `(x1, y1)` to the pointer, the same curve as a real one. */
export function wirePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  orientation: DagOrientation = "horizontal"
): string {
  if (orientation === "vertical") {
    const dy = Math.max(36, Math.abs(y2 - y1) * 0.52);
    return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
  }
  const dx = Math.max(44, Math.abs(x2 - x1) * 0.52);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

/**
 * Where a step dropped from the palette reads from: the node it was dropped on when
 * that node's output fits, else the selected step when it fits, else (by `createStep`)
 * the last step that fits. Returns the id to prefer, or undefined.
 */
export function dropSource(
  steps: readonly Step[],
  kind: StepKind,
  onNodeId: string | undefined,
  selectedId: string | null
): string | undefined {
  const fits = (id: string | null | undefined) => {
    const s = id ? steps.find((x) => x.id === id) : undefined;
    return s !== undefined && canConnectKinds(s.kind, kind);
  };
  if (fits(onNodeId)) return onNodeId;
  if (fits(selectedId)) return selectedId ?? undefined;
  return undefined;
}

/** Adds a step of `kind` reading from `preferredSourceId` when it fits; returns both. */
export function addStepToDag(
  steps: readonly Step[],
  kind: StepKind,
  preferredSourceId?: string
): { steps: Step[]; step: Step } {
  const step = createStep(steps, kind, preferredSourceId);
  return { steps: [...steps, step], step };
}

/** The two or three settings that say most about a step, for its card on the canvas. */
export function stepSummary(step: Step): string {
  const r = step as unknown as Record<string, unknown>;
  const pick = (...keys: string[]) =>
    keys
      .filter((k) => r[k] !== undefined)
      .map((k) => `${k} ${r[k] === null ? "auto" : String(r[k])}`)
      .join(" · ");
  switch (step.kind) {
    case "encode":
      return r.input ? `${r.model} · live` : pick("model");
    case "preprocess":
      return `${r.low_hz}-${r.high_hz} Hz`;
    case "window":
      return `${r.window_s} s · step ${r.step_s} s`;
    case "epoch":
      return `${r.event_type} · ${r.tmin_ms}..${r.tmax_ms} ms`;
    case "reduce":
      return pick("method", "scope");
    case "graph":
      return r.delta_from === "percolation"
        ? `${r.method} · delta_from percolation`
        : pick("method", "k");
    case "dynamic_states":
      return pick("start", "lag", "target");
    case "percolation":
      return pick("k", "share");
    case "reliability":
      return pick("piece_s", "states");
    case "growth":
      return pick("k_growth");
    case "redraw":
      return pick("delta_rule", "encoding");
    case "navigation":
      return pick("lam", "target");
    case "classify":
      return pick("classifier");
    case "stats":
      return pick("test", "correction");
    default:
      return "";
  }
}

/**
 * Concise, human-readable scientific badge text shown on each canvas node card
 * (avoids raw internal parameter keys like `model petrus` or empty strings).
 */
export function humanStepBadge(step: Step): string {
  const r = step as unknown as Record<string, unknown>;
  switch (step.kind) {
    case "preprocess": {
      const band = `${r.low_hz ?? 1}–${r.high_hz ?? 45} Hz`;
      return r.asr ? `${band} · ASR` : `${band} · Gentle`;
    }
    case "quality_gate": {
      const flags = Array.isArray(r.reject) ? r.reject.length : 0;
      return flags > 0 ? `${flags} artefact checks` : "Quality mask";
    }
    case "window":
      return `${r.window_s ?? 4}s window · ${r.step_s ?? 2}s hop`;
    case "epoch":
      return `${r.event_type ?? "event"} · ${r.tmin_ms ?? -200}..${r.tmax_ms ?? 800} ms`;
    case "encode": {
      const rawModel = String(r.model ?? "petrus");
      const fm = FOUNDATION_MODELS.find((m) => m.id === rawModel);
      const label =
        fm?.name ??
        (rawModel === "band_power"
          ? "5 bands × 4 ch"
          : rawModel === "alpha"
            ? "Alpha power"
            : rawModel);
      return r.input ? `${label} · live` : label;
    }
    case "join": {
      const n = Array.isArray(r.input) ? r.input.length : 2;
      return `${n} streams · z-scored`;
    }
    case "spectral_neuro":
      return "1/f · iAPF · Asymmetry";
    case "connectivity": {
      const metric = String(r.metric ?? "wpli").toUpperCase();
      const bands = Array.isArray(r.bands) ? r.bands.join(", ") : "θ, α, β";
      return `${metric} · ${bands}`;
    }
    case "erp":
      return `${r.win_start_ms ?? 200}–${r.win_end_ms ?? 350} ms peak`;
    case "classical":
      return "Band powers · rel. α";
    case "reduce": {
      const m = String(r.method ?? "pca").toUpperCase();
      const scope =
        r.scope === "person"
          ? "per person"
          : r.scope === "recording"
            ? "per session"
            : "cohort";
      return `${m} · ${scope}`;
    }
    case "graph": {
      const m = String(r.method ?? "cknn").toUpperCase();
      return r.delta_from === "percolation"
        ? `${m} · percolation δ`
        : `${m} · k=${r.k ?? 12}`;
    }
    case "percolation":
      return `Giant comp. ${Math.round(Number(r.share ?? 0.95) * 100)}%`;
    case "neurometrics":
      return r.fit === "forward" ? "Forward trajectory" : "6 walk dynamics";
    case "navigation":
      return `λ=${r.lam ?? 1} · ${r.target === "a" ? "target A" : "deepest well"}`;
    case "nf_target":
      return `Task d′ · α=${r.alpha ?? 5}`;
    case "dynamic_states":
      return `Lag ${r.lag ?? 4}s → ${r.horizon ?? 8}s`;
    case "reliability":
      return `Split-half · ${r.piece_s ?? 120}s`;
    case "growth":
      return String(r.k_growth ?? "per_recording").replace(/_/g, " ");
    case "redraw":
      return `${r.delta_rule ?? "recordings"} · ${r.encoding ?? "refit"}`;
    case "classify": {
      const clf = String(r.classifier ?? "logistic").toUpperCase();
      return `${clf} · cross-subject`;
    }
    case "stats": {
      const corr =
        r.correction === "fdr_bh"
          ? "FDR (BH)"
          : String(r.correction ?? "FDR").toUpperCase();
      return `${r.test === "auto" ? "Auto test" : r.test} · ${corr}`;
    }
    case "mixed_model": {
      const covs = Array.isArray(r.covariates) ? r.covariates.length : 0;
      return covs > 0 ? `LMM · ${covs} covariates` : "Random-intercept LMM";
    }
    default:
      return stepSummary(step);
  }
}

export interface StepIoContract {
  inputPayload: string;
  outputPayload: string;
  paramsLine: string;
}

/**
 * Exact input/output data-type contract and full parameter summary shown when a card
 * on the Pipeline Canvas is expanded (`▾`).
 */
export function describeStepIo(step: Step): StepIoContract {
  const r = step as unknown as Record<string, unknown>;
  switch (step.kind) {
    case "preprocess":
      return {
        inputPayload: "Raw 4-ch EEG time series (256 Hz µV) + event markers",
        outputPayload:
          "Cleaned 256 Hz µV time series + artefact rejection mask",
        paramsLine: `${r.low_hz ?? 1}–${r.high_hz ?? 45} Hz · notch ${r.notch_hz ?? "both"} · blink ${r.blink_correction ? "on" : "off"} · ASR ${r.asr ? `${r.asr_cutoff ?? 12} SD` : "off"}`,
      };
    case "quality_gate": {
      const flags = Array.isArray(r.reject)
        ? r.reject.join(", ")
        : "contact, gap";
      return {
        inputPayload: "Window feature matrix (N × D) + window artefact flags",
        outputPayload:
          "Clean-filtered windows (N_clean × D) + subject metadata",
        paramsLine: `Rejects: ${flags}`,
      };
    }
    case "window":
      return {
        inputPayload: "Continuous 256 Hz µV time series + block boundaries",
        outputPayload: `${r.window_s ?? 4}s windows (${Math.round(Number(r.window_s ?? 4) * 256)} samples × 4 ch) + labels`,
        paramsLine: `Window ${r.window_s ?? 4}s · hop ${r.step_s ?? 2}s`,
      };
    case "epoch":
      return {
        inputPayload: "Continuous 256 Hz µV time series + onset timestamps",
        outputPayload: `Event epochs (${r.tmin_ms ?? -200}..${r.tmax_ms ?? 800} ms × 4 ch)`,
        paramsLine: `Event: ${r.event_type ?? "stimulus"} · reject >${r.reject_uv ?? 120} µV`,
      };
    case "encode": {
      const model = String(r.model ?? "petrus");
      return {
        inputPayload: r.input
          ? "Cleaned EEG windows (samples × 4 ch) + metadata"
          : "Stored cohort windows / tabular dataset rows + metadata",
        outputPayload:
          model === "band_power"
            ? "Feature matrix (N × D markers) + person/block metadata"
            : `Neural embedding matrix (N × 512 ${model}) + metadata`,
        paramsLine: `Encoder: ${model}${r.input ? " (live re-embed)" : " (stored)"}`,
      };
    }
    case "join":
      return {
        inputPayload: "2–4 aligned window feature matrices (N × D_i)",
        outputPayload: "Z-scored concatenated feature matrix (N × ΣD_i)",
        paramsLine: `Inputs: ${Array.isArray(r.input) ? r.input.join(" + ") : ""}`,
      };
    case "spectral_neuro":
      return {
        inputPayload: "256 Hz µV waveform or band-power windows + metadata",
        outputPayload:
          "24-D spectral vector (5 bands, 1/f slope, iAPF, asymmetry)",
        paramsLine: "Welch PSD + log-linear 1/f fit + ln(AF8)−ln(AF7)",
      };
    case "connectivity":
      return {
        inputPayload: "Cleaned 4-ch 256 Hz µV time series",
        outputPayload: "6 sensor-pair × frequency-band phase synchrony matrix",
        paramsLine: `Metric: ${String(r.metric ?? "wpli").toUpperCase()} · bands: ${Array.isArray(r.bands) ? r.bands.join(", ") : "θ, α, β"}`,
      };
    case "erp":
      return {
        inputPayload: "Cleaned 256 Hz µV signal or baseline-corrected epochs",
        outputPayload: "Trial-averaged ERP waveform + peak µV & latency (ms)",
        paramsLine: `${r.polarity ?? "negative"} peak in ${r.win_start_ms ?? 200}–${r.win_end_ms ?? 350} ms`,
      };
    case "classical":
      return {
        inputPayload: "Band-power window matrix + block/person labels",
        outputPayload: "Unit-aggregated band powers & relative alpha table",
        paramsLine: "Mean log power per unit (block or person × label)",
      };
    case "reduce":
      return {
        inputPayload: "High-D feature matrix (N × D) + person/session keys",
        outputPayload: "Low-D manifold coordinates (N × k PCs / 2-D layout)",
        paramsLine: `${String(r.method ?? "pca").toUpperCase()} · scope: ${r.scope ?? "person"} · var ${Math.round(Number(r.variance ?? 0.9) * 100)}%`,
      };
    case "graph":
      return {
        inputPayload: "Reduced coordinates (N × k) per group",
        outputPayload:
          "Ball Mapper / CkNN state cover (balls, edges, assignments)",
        paramsLine: `${String(r.method ?? "cknn").toUpperCase()} · k=${r.k ?? 12} · scale=${r.scale ?? 1}`,
      };
    case "classify":
      return {
        inputPayload: "Window/unit feature matrix + A/B labels + person IDs",
        outputPayload:
          "Out-of-sample recognition % / ROC-AUC + feature weights",
        paramsLine: `Model: ${r.classifier ?? "logistic"} · folds: ${Array.isArray(r.validation) ? r.validation.join(", ") : "new_person"}`,
      };
    case "stats":
      return {
        inputPayload: "Person × condition measure table + study contrast",
        outputPayload:
          "Hypothesis table (t / Wilcoxon, p, FDR q, effect size d)",
        paramsLine: `Test: ${r.test ?? "auto"} · correction: ${r.correction ?? "fdr_bh"} (α=${r.alpha ?? 0.05})`,
      };
    case "mixed_model":
      return {
        inputPayload:
          "Repeated-session measures + person IDs + daily covariates",
        outputPayload:
          "Mixed-model fixed effects (β, SE, p, ICC) + partial r matrix",
        paramsLine: `Covariates: ${Array.isArray(r.covariates) ? r.covariates.join(", ") : "session"}`,
      };
    default:
      return {
        inputPayload: "Topological state cover + temporal window sequence",
        outputPayload: "Unit-level dynamical measures table + state diagrams",
        paramsLine: humanStepBadge(step),
      };
  }
}

/**
 * Adapt an experiment's steps and question when switching to an external tabular dataset
 * (`LabDataset`), replacing raw-waveform-only steps with tabular feature steps.
 */
export function adaptExperimentForTabularDataset(
  exp: LabGraphExperiment,
  ds: { id: string; name: string; labels: readonly string[] }
): LabGraphExperiment {
  const hasTwo = ds.labels.length >= 2;
  const question: LabGraphExperiment["question"] = hasTwo
    ? {
        kind: "ab",
        label: "block_kind",
        a: ds.labels[0],
        b: ds.labels[1],
        min_days: 5,
        max_days: 30,
      }
    : {
        kind: "explore",
        label: "block_kind",
        min_days: 5,
        max_days: 30,
      };

  const usesRawOnly = exp.steps.some(
    (s) =>
      s.kind === "preprocess" ||
      s.kind === "window" ||
      s.kind === "epoch" ||
      s.kind === "erp" ||
      s.kind === "connectivity"
  );

  const steps: Step[] = usesRawOnly
    ? hasTwo
      ? [
          { id: "bands", kind: "encode", model: "band_power" },
          {
            id: "stats",
            kind: "stats",
            input: ["bands"],
            test: "auto",
            correction: "fdr_bh",
            alpha: 0.05,
            permutations: 2000,
          },
          {
            id: "clf",
            kind: "classify",
            input: "bands",
            classifier: "logistic",
            validation: ["new_person"],
          },
        ]
      : [
          { id: "bands", kind: "encode", model: "band_power" },
          {
            id: "red",
            kind: "reduce",
            input: "bands",
            scope: "run",
            variance: 0.9,
            method: "pca",
            perplexity: 30,
          },
          {
            id: "map",
            kind: "graph",
            input: "red",
            method: "cknn",
            epsilon: null,
            delta: null,
            k: 10,
            scale: 1,
            delta_from: "nodes",
            k_scope: "recording",
            k_per_windows: 480,
            density_power: 1,
          },
        ]
    : exp.steps;

  return {
    ...exp,
    title: exp.title || ds.name,
    dataset_id: ds.id,
    question,
    trace: exp.trace ?? { pool: 8, seed: 0, ids: [] },
    steps,
  };
}

/** Primary 1-3 "Essentials" settings per step kind; remaining parameters fold under "Advanced". */
export const ESSENTIAL_PARAMS: Partial<Record<StepKind, readonly string[]>> = {
  preprocess: ["low_hz", "high_hz", "notch_hz", "blink_correction"],
  quality_gate: ["reject"],
  window: ["window_s", "step_s"],
  epoch: ["event_type", "tmin_ms", "tmax_ms", "reject_uv"],
  encode: ["model"],
  connectivity: ["metric", "bands"],
  erp: ["event_type", "win_start_ms", "win_end_ms", "polarity"],
  reduce: ["method", "scope", "variance"],
  graph: ["method", "k", "scale"],
  percolation: ["share", "k"],
  neurometrics: ["fit"],
  navigation: ["target", "lam"],
  nf_target: ["score", "alpha"],
  dynamic_states: ["start", "lag", "target"],
  reliability: ["piece_s", "measures"],
  growth: ["k_growth"],
  redraw: ["delta_rule", "encoding"],
  classify: ["classifier", "validation"],
  stats: ["test", "correction", "alpha"],
  mixed_model: ["include_session", "covariates", "correlation"],
};

/** Partition a step's editable `[key, value]` entries into `essentials` and `advanced`. */
export function splitStepParams(
  kind: StepKind,
  entries: readonly [string, unknown][]
): { essentials: [string, unknown][]; advanced: [string, unknown][] } {
  const ess = ESSENTIAL_PARAMS[kind];
  if (!ess) return { essentials: [...entries], advanced: [] };
  const set = new Set(ess);
  return {
    essentials: entries.filter(([k]) => set.has(k)),
    advanced: entries.filter(([k]) => !set.has(k)),
  };
}

/** Duplicate an existing step with a collision-free ID and identical inputs/settings. */
export function duplicateStepInDag(
  steps: readonly Step[],
  id: string
): { steps: Step[]; step: Step | null } {
  const idx = steps.findIndex((s) => s.id === id);
  if (idx < 0) return { steps: [...steps], step: null };
  const orig = steps[idx];
  const copyId = nextStepId(steps, orig.kind);
  const copy = { ...structuredClone(orig), id: copyId } as Step;
  const next = [...steps.slice(0, idx + 1), copy, ...steps.slice(idx + 1)];
  return { steps: next, step: copy };
}

export interface FoundationModelCard {
  id: (typeof ENCODE_MODELS)[number];
  name: string;
  family: string;
  licence: string;
  pretrainLowHz: number;
  pretrainHighHz: number;
  windowS: number;
}

/** Pretrained Brain Foundation Models exposed directly in the Describe lane (STUDIO_REDESIGN_PROPOSAL §2). */
export const FOUNDATION_MODELS: readonly FoundationModelCard[] = [
  {
    id: "petrus",
    name: "REVE (Petrus)",
    family: "4D Spatial-Temporal Transformer",
    licence: "Research / Gated HF",
    pretrainLowHz: 0.5,
    pretrainHighHz: 99.5,
    windowS: 10,
  },
  {
    id: "luna-base",
    name: "LUNA Base",
    family: "Channel-Agnostic Neural Encoder",
    licence: "CC-BY-ND-4.0",
    pretrainLowHz: 0.1,
    pretrainHighHz: 75,
    windowS: 5,
  },
  {
    id: "labram-base",
    name: "LaBraM Base",
    family: "Large Brain Model (Vector-Quantized)",
    licence: "CC-BY-NC-4.0",
    pretrainLowHz: 0.1,
    pretrainHighHz: 75,
    windowS: 4,
  },
  {
    id: "cbramod",
    name: "CBraMod",
    family: "Criss-Cross Brain Foundation Model",
    licence: "Apache-2.0",
    pretrainLowHz: 0.3,
    pretrainHighHz: 75,
    windowS: 4,
  },
  {
    id: "mind-base",
    name: "MIND-EEG Base",
    family: "Masked Multi-Scale Neural Decoder",
    licence: "MIT",
    pretrainLowHz: 0.5,
    pretrainHighHz: 45,
    windowS: 4,
  },
  {
    id: "ubm-base",
    name: "Universal Brain (Base)",
    family: "Meta Universal Brain Model",
    licence: "CC-BY-NC-4.0",
    pretrainLowHz: 0.5,
    pretrainHighHz: 45,
    windowS: 4,
  },
];

/** Drop an `encode` step pre-configured to a specific Brain Foundation Model, auto-wiring upstream Cut/Clean if present. */
export function addFoundationModelToDag(
  steps: readonly Step[],
  modelId: FoundationModelCard["id"],
  preferredSourceId?: string
): { steps: Step[]; step: Step } {
  const base = createStep(steps, "encode", preferredSourceId);
  const step = { ...base, model: modelId } as Step;
  return { steps: [...steps, step], step };
}

export interface FoundationWarning {
  model: FoundationModelCard;
  live: boolean;
  mismatches: string[];
}

/**
 * Non-blocking foundation-model advisory (`STUDIO_REDESIGN_PROPOSAL.md` §1):
 * reports whether `step` encodes live from an upstream `window`/`preprocess` node or reads
 * stored embeddings, and checks upstream bandpass + window duration against pretraining.
 */
export function foundationModelAdvisory(
  steps: readonly Step[],
  step: Step
): FoundationWarning | null {
  if (step.kind !== "encode") return null;
  const rawModel = String(step.model ?? "").replace(/~random$/, "");
  const card = FOUNDATION_MODELS.find((m) => m.id === rawModel);
  if (!card) return null;
  const live = inputsOf(step).length > 0;
  const mismatches: string[] = [];
  const prep = steps.find((s) => s.kind === "preprocess");
  if (prep && prep.kind === "preprocess") {
    const lo = Number(prep.low_hz ?? 1);
    const hi = Number(prep.high_hz ?? 45);
    const targetHi = Math.min(card.pretrainHighHz, 95);
    if (
      Math.abs(lo - card.pretrainLowHz) > 0.25 ||
      Math.abs(hi - targetHi) > 2.0
    ) {
      mismatches.push(
        `${lo}–${hi} Hz vs ${card.name} (${card.pretrainLowHz}–${targetHi} Hz)`
      );
    }
  }
  const win = steps.find((s) => s.kind === "window");
  if (win && win.kind === "window") {
    const ws = Number(win.window_s ?? 4);
    if (Math.abs(ws - card.windowS) > 0.25) {
      mismatches.push(`${ws} s vs ${card.name} (${card.windowS} s)`);
    }
  }
  return { model: card, live, mismatches };
}

export type CleaningPresetId =
  "brain_trails" | "reve_published" | "erp_gentle" | "minimal" | "strict_asr";

export const CLEANING_PRESET_IDS: readonly CleaningPresetId[] = [
  "brain_trails",
  "reve_published",
  "erp_gentle",
  "minimal",
  "strict_asr",
];

/** Apply an official one-click preprocessing preset (`STUDIO_REDESIGN_PROPOSAL.md` §1 & §4). */
export function applyCleaningPreset(
  steps: readonly Step[],
  preset: CleaningPresetId
): { steps: Step[]; stepId: string } {
  const configs: Record<
    CleaningPresetId,
    Omit<Extract<Step, { kind: "preprocess" }>, "id" | "kind">
  > = {
    brain_trails: {
      low_hz: 1.0,
      high_hz: 45.0,
      notch_hz: "both",
      reference: "native",
      blink_correction: true,
      asr: true,
      asr_cutoff: 12.0,
      reject_flags: ["contact", "gap"],
    },
    reve_published: {
      low_hz: 0.5,
      high_hz: 95.0,
      notch_hz: "both",
      reference: "average",
      blink_correction: false,
      asr: false,
      asr_cutoff: 15.0,
      reject_flags: ["contact", "gap"],
    },
    erp_gentle: {
      low_hz: 0.5,
      high_hz: 40.0,
      notch_hz: "both",
      reference: "linked_ears",
      blink_correction: true,
      asr: false,
      asr_cutoff: 12.0,
      reject_flags: ["contact", "gap"],
    },
    minimal: {
      low_hz: 1.0,
      high_hz: 45.0,
      notch_hz: "both",
      reference: "native",
      blink_correction: false,
      asr: false,
      asr_cutoff: 12.0,
      reject_flags: ["contact", "gap"],
    },
    strict_asr: {
      low_hz: 1.0,
      high_hz: 45.0,
      notch_hz: "both",
      reference: "average",
      blink_correction: true,
      asr: true,
      asr_cutoff: 8.0,
      reject_flags: [
        "contact",
        "gap",
        "eye_movement",
        "muscle_jaw",
        "muscle_forehead",
        "motion",
      ],
    },
  };
  const cfg = configs[preset];
  const existing = steps.find((s) => s.kind === "preprocess");
  let nextSteps: Step[];
  let stepId: string;
  if (existing) {
    nextSteps = updateStepInDag(
      steps,
      existing.id,
      cfg as Record<string, unknown>
    );
    stepId = existing.id;
  } else {
    const id = nextStepId(steps, "preprocess");
    const created: Step = { id, kind: "preprocess", ...cfg };
    nextSteps = [created, ...steps];
    stepId = id;
  }
  if (preset === "reve_published") {
    const win = nextSteps.find((s) => s.kind === "window");
    if (win) {
      nextSteps = updateStepInDag(nextSteps, win.id, { window_s: 10.0 });
    }
  }
  return { steps: nextSteps, stepId };
}

export type StarterId =
  | "resting_biomarkers"
  | "ab_condition_test"
  | "erp_frontal_n2"
  | "landscape_dynamics"
  | "foundation_benchmark";

export interface StarterTemplate {
  id: StarterId;
  lanes: readonly StepCategory[];
  build: () => LabGraphExperiment;
}

/** Five visual starter pipelines for the Studio Start Launchpad (`STUDIO_REDESIGN_PROPOSAL.md` §4). */
export const STARTER_PIPELINES: readonly StarterTemplate[] = [
  {
    id: "resting_biomarkers",
    lanes: ["clean", "describe", "test"],
    build: () => ({
      ...defaultExperiment(),
      title: "Resting-State Biomarkers (1/f, iAPF & Asymmetry)",
      question: {
        kind: "explore",
        label: "block_kind",
        min_days: 5,
        max_days: 30,
      },
      steps: [
        {
          id: "prep",
          kind: "preprocess",
          low_hz: 1.0,
          high_hz: 45.0,
          notch_hz: "both",
          reference: "native",
          blink_correction: true,
          asr: true,
          asr_cutoff: 12.0,
          reject_flags: ["contact", "gap"],
        },
        { id: "spec", kind: "spectral_neuro", input: "prep" },
        {
          id: "lmm",
          kind: "mixed_model",
          input: ["spec"],
          include_session: true,
          covariates: ["sleep", "fatigue", "stress", "focus"],
          correlation: "pearson",
        },
      ],
    }),
  },
  {
    id: "ab_condition_test",
    lanes: ["clean", "describe", "test"],
    build: () => ({
      ...defaultExperiment(),
      title: "Compare Two Conditions (A vs B + FDR Statistics)",
      steps: [
        {
          id: "prep",
          kind: "preprocess",
          low_hz: 1.0,
          high_hz: 45.0,
          notch_hz: "both",
          reference: "native",
          blink_correction: true,
          asr: true,
          asr_cutoff: 12.0,
          reject_flags: ["contact", "gap"],
        },
        { id: "spec", kind: "spectral_neuro", input: "prep" },
        {
          id: "stats",
          kind: "stats",
          input: ["spec"],
          test: "auto",
          correction: "fdr_bh",
          alpha: 0.05,
          permutations: 2000,
        },
      ],
    }),
  },
  {
    id: "erp_frontal_n2",
    lanes: ["clean", "describe", "test"],
    build: () => ({
      ...defaultExperiment(),
      title: "Event-Related Potentials (Frontal N2 / ERN)",
      question: { kind: "explore", label: "trial", min_days: 5, max_days: 30 },
      steps: [
        {
          id: "prep",
          kind: "preprocess",
          low_hz: 0.5,
          high_hz: 40.0,
          notch_hz: "both",
          reference: "linked_ears",
          blink_correction: true,
          asr: false,
          asr_cutoff: 12.0,
          reject_flags: ["contact", "gap"],
        },
        {
          id: "erp",
          kind: "erp",
          input: "prep",
          event_type: "stimulus",
          tmin_ms: -200,
          tmax_ms: 800,
          win_start_ms: 200,
          win_end_ms: 350,
          polarity: "negative",
          reject_uv: 120,
        },
        {
          id: "stats",
          kind: "stats",
          input: ["erp"],
          test: "auto",
          correction: "fdr_bh",
          alpha: 0.05,
          permutations: 2000,
        },
      ],
    }),
  },
  {
    id: "landscape_dynamics",
    lanes: ["describe", "map", "dynamics", "test"],
    build: () => ({
      ...defaultExperiment(),
      title: "Brain Landscape & Dynamic States (CkNN)",
      steps: [
        { id: "enc", kind: "encode", model: "petrus" },
        {
          id: "gate",
          kind: "quality_gate",
          input: "enc",
          reject: ["contact", "gap", "motion"],
        },
        {
          id: "red",
          kind: "reduce",
          input: "gate",
          scope: "person",
          variance: 0.9,
          method: "pca",
          perplexity: 30,
        },
        {
          id: "map",
          kind: "graph",
          input: "red",
          method: "cknn",
          epsilon: null,
          delta: null,
          k: 12,
          scale: 1.0,
          delta_from: "percolation",
          k_scope: "recording",
          k_per_windows: 480,
          k_exclude_overlap: 4,
          density_power: 1,
        },
        {
          id: "dyn",
          kind: "dynamic_states",
          input: "map",
          start: "travel",
          travel_scale: 1,
          clusters: 6,
          memory: false,
          rounds: 2,
          lag: 4,
          graph_lag: 1,
          horizon: 8,
          target: "exit",
          merge: true,
        },
        {
          id: "nm",
          kind: "neurometrics",
          input: "map",
          measures: [
            "entropy",
            "recurrence",
            "diameter",
            "stretching",
            "occupancy_entropy",
            "surprisal",
          ],
          fit: "full",
        },
        {
          id: "stats",
          kind: "stats",
          input: ["nm"],
          test: "auto",
          correction: "fdr_bh",
          alpha: 0.05,
          permutations: 2000,
        },
      ],
    }),
  },
  {
    id: "foundation_benchmark",
    lanes: ["describe", "clean", "test"],
    build: () => ({
      ...defaultExperiment(),
      title: "Foundation Models vs Classical Bands Decoding",
      steps: [
        {
          id: "enc",
          kind: "encode",
          model: "petrus",
          sweep: {
            model: ["petrus", "band_power", "luna-base", "labram-base"],
          },
        },
        {
          id: "gate",
          kind: "quality_gate",
          input: "enc",
          reject: [
            "contact",
            "gap",
            "eye_movement",
            "muscle_jaw",
            "muscle_forehead",
            "motion",
          ],
        },
        {
          id: "clf",
          kind: "classify",
          input: "gate",
          classifier: "logistic",
          validation: ["new_person", "personalized"],
        },
      ],
    }),
  },
];
