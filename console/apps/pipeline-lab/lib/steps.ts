import type { LabGraphExperiment } from "@console/lib/client";

/**
 * The step editor's model (backend `console/apps/pipeline_lab/graph.py`, OPS-0006
 * amendments of 2026-12-12): what each step kind reads and makes, its parameters and
 * which of them may be swept, a new step with a free id, the editor's checks before
 * sending (bt-ops checks again), and the starter templates. Pure.
 */

export type ConsoleStepKind =
  | "encode"
  | "join"
  | "reduce"
  | "graph"
  | "neurometrics"
  | "classical"
  | "classify"
  | "nf_target"
  | "navigation";
export type Step = Extract<
  LabGraphExperiment["steps"][number],
  { kind: ConsoleStepKind }
>;
export type StepKind = ConsoleStepKind;
/** What travels along an edge. */
export type Carries = "features" | "reduced" | "graph" | "measures";

/** What each kind makes (backend `PRODUCES`). */
export const PRODUCES: Record<StepKind, Carries> = {
  encode: "features",
  join: "features",
  reduce: "reduced",
  graph: "graph",
  neurometrics: "measures",
  classical: "measures",
  classify: "measures",
  nf_target: "measures",
  navigation: "measures",
};

/** What each kind reads (backend `ACCEPTS`); `encode` reads nothing. */
export const ACCEPTS: Partial<Record<StepKind, Carries>> = {
  join: "features",
  reduce: "features",
  graph: "reduced",
  neurometrics: "graph",
  classical: "features",
  classify: "features",
  nf_target: "graph",
  navigation: "graph",
};

/** The kinds, in the order the data usually flows. */
export const KINDS: readonly StepKind[] = [
  "encode",
  "join",
  "reduce",
  "graph",
  "neurometrics",
  "classical",
  "classify",
  "nf_target",
  "navigation",
];

/** The encodings stored by the product: REVE (Petrus) and the band-power table. */
export const STORED_MODELS = ["petrus", "band_power", "alpha"] as const;
/** The encodings `classical` may read. */
export const BAND_MODELS: readonly string[] = ["band_power", "alpha"];
/**
 * The lab's model zoo (backend `pipeline/embedders/zoo.py`, OPS-0006 amendment
 * 2026-12-16): pretrained encoders the worker embeds recordings with beforehand
 * (`POST /admin/zoo/embed`). Each has a random-weights twin, `<id>~random`, its control.
 * Names are the models' own, shown as they are.
 */
export const ZOO_MODELS: readonly { id: string; name: string }[] = [
  { id: "luna-base", name: "LUNA base" },
  { id: "labram-base", name: "LaBraM base" },
  { id: "cbramod", name: "CBraMod" },
  { id: "ubm-tiny", name: "Universal Brain tiny" },
  { id: "ubm-small", name: "Universal Brain small" },
  { id: "ubm-base", name: "Universal Brain base" },
  { id: "mind-base", name: "MIND-EEG base" },
];
export const RANDOM_SUFFIX = "~random";
/** Every encoding an encode step may name, in the editor's order. */
export const ENCODE_MODELS: readonly string[] = [
  ...STORED_MODELS,
  ...ZOO_MODELS.map((m) => m.id),
  ...ZOO_MODELS.map((m) => m.id + RANDOM_SUFFIX),
];

/** The zoo model behind an encoding and whether it is the random twin; null if stored. */
export function zooModel(
  model: string
): { name: string; random: boolean } | null {
  const random = model.endsWith(RANDOM_SUFFIX);
  const id = random ? model.slice(0, -RANDOM_SUFFIX.length) : model;
  const found = ZOO_MODELS.find((m) => m.id === id);
  return found ? { name: found.name, random } : null;
}
export const SCOPES = ["run", "person", "recording"] as const;
export const METHODS = ["pca", "tsne"] as const;
/** Who belongs to a ball (backend `ballmapper`, OPS-0006 amendment (e)). */
export const COVERS = ["fixed", "variable", "cknn"] as const;
export const NAV_TARGETS = ["a", "deepest"] as const;
export const NEURO_MEASURES = [
  "entropy",
  "recurrence",
  "diameter",
  "stretching",
  "occupancy_entropy",
  "surprisal",
] as const;
export const FITS = ["full", "forward"] as const;
export const VALIDATIONS = ["new_person", "personalized"] as const;

