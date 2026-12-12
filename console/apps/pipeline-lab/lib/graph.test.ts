import { expect, test } from "vitest";
import type {
  LabGraphExperiment,
  LabSample,
  LabVariant,
} from "@console/lib/client";
import {
  SAMPLE_COLOURS,
  anotherOne,
  colourOfId,
  coverDrawing,
  coverFor,
  coverRows,
  fromGraph,
  fieldDrawing,
  isFormConfig,
  isGraphConfig,
  isProbeConfig,
  nearestStop,
  probeTargets,
  sampleColour,
  stopText,
  toGraph,
  viewRows,
} from "./graph";
import { defaultForm, toExperiment } from "./lab";
import { TEMPLATES } from "./steps";

const sample = (id: string): LabSample => ({
  id,
  colour: 0,
  person: "p",
  session: 1,
  block: 1,
  block_name: "Rest",
  label: "A",
  unit: 0,
  steps: {},
});

test("the form becomes a graph with its steps, unit, project and pool", () => {
  const form = {
    ...defaultForm(),
    title: "Go vs no-go",
    kind: "ab" as const,
    label: "trial" as const,
    a: "go",
    b: "nogo",
    asGraph: true,
    project: " Alpha ",
    pool: 30,
    unit: "person_label" as const,
    graphExtras: { routes: { "nm.entropy": "observe" as const } },
  };
  const graph = toGraph(form);
  expect(graph.version).toBe(2);
  expect(graph.project).toBe("Alpha");
  expect(graph.trace).toEqual({ pool: 24, seed: 0 });
  expect(graph.unit).toBe("person_label");
  expect(graph.routes).toEqual({ "nm.entropy": "observe" });
  expect(graph.steps.map((s) => s.id)).toEqual([
    "petrus",
    "reduce",
    "graph",
    "nm",
  ]);
  expect(graph.steps).not.toBe(form.steps);
  expect(graph.question).toEqual(toExperiment(form).question);
  // and back, to edit a copy
  const back = fromGraph(graph);
  expect(back).toMatchObject({
    title: "Go vs no-go",
    kind: "ab",
    a: "go",
    asGraph: true,
    project: "Alpha",
    pool: 24,
    unit: "person_label",
    graphExtras: { routes: { "nm.entropy": "observe" } },
  });
  expect(back.steps).toEqual(graph.steps);
});

test("stored configurations are told apart", () => {
  const graph = toGraph({ ...defaultForm(), title: "x" });
  const form = toExperiment({ ...defaultForm(), title: "x" });
  const probe = {
    kind: "probe" as const,
    parent: "p",
    step: "graph",
    param: "scale" as const,
    title: "",
  };
  expect([
    isGraphConfig(graph),
    isProbeConfig(graph),
    isFormConfig(graph),
  ]).toEqual([true, false, false]);
  expect([
    isGraphConfig(probe),
    isProbeConfig(probe),
    isFormConfig(probe),
  ]).toEqual([false, true, false]);
  expect([
    isGraphConfig(form),
    isProbeConfig(form),
    isFormConfig(form),
  ]).toEqual([false, false, true]);
});

test("a window keeps its colour, from its index or its id", () => {
  expect(sampleColour(3)).toBe(SAMPLE_COLOURS[3]);
  expect(sampleColour(15)).toBe(SAMPLE_COLOURS[3]);
  expect(sampleColour(-1)).toBe(SAMPLE_COLOURS[11]);
  expect(colourOfId("W000000F")).toBe(SAMPLE_COLOURS[15 % 12]);
  expect(colourOfId("Wzz")).toBe(SAMPLE_COLOURS[0]);
});

test("another one is the next window not shown, then none", () => {
  const pool = [sample("W1"), sample("W2")];
  expect(anotherOne(pool, ["W1"])).toBe("W2");
  expect(anotherOne(pool, ["W1", "W2"])).toBeNull();
});

test("a step's view becomes rows", () => {
  expect(
    viewRows({
      dim: 64,
      values: [1, 0.12345],
      xy: [0.5, -2],
      named: { "alpha:TP9": 1.5 },
      in_classifier: true,
      group: "p01",
      ball: null,
    })
  ).toEqual([
    ["dim", "64.0"],
    ["values", "1.00 0.123"],
    ["xy", "(0.500, -2.00)"],
    ["named.alpha:TP9", "1.50"],
    ["in_classifier", "✓"],
    ["group", "p01"],
    ["ball", "–"],
  ]);
});

test("a graph run offers its cheap parameters to probe", () => {
  const nf = TEMPLATES.find((t) => t.key === "nfTarget");
  const graph = toGraph({ ...defaultForm(), title: "x", steps: nf!.steps });
  expect(probeTargets(graph as LabGraphExperiment)).toEqual([
    { step: "reduce", param: "variance" },
    { step: "graph", param: "scale" },
    { step: "nf", param: "alpha" },
  ]);
});

