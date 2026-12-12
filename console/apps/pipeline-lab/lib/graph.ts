import type {
  LabAnyResult,
  LabConfig,
  LabExperiment,
  LabGraphExperiment,
  LabGraphResult,
  LabGroupGraph,
  LabNavigationField,
  LabProbe,
  LabProbeResult,
  LabResult,
  LabSample,
  LabStop,
} from "@console/lib/client";
import { type LabForm, METRICS, fit, metric, toExperiment } from "./lab";

/**
 * The lab's step graphs, probes and traced windows (backend OPS-0006, amendments of
 * 2026-12-12): which kind a stored run is, the graph the form sends when it follows
 * windows, the traced windows' colours, a step's view of a window as rows, what a
 * probe may slide, and a cover's drawing. Pure; the sections draw.
 */

/** Whether a stored configuration is a step graph (`"version": 2`). */
export function isGraphConfig(config: LabConfig): config is LabGraphExperiment {
  return "version" in config && config.version === 2;
}

/** Whether a stored configuration is a probe. */
export function isProbeConfig(config: LabConfig): config is LabProbe {
  return "kind" in config && config.kind === "probe";
}

/** Whether a stored configuration is the form's experiment. */
export function isFormConfig(config: LabConfig): config is LabExperiment {
  return !isGraphConfig(config) && !isProbeConfig(config);
}

export function isGraphResult(result: LabAnyResult): result is LabGraphResult {
  return "version" in result && result.version === 2;
}

export function isProbeResult(result: LabAnyResult): result is LabProbeResult {
  return "kind" in result && result.kind === "probe";
}

export function isFormResult(result: LabAnyResult): result is LabResult {
  return !isGraphResult(result) && !isProbeResult(result);
}

/** What the form adds when it runs as a graph: a project, traced windows, the NF target. */
export interface GraphOptions {
  project: string;
  /** Windows followed through every step (0-24). */
  pool: number;
  /** Add the learned neurofeedback target on the graph. */
  nf: boolean;
  /** Add the navigation potential (the product's neurofeedback default) on the graph. */
  navigation?: boolean;
}

/** The largest pool of traced windows bt-ops accepts. */
export const MAX_POOL = 24;

/**
 * The form as a step graph (backend `graph.from_form`, unit `recording_block`): Petrus,
 * a run-wide PCA, one cover at the form's radius, its NeuroMetrics, a new-person
 * classifier for an A/B question, and the NF target when asked. A test-retest question
 * stays the form's: the graph does not run it.
 */
export function toGraph(
  form: LabForm,
  options: GraphOptions
): LabGraphExperiment {
  const experiment = toExperiment(form);
  const measures = METRICS.filter(
    (m) => m !== "modularity" && form.metrics.includes(m)
  );
  const steps: LabGraphExperiment["steps"] = [
    { id: "petrus", kind: "encode", model: "petrus" },
    {
      id: "reduce",
      kind: "reduce",
      input: "petrus",
      scope: "run",
      variance: 0.9,
    },
    {
      id: "graph",
      kind: "graph",
      input: "reduce",
      epsilon: experiment.graph?.eps ?? null,
      scale: 1,
    },
    {
      id: "nm",
      kind: "neurometrics",
      input: "graph",
      measures: measures.length ? measures : ["entropy"],
      fit: "full",
    },
  ] as LabGraphExperiment["steps"];
  if (form.kind === "ab")
    steps.push({
      id: "ab",
      kind: "classify",
      input: "petrus",
      validation: ["new_person"],
    } as LabGraphExperiment["steps"][number]);
  if (options.nf)
    steps.push({
      id: "nf",
      kind: "nf_target",
      input: "graph",
      score: "d_prime",
      alpha: 1,
    } as LabGraphExperiment["steps"][number]);
  if (options.navigation)
    steps.push({
      id: "nav",
      kind: "navigation",
      input: "graph",
      lam: 4,
      target: "a",
    } as LabGraphExperiment["steps"][number]);
  return {
    version: 2,
    title: experiment.title,
    project: options.project.trim(),
    question: experiment.question,
    filters: experiment.filters,
    unit: "recording_block",
    steps,
    trace: {
      pool: Math.max(0, Math.min(MAX_POOL, Math.round(options.pool))),
      seed: 0,
    },
  };
}

/**
 * Twelve colours for traced windows (backend `trace.PALETTE`): the id picks one, so a
 * window keeps its colour on every step, stop and rerun. Saturated, unlike the labels'.
 */
export const SAMPLE_COLOURS = [
  "#ff3b30",
  "#0a84ff",
  "#34c759",
  "#ff9f0a",
  "#bf5af2",
  "#00c7be",
  "#ff2d55",
  "#5e5ce6",
  "#a2845e",
  "#30d158",
  "#64d2ff",
  "#ffd60a",
] as const;

/** A traced window's colour from its index (`LabSample.colour`). */
export function sampleColour(index: number): string {
  const i = ((Math.trunc(index) % 12) + 12) % 12;
  return SAMPLE_COLOURS[i];
}

/** A traced window's colour from its id (`W` + 7 hex), as bt-ops picks it. */
export function colourOfId(id: string): string {
  const n = Number.parseInt(id.slice(1), 16);
  return sampleColour(Number.isFinite(n) ? n % 12 : 0);
}

/**
 * "Another one": the first traced window of the pool not followed yet, or null when
 * every one is shown (then a rerun with a larger pool draws more).
 */
export function anotherOne(
  samples: readonly LabSample[],
  shown: readonly string[]
): string | null {
  return samples.find((s) => !shown.includes(s.id))?.id ?? null;
}

