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
  LabVariant,
} from "@console/lib/client";
import { type LabForm, fit, fromExperiment, metric, toExperiment } from "./lab";
import { KINDS, type Step } from "./steps";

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

/** The largest pool of traced windows bt-ops accepts. */
export const MAX_POOL = 24;

/**
 * The form as a step graph: its question and filters with the editor's steps, unit,
 * project and traced windows, and whatever a copied run kept (routes, expectations,
 * pins). A test-retest question stays the form's: the graph does not run it.
 */
export function toGraph(form: LabForm): LabGraphExperiment {
  const experiment = toExperiment(form);
  return {
    ...form.graphExtras,
    version: 2,
    title: experiment.title,
    project: form.project.trim(),
    question: experiment.question,
    filters: experiment.filters,
    unit: form.unit,
    steps: structuredClone(form.steps),
    trace: {
      pool: Math.max(0, Math.min(MAX_POOL, Math.round(form.pool))),
      seed: 0,
    },
  };
}

/** A stored graph back in the form, to edit a copy of it (traced ids are drawn anew). */
export function fromGraph(config: LabGraphExperiment): LabForm {
  const form = fromExperiment({
    title: config.title,
    question: config.question,
    filters: config.filters,
    preprocessing: "standard",
    artefacts: "standard",
    encoding: "standard",
  } as LabExperiment);
  return {
    ...form,
    asGraph: true,
    project: config.project ?? "",
    pool: config.trace?.pool ?? form.pool,
    steps: structuredClone(config.steps).filter((s): s is Step =>
      (KINDS as readonly string[]).includes(s.kind)
    ),
    unit: config.unit,
    graphExtras: {
      routes: config.routes,
      expectations: config.expectations,
      pins: config.pins,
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
  graph: ["scale", "delta", "epsilon"],
  reduce: ["variance"],
  nf_target: ["alpha"],
  navigation: ["lam"],
};

/** Parameters whose stops bt-ops picks (backend `graph.DEFAULT_STOPS`). */
export const DEFAULT_STOPS: readonly LabProbe["param"][] = [
  "scale",
  "delta",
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
      // delta is the adaptive covers' multiplier: a fixed cover has none to slide
      .filter(
        (p) =>
          !(
            p === "delta" &&
            s.kind === "graph" &&
            (s.method ?? "fixed") === "fixed"
          )
      )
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

/** One cover of a run, for the side-by-side comparison of cover methods. */
export interface CoverRow {
  step: string;
  method: "fixed" | "variable" | "cknn";
  /** `k` of an adaptive cover; null for a fixed one. */
  k: number | null;
  nodes: number | null;
  components: number | null;
  betti1: number | null;
  betti1PerNode: number | null;
  /** The fixed radius, or delta times the median centre scale. */
  radius: number | null;
  /** 90th over 10th percentile of the balls' radii: 1 when fixed. */
  spread: number | null;
  delta: number | null;
  /** The run-wide cover's drawing, when bt-ops drew one. */
  graph: LabGroupGraph | null;
}

/**
 * Every graph step of a variant with its shape (backend OPS-0006 amendment (e)): node
 * count, components and Betti-1, read from the step's observations, so fixed, variable
 * and CkNN covers stand side by side. A value routed off reads null.
 */
export function coverRows(
  variant: LabVariant,
  config: LabGraphExperiment
): CoverRow[] {
  const values = new Map(variant.observations.map((o) => [o.name, o.value]));
  const read = (step: string, name: string): number | null =>
    values.get(`${step}.${name}`) ?? null;
  const swept = variant.overrides ?? {};
  return config.steps.flatMap((s) => {
    if (s.kind !== "graph") return [];
    const method = (swept[`${s.id}.method`] ??
      s.method ??
      "fixed") as CoverRow["method"];
    const k = (swept[`${s.id}.k`] ?? s.k ?? 10) as number;
    return [
      {
        step: s.id,
        method,
        k: method === "fixed" ? null : k,
        nodes: read(s.id, "n_nodes"),
        components: read(s.id, "n_components"),
        betti1: read(s.id, "betti1"),
        betti1PerNode: read(s.id, "betti1_per_node"),
        radius: read(s.id, "epsilon"),
        spread: read(s.id, "radius_spread"),
        delta: read(s.id, "delta"),
        graph:
          (variant.graphs ?? []).find(
            (g) => g.step === s.id && g.group === "run"
          ) ?? null,
      },
    ];
  });
}
