import { describe, expect, test } from "vitest";
import {
  CATEGORIES,
  STEP_META,
  ALL_STEP_KINDS,
  canConnectKinds,
  compatibleSources,
  connectStepsInDag,
  countVariants,
  createStep,
  defaultExperiment,
  disconnectStepsInDag,
  inputsOf,
  layoutDag,
  nextStepId,
  parseSweepInput,
  recommendedNextKinds,
  removeStepFromDag,
  sortTopologically,
  splitStepParams,
  duplicateStepInDag,
  addFoundationModelToDag,
  foundationModelAdvisory,
  applyCleaningPreset,
  STARTER_PIPELINES,
  updateStepInDag,
  validateDag,
  type Step,
} from "./dag";

describe("Research DAG engine", () => {
  test("creates every one of the 23 step kinds cleanly and generates collision-free IDs", () => {
    let steps: Step[] = [];
    for (const kind of ALL_STEP_KINDS) {
      const s = createStep(steps, kind);
      steps = [...steps, s];
    }
    expect(steps.length).toBe(23);
    expect(nextStepId(steps, "encode")).toBe("enc2");
    expect(nextStepId(steps, "spectral_neuro")).toBe("spec2");
    expect(nextStepId(steps, "window")).toBe("win2");
    expect(nextStepId(steps, "epoch")).toBe("ep2");
  });

  test("validates defaultExperiment, wires/disconnects edges, renames references, and layouts nodes", () => {
    const exp = defaultExperiment();
    expect(validateDag(exp.steps, "ab")).toEqual([]);
    expect(compatibleSources(exp.steps, "classify").map((s) => s.id)).toEqual([
      "bands",
      "gate",
      "spec",
    ]);
    expect(recommendedNextKinds(exp.steps[0])).toContain("quality_gate");

    // Add a classify node wired to spec, then rename spec -> spectrum
    const clf = createStep(exp.steps, "classify", "spec");
    let steps = [...exp.steps, clf];
    expect(inputsOf(clf)).toEqual(["spec"]);

    steps = updateStepInDag(steps, "spec", { id: "spectrum" });
    const updatedClf = steps.find((s) => s.id === clf.id)!;
    expect(inputsOf(updatedClf)).toEqual(["spectrum"]);
    const updatedStats = steps.find((s) => s.id === "stats")!;
    expect(inputsOf(updatedStats)).toEqual(["spectrum"]);

    // Connect bands into stats (multi-input), then disconnect, then remove
    steps = connectStepsInDag(steps, "bands", "stats");
    expect(inputsOf(steps.find((s) => s.id === "stats")!)).toEqual([
      "spectrum",
      "bands",
    ]);
    // Incompatible port connection (signal -> graph) is ignored safely
    expect(canConnectKinds("preprocess", "graph")).toBe(false);

    steps = disconnectStepsInDag(steps, "bands", "stats");
    expect(inputsOf(steps.find((s) => s.id === "stats")!)).toEqual([
      "spectrum",
    ]);

    const layout = layoutDag(steps);
    expect(layout.nodes.length).toBe(steps.length);
    expect(layout.edges.length).toBeGreaterThanOrEqual(4);
    expect(layout.edges[0].pathD).toMatch(/^M \d+/);

    const trimmed = removeStepFromDag(steps, "spectrum");
    expect(inputsOf(trimmed.find((s) => s.id === "stats")!)).toEqual([]);
  });

  test("computes sweeps, topological order, and catches DAG validation errors", () => {
    expect(parseSweepInput("variance", "0.8, 0.95")).toEqual([0.8, 0.95]);
    expect(parseSweepInput("epsilon", "auto, 1.5")).toEqual([null, 1.5]);
    expect(parseSweepInput("classifier", "logistic, svm_rbf")).toEqual([
      "logistic",
      "svm_rbf",
    ]);

    const outOfOrder: Step[] = [
      { id: "clf", kind: "classify", input: "enc", classifier: "lda" },
      {
        id: "enc",
        kind: "encode",
        model: "petrus",
        sweep: { model: ["petrus", "band_power", "alpha"] },
      },
    ];
    const sorted = sortTopologically(outOfOrder);
    expect(sorted.map((s) => s.id)).toEqual(["enc", "clf"]);
    expect(countVariants(sorted)).toBe(3);

    expect(validateDag([], "ab")[0].code).toBe("empty");
    expect(validateDag(sorted, "explore")[0].code).toBe("classify_needs_ab");
    expect(
      validateDag([{ id: "j", kind: "join", input: ["only_one"] }], "ab")[0]
        .code
    ).toBe("join_needs_two");
  });
});

describe("palette lanes", () => {
  test("puts every step kind in one of the lanes, in reading order", () => {
    expect(CATEGORIES).toEqual([
      "clean",
      "cut",
      "describe",
      "map",
      "dynamics",
      "test",
    ]);
    for (const meta of Object.values(STEP_META)) {
      expect(CATEGORIES).toContain(meta.category);
    }
    expect(STEP_META.preprocess.category).toBe("clean");
    expect(STEP_META.window.category).toBe("cut");
    expect(STEP_META.epoch.category).toBe("cut");
    expect(STEP_META.encode.category).toBe("describe");
    expect(STEP_META.dynamic_states.category).toBe("dynamics");
    expect(STEP_META.stats.category).toBe("test");
  });

  test("supports source-root layout, 3-tier param split, BFM warnings, presets, duplication & starters", () => {
    const exp = defaultExperiment();
    const withSrc = layoutDag(exp.steps, { withSource: true });
    expect(withSrc.sourceNode).toBeDefined();
    expect(withSrc.sourceEdges?.length).toBe(1);
    expect(withSrc.sourceEdges?.[0].toId).toBe("bands");

    const prep = createStep([], "preprocess");
    const split = splitStepParams(
      "preprocess",
      Object.entries(prep).filter(([k]) => k !== "id" && k !== "kind")
    );
    expect(split.essentials.map(([k]) => k)).toContain("low_hz");
    expect(split.advanced.map(([k]) => k)).toContain("asr_cutoff");

    const win = createStep([prep], "window", prep.id);
    const bfm = addFoundationModelToDag([prep, win], "petrus", win.id);
    const adv = foundationModelAdvisory(bfm.steps, bfm.step);
    expect(adv?.model.name).toContain("REVE");
    expect(adv?.live).toBe(true);
    expect(adv?.mismatches.length).toBe(2);

    // Applying REVE published preset clears BOTH bandpass and 10 s window mismatches!
    const matched = applyCleaningPreset(bfm.steps, "reve_published");
    expect(
      foundationModelAdvisory(matched.steps, bfm.step)?.mismatches
    ).toEqual([]);

    const dup = duplicateStepInDag(exp.steps, "spec");
    expect(dup.step?.id).toBe("spec2");
    expect(dup.steps.length).toBe(exp.steps.length + 1);

    for (const starter of STARTER_PIPELINES) {
      const built = starter.build();
      expect(
        validateDag(built.steps, built.question?.kind ?? "explore")
      ).toEqual([]);
    }
  });
});