/** What a sweep may vary, per kind (backend `SWEEPABLE`). */
export const SWEEPABLE: Partial<Record<StepKind, readonly string[]>> = {
  encode: ["model"],
  reduce: ["scope", "variance", "method", "perplexity"],
  graph: ["method", "epsilon", "delta", "k", "scale"],
  neurometrics: ["fit"],
  nf_target: ["alpha"],
  navigation: ["lam"],
};

/** The most variants the sweeps may expand to (backend `MAX_VARIANTS`). */
export const MAX_VARIANTS = 6;
/** The most steps a graph holds (backend `MAX_STEPS`). */
export const MAX_STEPS = 24;

/** The ids of a step's inputs, whatever the kind. */
export function inputsOf(step: Step): string[] {
  if (!("input" in step) || step.input === undefined || step.input === null)
    return [];
  return Array.isArray(step.input) ? step.input : [step.input];
}

/** The steps a step of `kind` may read: those that make what it accepts, not itself. */
export function sources(
  steps: readonly Step[],
  kind: StepKind,
  self?: string
): Step[] {
  const wanted = ACCEPTS[kind];
  return steps.filter(
    (s) => s.id !== self && wanted && PRODUCES[s.kind] === wanted
  );
}

/** A fresh id for a step of `kind`: the kind's short name, numbered when taken. */
export function freeId(steps: readonly Step[], kind: StepKind): string {
  const base = {
    encode: "encode",
    join: "join",
    reduce: "reduce",
    graph: "graph",
    neurometrics: "nm",
    classical: "classical",
    classify: "ab",
    nf_target: "nf",
    navigation: "nav",
  }[kind];
  const taken = new Set(steps.map((s) => s.id));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}${n}`)) return `${base}${n}`;
}

/** A new step of `kind` with the backend's defaults, reading the last step it can read. */
export function newStep(steps: readonly Step[], kind: StepKind): Step {
  const id = freeId(steps, kind);
  const last = sources(steps, kind).at(-1)?.id ?? "";
  switch (kind) {
    case "encode":
      return { id, kind, model: "petrus" };
    case "join": {
      const two = sources(steps, kind)
        .slice(-2)
        .map((s) => s.id);
      return { id, kind, input: two };
    }
    case "reduce":
      return {
        id,
        kind,
        input: last,
        scope: "run",
        variance: 0.9,
        method: "pca",
        perplexity: 30,
      };
    case "graph":
      return graphStep(id, last);
    case "neurometrics":
      return {
        id,
        kind,
        input: last,
        measures: [...NEURO_MEASURES],
        fit: "full",
      };
    case "classical": {
      const bands = steps.find(
        (s) => s.kind === "encode" && BAND_MODELS.includes(s.model ?? "")
      );
      return { id, kind, input: bands?.id ?? last };
    }
    case "classify":
      return { id, kind, input: last, validation: [...VALIDATIONS] };
    case "nf_target":
      return { id, kind, input: last, score: "d_prime", alpha: 1 };
    case "navigation":
      return { id, kind, input: last, lam: 4, temperature: 0.08, target: "a" };
  }
}

/** A step with one field changed; changing the id renames every reference to it. */
export function updateStep(
  steps: readonly Step[],
  id: string,
  changes: Partial<Record<string, unknown>>
): Step[] {
  const renamed =
    typeof changes.id === "string" && changes.id !== id ? changes.id : null;
  return steps.map((s) => {
    let next = (s.id === id ? { ...s, ...changes } : s) as Step;
    if (renamed && "input" in next) {
      const input = next.input;
      next = {
        ...next,
        input: Array.isArray(input)
          ? input.map((i) => (i === id ? renamed : i))
          : input === id
            ? renamed
            : input,
      } as Step;
    }
    return next;
  });
}

/** The graph without step `id`; steps that read it keep the dangling name (the checks say so). */
export function removeStep(steps: readonly Step[], id: string): Step[] {
  return steps.filter((s) => s.id !== id);
}

/** A sweep's values as the editor writes them: comma-separated. */
export function sweepText(values: readonly unknown[] | undefined): string {
  return (values ?? [])
    .map((v) => (v === null ? "auto" : String(v)))
    .join(", ");
}

/**
 * A sweep typed in the editor: numbers for numeric parameters (`auto` = null for
 * epsilon and delta), names for the others. Empty text, no sweep.
 */
export function parseSweep(param: string, text: string): unknown[] {
  const parts = text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const numeric = [
    "variance",
    "epsilon",
    "delta",
    "k",
    "scale",
    "alpha",
    "perplexity",
    "lam",
  ].includes(param);
  const auto = param === "epsilon" || param === "delta";
  return parts.map((p) =>
    numeric ? (p === "auto" && auto ? null : Number(p)) : p
  );
}

/** How many variants the sweeps expand to. */
export function variantCount(steps: readonly Step[]): number {
  return steps.reduce(
    (n, s) =>
      Object.values(s.sweep ?? {}).reduce<number>(
        (m, values) => m * Math.max(1, values.length),
        n
      ),
    1
  );
}

/** What is wrong with a graph, as `[code, step id or ""]`; bt-ops checks the rest. */
export type StepProblem =
  | ["empty", ""]
  | ["tooMany", ""]
  | ["badId", string]
  | ["duplicateId", string]
  | ["missingInput", string]
  | ["wrongInput", string]
  | ["cycle", string]
  | ["badSweep", string]
  | ["tooManyVariants", ""]
  | ["classifyNeedsAb", string]
  | ["classicalNeedsBands", string]
  | ["forwardNeedsPerson", string];

export function stepProblems(
  steps: readonly Step[],
  question: "explore" | "ab" | "retest"
): StepProblem[] {
  const out: StepProblem[] = [];
  if (steps.length === 0) out.push(["empty", ""]);
  if (steps.length > MAX_STEPS) out.push(["tooMany", ""]);
  const byId = new Map<string, Step>();
  for (const s of steps) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(s.id)) out.push(["badId", s.id]);
    if (byId.has(s.id)) out.push(["duplicateId", s.id]);
    byId.set(s.id, s);
  }
  for (const s of steps) {
    for (const source of inputsOf(s)) {
      const from = byId.get(source);
      if (!from) out.push(["missingInput", s.id]);
      else if (PRODUCES[from.kind] !== ACCEPTS[s.kind])
        out.push(["wrongInput", s.id]);
    }
    if (s.kind === "join" && inputsOf(s).length < 2)
      out.push(["missingInput", s.id]);
    for (const [param, values] of Object.entries(s.sweep ?? {})) {
      const bad =
        !(SWEEPABLE[s.kind] ?? []).includes(param) ||
        values.length < 1 ||
        values.length > MAX_VARIANTS ||
        values.some((v) => typeof v === "number" && !Number.isFinite(v));
      if (bad) out.push(["badSweep", s.id]);
    }
    if (s.kind === "classify" && question !== "ab")
      out.push(["classifyNeedsAb", s.id]);
    if (s.kind === "classical") {
      const from = byId.get(inputsOf(s)[0] ?? "");
      if (
        from &&
        !(from.kind === "encode" && BAND_MODELS.includes(from.model ?? ""))
      )
        out.push(["classicalNeedsBands", s.id]);
    }
    if (
      s.kind === "neurometrics" &&
      (s.fit === "forward" || (s.sweep?.fit ?? []).includes("forward"))
    ) {
      const graph = byId.get(inputsOf(s)[0] ?? "");
      const reduce = graph ? byId.get(inputsOf(graph)[0] ?? "") : undefined;
      if (
        !reduce ||
        reduce.kind !== "reduce" ||
        reduce.scope !== "person" ||
        reduce.sweep?.scope ||
        (reduce.method ?? "pca") !== "pca" ||
        reduce.sweep?.method
      )
        out.push(["forwardNeedsPerson", s.id]);
    }
  }
  // a cycle: a step reached again while its inputs are being visited
  const state = new Map<string, "visiting" | "done">();
  const visit = (id: string): boolean => {
    if (state.get(id) === "done") return false;
    if (state.get(id) === "visiting") return true;
    state.set(id, "visiting");
    const step = byId.get(id);
    const looped = step
      ? inputsOf(step).some((i) => byId.has(i) && visit(i))
      : false;
    state.set(id, "done");
    return looped;
  };
  for (const s of steps) if (visit(s.id)) out.push(["cycle", s.id]);
  if (variantCount(steps) > MAX_VARIANTS) out.push(["tooManyVariants", ""]);
  return out;
}

/** A starter graph: what it is for, the steps, the unit, and an A/B question or not. */
export interface Template {
  key:
    | "standard"
    | "joined"
    | "radius"
    | "covers"
    | "trails"
    | "landscape"
    | "nfTarget"
    | "classical"
    | "navigation"
    | "pcaTsne";
  unit: LabGraphExperiment["unit"];
  /** The template's classifier needs an A/B question. */
  ab: boolean;
  steps: Step[];
}

const PETRUS: Step = { id: "petrus", kind: "encode", model: "petrus" };
const BANDS: Step = { id: "bands", kind: "encode", model: "band_power" };
const NM_ALL = [...NEURO_MEASURES];
/** A reduce step in full: the backend's defaults for what the template leaves out. */
const reduce = (
  id: string,
  input: string,
  scope: (typeof SCOPES)[number],
  method: (typeof METHODS)[number] = "pca"
): Step => ({
  id,
  kind: "reduce",
  input,
  scope,
  variance: 0.9,
  method,
  perplexity: 30,
});

/** A graph step in full: the backend's defaults, a fixed cover unless `method` says. */
export function graphStep(
  id: string,
  input: string,
  method: (typeof COVERS)[number] = "fixed",
  extra: Partial<Extract<Step, { kind: "graph" }>> = {}
): Step {
  return {
    id,
    kind: "graph",
    input,
    method,
    epsilon: null,
    delta: null,
    k: 10,
    scale: 1,
    delta_from: "nodes",
    k_scope: "recording",
    k_per_windows: 480,
    density_power: 1,
    ...extra,
  } as Step;
}

/**
 * Starters that read reasonably, each a known question of the lab:
 * `standard` the form's chain; `joined` Petrus beside band power; `radius` the cover at
 * three radii; `covers` the fixed, variable-radius and CkNN covers of one reduction side
 * by side (nodes, components, Betti-1); `trails` statistics of each recording on its own map; `landscape` each
 * person's map fitted on earlier sessions (forward) with personalised validation;
 * `nfTarget` the learned neurofeedback target on each person's map; `classical` band
 * power alone, the baseline any encoder should beat; `navigation` the product's
 * neurofeedback reward on each person's map, probed by lambda; `pcaTsne` the same chain
 * on a PCA and on a t-SNE layout side by side.
 */
export const TEMPLATES: readonly Template[] = [
  {
    key: "standard",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "run"),
      graphStep("graph", "reduce"),
      {
        id: "nm",
        kind: "neurometrics",
        input: "graph",
        measures: NM_ALL,
        fit: "full",
      },
    ],
  },
  {
    key: "joined",
    unit: "recording_block",
    ab: true,
    steps: [
      PETRUS,
      BANDS,
      { id: "join", kind: "join", input: ["petrus", "bands"] },
      reduce("reduce", "join", "run"),
      graphStep("graph", "reduce"),
      {
        id: "nm",
        kind: "neurometrics",
        input: "graph",
        measures: NM_ALL,
        fit: "full",
      },
      { id: "classical", kind: "classical", input: "bands" },
      {
        id: "ab_petrus",
        kind: "classify",
        input: "petrus",
        validation: [...VALIDATIONS],
      },
      {
        id: "ab_joined",
        kind: "classify",
        input: "join",
        validation: [...VALIDATIONS],
      },
    ],
  },
  {
    key: "radius",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "run"),
      graphStep("graph", "reduce", "fixed", {
        sweep: { scale: [0.7, 1, 1.4] },
      }),
      {
        id: "nm",
        kind: "neurometrics",
        input: "graph",
        measures: NM_ALL,
        fit: "full",
      },
    ],
  },
  {
    key: "covers",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "run"),
      graphStep("fixed", "reduce", "fixed"),
      graphStep("variable", "reduce", "variable"),
      graphStep("cknn", "reduce", "cknn"),
      ...(["fixed", "variable", "cknn"] as const).map((cover): Step => ({
        id: `nm_${cover}`,
        kind: "neurometrics",
        input: cover,
        measures: NM_ALL,
        fit: "full",
      })),
    ],
  },
  {
    key: "trails",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "recording"),
      graphStep("graph", "reduce"),
      {
        id: "nm",
        kind: "neurometrics",
        input: "graph",
        measures: NM_ALL,
        fit: "full",
      },
    ],
  },
  {
    key: "landscape",
    unit: "recording_block",
    ab: true,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "person"),
      graphStep("graph", "reduce"),
      {
        id: "nm",
        kind: "neurometrics",
        input: "graph",
        measures: NM_ALL,
        fit: "forward",
      },
      {
        id: "ab",
        kind: "classify",
        input: "petrus",
        validation: ["personalized", "new_person"],
      },
    ],
  },
  {
    key: "nfTarget",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "person"),
      graphStep("graph", "reduce"),
      {
        id: "nf",
        kind: "nf_target",
        input: "graph",
        score: "d_prime",
        alpha: 1,
      },
      {
        id: "nm",
        kind: "neurometrics",
        input: "graph",
        measures: NM_ALL,
        fit: "full",
      },
    ],
  },
  {
    key: "classical",
    unit: "recording_block",
    ab: true,
    steps: [
      BANDS,
      { id: "classical", kind: "classical", input: "bands" },
      {
        id: "ab",
        kind: "classify",
        input: "bands",
        validation: [...VALIDATIONS],
      },
    ],
  },
  {
    key: "navigation",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce", "petrus", "person"),
      graphStep("graph", "reduce"),
      {
        id: "nav",
        kind: "navigation",
        input: "graph",
        lam: 4,
        temperature: 0.08,
        target: "a",
      },
    ],
  },
  {
    key: "pcaTsne",
    unit: "recording_block",
    ab: false,
    steps: [
      PETRUS,
      reduce("reduce_pca", "petrus", "person"),
      reduce("reduce_tsne", "petrus", "person", "tsne"),
      graphStep("graph_pca", "reduce_pca"),
      graphStep("graph_tsne", "reduce_tsne"),
      {
        id: "nm_pca",
        kind: "neurometrics",
        input: "graph_pca",
        measures: NM_ALL,
        fit: "full",
      },
      {
        id: "nm_tsne",
        kind: "neurometrics",
        input: "graph_tsne",
        measures: NM_ALL,
        fit: "full",
      },
    ],
  },
];

/** A template's steps for the question asked: without its classifiers when not A/B. */
export function templateSteps(
  template: Template,
  question: "explore" | "ab" | "retest"
): Step[] {
  const steps = structuredClone(template.steps) as Step[];
  return question === "ab" ? steps : steps.filter((s) => s.kind !== "classify");
}
