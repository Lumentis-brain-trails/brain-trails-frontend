import { describe, expect, test } from "vitest";
import {
  ALL_STEP_KINDS,
  PARAM_SPECS,
  STEP_META,
  addStepToDag,
  createStep,
  dropSource,
  layoutDag,
  nodeAt,
  parseSweepInput,
  stepSummary,
  validateDag,
  withinSpec,
  type Step,
} from "./dag";

/** A chain encode -> reduce -> graph, the start of every map experiment. */
function mapChain(): Step[] {
  let steps: Step[] = [];
  for (const kind of ["encode", "reduce", "graph"] as const) {
    steps = addStepToDag(steps, kind).steps;
  }
  return steps;
}

describe("building a graph by hand", () => {
  test("every kind's new step sits within the backend's limits", () => {
    let steps = mapChain();
    for (const kind of ALL_STEP_KINDS) {
      const step = createStep(steps, kind);
      steps = [...steps, step];
      const record = step as unknown as Record<string, unknown>;
      for (const [param, spec] of Object.entries(PARAM_SPECS[kind] ?? {})) {
        if (param in record)
          expect(withinSpec(spec, record[param]), `${kind}.${param}`).toBe(
            true
          );
      }
      for (const param of STEP_META[kind].sweepable) {
        expect(param in record, `${kind} sweeps ${param}`).toBe(true);
      }
    }
  });

  test("the lab's newer steps read a graph and carry the backend's defaults", () => {
    const steps = mapChain();
    const dyn = createStep(steps, "dynamic_states");
    expect(dyn).toMatchObject({
      input: "map",
      start: "travel",
      lag: 4,
      graph_lag: 1,
      horizon: 8,
      target: "exit",
      merge: true,
      memory: false,
    });
    expect(createStep(steps, "redraw")).toMatchObject({
      delta_rule: "recordings",
      encoding: "refit",
      encoding_drift: 0,
    });
    expect(createStep(steps, "growth")).toMatchObject({
      k_growth: "per_recording",
      reference_s: null,
    });
    expect(createStep(steps, "percolation")).toMatchObject({
      k: null,
      share: 0.95,
    });
    expect(createStep(steps, "reliability")).toMatchObject({
      measures: ["occupancy", "mixing_time"],
    });
    expect(steps[2]).toMatchObject({
      delta_from: "nodes",
      k_scope: "recording",
      k_per_windows: 480,
      density_power: 1,
    });
  });

  test("a step dropped on a node reads from it only when the types fit", () => {
    const steps = mapChain();
    expect(dropSource(steps, "dynamic_states", "map", null)).toBe("map");
    // reduce gives `reduced`, which dynamic_states cannot read: falls to the selection.
    expect(dropSource(steps, "dynamic_states", "red", "map")).toBe("map");
    expect(dropSource(steps, "dynamic_states", "red", "enc")).toBeUndefined();
    const added = addStepToDag(steps, "percolation", "map");
    expect(added.step).toMatchObject({ id: "perc", input: "map" });
    expect(added.steps).toHaveLength(4);
  });

  test("nodeAt finds the card under a point and nothing between cards", () => {
    const layout = layoutDag(mapChain());
    const n = layout.nodes[1];
    expect(nodeAt(layout, n.x + 5, n.y + 5)?.step.id).toBe(n.step.id);
    expect(nodeAt(layout, n.x - 10, n.y + 5)).toBeUndefined();
    expect(layout.edges[0].mx).toBeCloseTo(
      (layout.edges[0].x1 + layout.edges[0].x2) / 2
    );
  });

  test("validation names a setting outside the limits and a cover mismatch", () => {
    const steps = mapChain().map((s) =>
      s.kind === "graph"
        ? ({ ...s, method: "fixed", delta_from: "percolation", k: 99 } as Step)
        : s
    );
    const codes = validateDag(steps, "explore").map((i) => i.code);
    expect(codes).toContain("out_of_range");
    expect(codes).toContain("cover_conflict");
    expect(validateDag(mapChain(), "explore")).toEqual([]);
  });

  test("withinSpec reads nullable, integer, open and list limits", () => {
    expect(
      withinSpec(
        { type: "number", min: 0, max: 30, integer: true, nullable: true },
        null
      )
    ).toBe(true);
    expect(
      withinSpec({ type: "number", min: 0, max: 30, integer: true }, 2.5)
    ).toBe(false);
    expect(
      withinSpec({ type: "number", min: 0, max: 10, exclusiveMin: true }, 0)
    ).toBe(false);
    expect(withinSpec({ type: "multi", options: ["a", "b"] }, ["a", "c"])).toBe(
      false
    );
    expect(withinSpec({ type: "enum", options: ["a"] }, "a")).toBe(true);
    expect(withinSpec(undefined, "anything")).toBe(true);
  });

  test("sweeps parse each parameter as its own type", () => {
    expect(parseSweepInput("memory", "true, no", "dynamic_states")).toEqual([
      true,
      false,
    ]);
    expect(parseSweepInput("density_power", "0, 0.5, 1", "graph")).toEqual([
      0, 0.5, 1,
    ]);
    expect(parseSweepInput("k_exclude_overlap", "auto, 0", "graph")).toEqual([
      null,
      0,
    ]);
    expect(parseSweepInput("start", "travel,kmeans", "dynamic_states")).toEqual(
      ["travel", "kmeans"]
    );
    expect(parseSweepInput("epsilon", "auto, 2")).toEqual([null, 2]);
  });

  test("a card's summary shows the settings that matter", () => {
    const steps = mapChain();
    expect(stepSummary(createStep(steps, "dynamic_states"))).toBe(
      "start travel · lag 4 · target exit"
    );
    expect(
      stepSummary({ ...steps[2], delta_from: "percolation" } as Step)
    ).toContain("percolation");
  });
});