test("stops: nearest and as text", () => {
  const stops = [0.5, 1, 2].map((value) => ({ value }));
  expect(nearestStop(stops, 1.2)).toBe(1);
  expect(nearestStop(stops, 9)).toBe(2);
  expect(stopText(1)).toBe("1");
  expect(stopText(1.15)).toBe("1.15");
  expect(stopText(0.03)).toBe("0.03");
});

test("a cover is drawn in its box with balls by mass, and found per group", () => {
  const graph = {
    step: "graph",
    group: "p01",
    epsilon: 1,
    x: [0, 1, 2],
    y: [0, 1, 0],
    mass: [1, 4, 0],
    labels: [{}, {}, {}],
    edges: [[0, 1] as [number, number], [1, 9] as [number, number]],
  };
  const { nodes, edges } = coverDrawing(graph, 100, 50);
  expect(nodes[0].x).toBeLessThan(nodes[2].x);
  expect(nodes[1].y).toBeLessThan(nodes[0].y); // y up
  expect(nodes[1].r).toBeGreaterThan(nodes[0].r);
  expect(edges).toHaveLength(1);
  const run = { ...graph, group: "run" };
  expect(coverFor([run, graph], "graph", "p01")).toBe(graph);
  expect(coverFor([run], "graph", "p02")).toBe(run);
  expect(coverFor([run], "other", "p01")).toBeNull();
});

test("the navigation potential is a step on the graph, probed by lambda", () => {
  const template = TEMPLATES.find((t) => t.key === "navigation")!;
  const form = {
    ...defaultForm(),
    kind: "ab" as const,
    a: "A",
    b: "B",
    asGraph: true,
    steps: structuredClone(template.steps),
  };
  const graph = toGraph(form);
  const nav = graph.steps.find((s) => s.kind === "navigation");
  expect(nav).toMatchObject({ id: "nav", input: "graph", lam: 4, target: "a" });
  expect(probeTargets(graph)).toContainEqual({ step: "nav", param: "lam" });
  expect(
    toGraph(defaultForm()).steps.some((s) => s.kind === "navigation")
  ).toBe(false);
});

test("a navigation field is drawn y up: deeper cells darker, arrows centred on their place", () => {
  const field = {
    step: "nav",
    group: "run",
    lam: 4,
    bounds: [0, 2, 0, 2],
    n: 2,
    z: [
      [0, 1],
      [0.5, 1],
    ],
    arrows: [[0.5, 0.5, 1, 0]],
    target: [2, 2],
    basins: 1,
  };
  const d = fieldDrawing(field, 100, 100, 10);
  // unexplored cells (z = 1) are left blank
  expect(d.cells).toHaveLength(2);
  expect(d.cells[0]).toMatchObject({ x: 0, y: 50, depth: 1 });
  expect(d.cells[1]).toMatchObject({ x: 0, y: 0, depth: 0.5 });
  expect(d.arrows[0]).toEqual({ x1: 20, y1: 75, x2: 30, y2: 75 });
  expect(d.target).toEqual({ x: 100, y: 0 });
});

test("the cover comparison offers delta on adaptive covers and reads each cover's shape", () => {
  const covers = TEMPLATES.find((t) => t.key === "covers");
  const graph = toGraph({
    ...defaultForm(),
    title: "x",
    steps: covers!.steps,
  }) as LabGraphExperiment;
  const graphProbes = probeTargets(graph).filter((p) =>
    ["fixed", "variable", "cknn"].includes(p.step)
  );
  expect(graphProbes).toEqual([
    { step: "fixed", param: "scale" },
    { step: "variable", param: "scale" },
    { step: "variable", param: "delta" },
    { step: "cknn", param: "scale" },
    { step: "cknn", param: "delta" },
  ]);
  const obs = (name: string, value: number | null) => ({
    name,
    value,
    status: "info",
  });
  const drawing = {
    step: "cknn",
    group: "run",
    epsilon: 1,
    x: [0],
    y: [0],
    mass: [3],
    labels: [{}],
    edges: [],
  };
  const variant = {
    name: "",
    overrides: { "cknn.k": 6 },
    columns: [],
    rows: [],
    scores: [],
    view: null,
    observations: [
      obs("fixed.n_nodes", 30),
      obs("fixed.n_components", 2),
      obs("fixed.betti1", 4),
      obs("fixed.radius_spread", 1),
      obs("cknn.n_nodes", 28),
      obs("cknn.delta", 1.4),
    ],
    graphs: [drawing],
  } as unknown as LabVariant;
  const rows = coverRows(variant, graph);
  expect(rows.map((r) => [r.step, r.method, r.k])).toEqual([
    ["fixed", "fixed", null],
    ["variable", "variable", 10],
    ["cknn", "cknn", 6],
  ]);
  expect(rows[0]).toMatchObject({
    nodes: 30,
    components: 2,
    betti1: 4,
    spread: 1,
    delta: null,
    graph: null,
  });
  expect(rows[1].nodes).toBeNull();
  expect(rows[2]).toMatchObject({ nodes: 28, delta: 1.4, graph: drawing });
});
