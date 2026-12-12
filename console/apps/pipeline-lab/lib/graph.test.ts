import { expect, test } from "vitest";
import type { LabGraphExperiment, LabSample } from "@console/lib/client";
import {
  SAMPLE_COLOURS,
  anotherOne,
  colourOfId,
  coverDrawing,
  coverFor,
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

test("the form becomes a straight graph that follows windows", () => {
  const form = {
    ...defaultForm(),
    title: "Go vs no-go",
    kind: "ab" as const,
    label: "trial" as const,
    a: "go",
    b: "nogo",
    eps: "2.5",
  };
  const graph = toGraph(form, { project: " Alpha ", pool: 30, nf: true });
  expect(graph.version).toBe(2);
  expect(graph.project).toBe("Alpha");
  expect(graph.trace).toEqual({ pool: 24, seed: 0 });
  expect(graph.unit).toBe("recording_block");
  expect(graph.steps.map((s) => s.kind)).toEqual([
    "encode",
    "reduce",
    "graph",
    "neurometrics",
    "classify",
    "nf_target",
  ]);
  const cover = graph.steps.find((s) => s.kind === "graph");
  expect(cover).toMatchObject({ epsilon: 2.5, input: "reduce" });
  const nm = graph.steps.find((s) => s.kind === "neurometrics");
  expect(nm).toMatchObject({
    measures: expect.not.arrayContaining(["modularity"]),
  });
  expect(graph.question).toEqual(toExperiment(form).question);
  const explore = toGraph(
    { ...defaultForm(), title: "x" },
    { project: "", pool: 0, nf: false }
  );
  expect(explore.steps.map((s) => s.id)).toEqual([
    "petrus",
    "reduce",
    "graph",
    "nm",
  ]);
});

test("stored configurations are told apart", () => {
  const graph = toGraph(
    { ...defaultForm(), title: "x" },
    { project: "", pool: 8, nf: false }
  );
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
  const graph = toGraph(
    { ...defaultForm(), title: "x" },
    { project: "", pool: 8, nf: true }
  );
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
  const form = { ...defaultForm(), kind: "ab" as const, a: "A", b: "B" };
  const graph = toGraph(form, {
    project: "",
    pool: 0,
    nf: false,
    navigation: true,
  });
  const nav = graph.steps.find((s) => s.kind === "navigation");
  expect(nav).toMatchObject({ id: "nav", input: "graph", lam: 4, target: "a" });
  expect(probeTargets(graph)).toContainEqual({ step: "nav", param: "lam" });
  expect(
    toGraph(form, { project: "", pool: 0, nf: false }).steps.some(
      (s) => s.kind === "navigation"
    )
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