const num = (value: unknown): string =>
  typeof value === "number" ? metric(value) : "–";

/**
 * A step's view of a traced window as `[key, text]` rows, in the order bt-ops wrote
 * them: numbers to three digits, a point as `(x, y)`, a vector's first values on one
 * line, band power and a unit's numbers one row each.
 */
export function viewRows(view: Record<string, unknown>): [string, string][] {
  const rows: [string, string][] = [];
  for (const [key, value] of Object.entries(view)) {
    if (value === null || value === undefined) rows.push([key, "–"]);
    else if (key === "xy" && Array.isArray(value))
      rows.push([key, `(${value.map(num).join(", ")})`]);
    else if (Array.isArray(value)) rows.push([key, value.map(num).join(" ")]);
    else if (typeof value === "object")
      for (const [name, v] of Object.entries(value as Record<string, unknown>))
        rows.push([`${key}.${name}`, num(v)]);
    else if (typeof value === "boolean") rows.push([key, value ? "✓" : "✗"]);
    else if (typeof value === "number") rows.push([key, metric(value)]);
    else rows.push([key, String(value)]);
  }
  return rows;
}

/** What a probe may slide, per step kind (backend `graph.PROBE_PARAMS`), first = default. */
export const PROBE_PARAMS: Record<string, readonly LabProbe["param"][]> = {
  graph: ["scale", "epsilon"],
  reduce: ["variance"],
  nf_target: ["alpha"],
  navigation: ["lam"],
};

/** Parameters whose stops bt-ops picks (backend `graph.DEFAULT_STOPS`). */
export const DEFAULT_STOPS: readonly LabProbe["param"][] = [
  "scale",
  "variance",
  "alpha",
  "lam",
];

/** The `(step, param)` pairs a graph run offers to probe, in the graph's order. */
export function probeTargets(
  config: LabGraphExperiment
): { step: string; param: LabProbe["param"] }[] {
  return config.steps.flatMap((s) =>
    (PROBE_PARAMS[s.kind] ?? [])
      .filter((p) => DEFAULT_STOPS.includes(p))
      .map((param) => ({ step: s.id, param }))
  );
}

/** The probe's request; the title says what it slides. */
export function toProbe(
  parent: string,
  step: string,
  param: LabProbe["param"]
): LabProbe {
  return { kind: "probe", parent, step, param, title: "" };
}

/** The stop closest to `value`, as an index (a slider moves between stops). */
export function nearestStop(stops: readonly LabStop[], value: number): number {
  let best = 0;
  for (let i = 1; i < stops.length; i++)
    if (Math.abs(stops[i].value - value) < Math.abs(stops[best].value - value))
      best = i;
  return best;
}

/** A stop's value as the slider labels it. */
export function stopText(value: number): string {
  return Math.abs(value) >= 100 || Number.isInteger(value)
    ? String(value)
    : value.toPrecision(3).replace(/\.?0+$/, "");
}

/** A cover in an SVG box, y up: each ball's place and radius (by mass), and the edges. */
export function coverDrawing(
  graph: LabGroupGraph,
  width: number,
  height: number
) {
  const pad = 14;
  const sx = fit(graph.x, width, pad);
  const sy = fit(graph.y, height, pad);
  const most = Math.max(1, ...graph.mass);
  const nodes = graph.x.map((x, i) => ({
    i,
    x: sx(x),
    y: height - sy(graph.y[i]),
    r: 2.5 + 7.5 * Math.sqrt(graph.mass[i] / most),
  }));
  const edges = graph.edges
    .filter(([a, b]) => a < nodes.length && b < nodes.length)
    .map(([a, b]) => ({ a: nodes[a], b: nodes[b] }));
  return { nodes, edges };
}

/** The cover a traced window sits on at a graph step: its group's, else the run's. */
export function coverFor(
  graphs: readonly LabGroupGraph[],
  step: string,
  group: unknown
): LabGroupGraph | null {
  const mine = graphs.filter((g) => g.step === step);
  return mine.find((g) => g.group === group) ?? mine[0] ?? null;
}

/** The graph steps of a graph run, in its order. */
export function graphSteps(config: LabGraphExperiment): string[] {
  return config.steps.filter((s) => s.kind === "graph").map((s) => s.id);
}

/**
 * A navigation field in an SVG box, y up: the wells as grey cells (darker = deeper,
 * unexplored left blank), the arrows of `-grad Phi` (`length` px long), the target.
 */
export function fieldDrawing(
  field: LabNavigationField,
  width: number,
  height: number,
  length = 9
) {
  const [x0, x1, y0, y1] = field.bounds;
  const px = (x: number) => ((x - x0) / (x1 - x0 || 1)) * width;
  const py = (y: number) => height - ((y - y0) / (y1 - y0 || 1)) * height;
  const n = Math.max(1, field.n);
  const cw = width / n;
  const ch = height / n;
  const cells = field.z.flatMap((row, j) =>
    row.flatMap((z, i) =>
      z < 1
        ? [
            {
              x: i * cw,
              y: height - (j + 1) * ch,
              w: cw + 0.5,
              h: ch + 0.5,
              depth: 1 - z,
            },
          ]
        : []
    )
  );
  const arrows = field.arrows.map(([x, y, ux, uy]) => {
    const cx = px(x);
    const cy = py(y);
    const dx = (ux * length) / 2;
    const dy = (-uy * length) / 2;
    return { x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy };
  });
  return {
    cells,
    arrows,
    target: { x: px(field.target[0]), y: py(field.target[1]) },
  };
}
