import { expect, test } from "vitest";
import {
  ENCODE_MODELS,
  KINDS,
  TEMPLATES,
  zooModel,
  type Step,
  freeId,
  newStep,
  parseSweep,
  removeStep,
  sources,
  stepProblems,
  sweepText,
  templateSteps,
  updateStep,
  variantCount,
} from "./steps";

const codes = (steps: Step[], q: "explore" | "ab" = "ab") =>
  stepProblems(steps, q).map(([code, id]) => `${code}:${id}`);

test("every template is a valid graph for its question", () => {
  for (const template of TEMPLATES) {
    expect(codes(templateSteps(template, "ab"))).toEqual([]);
    expect(codes(templateSteps(template, "explore"), "explore")).toEqual([]);
  }
  const landscape = TEMPLATES.find((t) => t.key === "landscape")!;
  expect(
    templateSteps(landscape, "explore").some((s) => s.kind === "classify")
  ).toBe(false);
  // a template is copied, never shared
  const steps = templateSteps(TEMPLATES[0], "ab");
  steps[0].id = "changed";
  expect(TEMPLATES[0].steps[0].id).toBe("petrus");
});

test("a new step of each kind is valid where it fits, with a free id", () => {
  let steps: Step[] = [];
  for (const kind of KINDS) steps = [...steps, newStep(steps, kind)];
  steps = [...steps, newStep(steps, "encode")];
  expect(steps.map((s) => s.id)).toEqual([
    "encode",
    "join",
    "reduce",
    "graph",
    "nm",
    "classical",
    "ab",
    "nf",
    "nav",
    "encode2",
  ]);
  expect(freeId(steps, "graph")).toBe("graph2");
  // join needs two inputs: with one encode it reads one, and says so
  expect(codes(steps)).toContain("missingInput:join");
  expect(codes(steps)).toContain("classicalNeedsBands:classical");
  const two = [
    { id: "a", kind: "encode", model: "petrus" },
    { id: "b", kind: "encode", model: "band_power" },
  ] as Step[];
  expect(newStep(two, "join")).toMatchObject({ input: ["a", "b"] });
  expect(newStep(two, "classical")).toMatchObject({ input: "b" });
  expect(sources(two, "reduce").map((s) => s.id)).toEqual(["a", "b"]);
  expect(sources(two, "graph")).toEqual([]);
});

test("renaming a step renames what reads it; removing leaves a dangling read", () => {
  const steps = templateSteps(TEMPLATES[1], "ab");
  const renamed = updateStep(steps, "petrus", { id: "reve" });
  expect(renamed.find((s) => s.id === "join")).toMatchObject({
    input: ["reve", "bands"],
  });
  expect(renamed.find((s) => s.id === "ab_petrus")).toMatchObject({
    input: "reve",
  });
  expect(codes(renamed)).toEqual([]);
  expect(codes(removeStep(renamed, "reve"))).toEqual([
    "missingInput:join",
    "missingInput:ab_petrus",
  ]);
});

test("the checks name what bt-ops would refuse", () => {
  const base = templateSteps(TEMPLATES[0], "ab");
  expect(codes([])).toEqual(["empty:"]);
  expect(codes(updateStep(base, "nm", { id: "Bad id" }))).toContain(
    "badId:Bad id"
  );
  expect(codes([...base, base[0]])).toContain("duplicateId:petrus");
  expect(codes(updateStep(base, "graph", { input: "petrus" }))).toContain(
    "wrongInput:graph"
  );
  expect(codes(updateStep(base, "nm", { fit: "forward" }))).toContain(
    "forwardNeedsPerson:nm"
  );
  expect(codes([...base, newStep(base, "classify")], "explore")).toContain(
    "classifyNeedsAb:ab"
  );
  const loop = updateStep(
    updateStep(base, "reduce", { input: "nm" }),
    "nm",
    {}
  );
  expect(
    codes(loop).some((c) => c.startsWith("wrongInput") || c.startsWith("cycle"))
  ).toBe(true);
  const swept = updateStep(base, "graph", {
    sweep: { scale: [0.5, 1, 2], epsilon: [1, 2, 3] },
  });
  expect(variantCount(swept)).toBe(9);
  expect(codes(swept)).toContain("tooManyVariants:");
  const tsne = updateStep(
    updateStep(base, "reduce", { scope: "person", method: "tsne" }),
    "nm",
    { fit: "forward" }
  );
  expect(codes(tsne)).toContain("forwardNeedsPerson:nm");
  expect(codes(updateStep(tsne, "reduce", { method: "pca" }))).not.toContain(
    "forwardNeedsPerson:nm"
  );
  expect(codes(updateStep(base, "graph", { sweep: { input: [1] } }))).toContain(
    "badSweep:graph"
  );
});

test("a cycle between steps of matching types is found", () => {
  const steps = [
    { id: "a", kind: "join", input: ["b", "c"] },
    { id: "b", kind: "join", input: ["a", "c"] },
    { id: "c", kind: "encode", model: "petrus" },
  ] as Step[];
  expect(codes(steps)).toContain("cycle:a");
});

test("sweeps are written and read as comma lists", () => {
  expect(parseSweep("scale", "0.7, 1,1.4")).toEqual([0.7, 1, 1.4]);
  expect(parseSweep("epsilon", "auto, 2")).toEqual([null, 2]);
  expect(parseSweep("scope", "run, person")).toEqual(["run", "person"]);
  expect(parseSweep("scale", " ")).toEqual([]);
  expect(parseSweep("lam", "0, 4, 12")).toEqual([0, 4, 12]);
  expect(parseSweep("method", "pca, tsne")).toEqual(["pca", "tsne"]);
  expect(sweepText([null, 2])).toBe("auto, 2");
  expect(sweepText(undefined)).toBe("");
});

test("PCA vs t-SNE runs the same chain on both layouts", () => {
  const steps = templateSteps(
    TEMPLATES.find((t) => t.key === "pcaTsne")!,
    "explore"
  );
  expect(steps.find((s) => s.id === "reduce_tsne")).toMatchObject({
    method: "tsne",
    perplexity: 30,
    scope: "person",
  });
  expect(steps.find((s) => s.id === "reduce_pca")).toMatchObject({
    method: "pca",
  });
  expect(steps.map((s) => s.id)).toEqual(
    expect.arrayContaining(["nm_pca", "nm_tsne"])
  );
});

test("a graph step chooses its cover; delta and k sweep, auto is null", () => {
  const steps = [
    newStep([], "encode"),
    newStep([newStep([], "encode")], "reduce"),
  ];
  const graph = newStep(steps, "graph");
  expect(graph).toMatchObject({
    kind: "graph",
    method: "fixed",
    epsilon: null,
    delta: null,
    k: 10,
  });
  expect(parseSweep("delta", "auto, 1.5")).toEqual([null, 1.5]);
  expect(parseSweep("k", "5, 10")).toEqual([5, 10]);
  expect(parseSweep("method", "fixed, cknn")).toEqual(["fixed", "cknn"]);
  const swept = [
    ...steps,
    { ...graph, method: "cknn", sweep: { k: [5, 10], delta: [1, 2] } } as Step,
  ];
  expect(codes(swept, "explore")).toEqual([]);
  const covers = TEMPLATES.find((t) => t.key === "covers")!;
  expect(
    covers.steps.filter((s) => s.kind === "graph").map((s) => s.method)
  ).toEqual(["fixed", "variable", "cknn"]);
});

test("the zoo's models and their random twins can be picked, and are named", () => {
  expect(ENCODE_MODELS).toContain("luna-base");
  expect(ENCODE_MODELS).toContain("luna-base~random");
  expect(ENCODE_MODELS).toContain("mind-base~random");
  expect(zooModel("ubm-base~random")).toEqual({
    name: "Universal Brain base",
    random: true,
  });
  expect(zooModel("petrus")).toBeNull();
});

test("classical markers refuse a zoo encoding: they read band power", () => {
  const steps: Step[] = [
    { id: "luna", kind: "encode", model: "luna-base" },
    { id: "classical", kind: "classical", input: "luna" },
  ];
  expect(codes(steps)).toContain("classicalNeedsBands:classical");
  const bands: Step[] = [
    { id: "bands", kind: "encode", model: "band_power" },
    { id: "classical", kind: "classical", input: "bands" },
  ];
  expect(codes(bands)).not.toContain("classicalNeedsBands:classical");
});
