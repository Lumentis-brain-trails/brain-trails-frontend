import { describe, expect, test } from "vitest";
import type { LabVariant } from "./types";
import {
  boxStats,
  connectivities,
  divergingColor,
  erpWaves,
  extent,
  kernelDensity,
  linearScale,
  linePath,
  measureByLabel,
  niceTicks,
  pairedPersonMeans,
  bowedArrow,
  logScale,
  stateGraphs,
  percolationCurves,
  psdCurves,
  runValue,
  travelCurves,
  ribbonPath,
  rocCurves,
  featureImportances,
  correlationGrid,
  headChordArcs,
  sequentialColor,
  topographies,
} from "./charts";

const variant = {
  name: "Primary",
  overrides: {},
  columns: [
    { name: "spec.alpha", step: "spec", value: "alpha" },
    { name: "spec.theta", step: "spec", value: "theta" },
  ],
  rows: [
    {
      person: "P1",
      session: 1,
      block: 1,
      label: "rest",
      n_windows: 3,
      values: [1, 2],
    },
    {
      person: "P1",
      session: 1,
      block: 2,
      label: "task",
      n_windows: 3,
      values: [3, null],
    },
    {
      person: "P2",
      session: 1,
      block: 1,
      label: "rest",
      n_windows: 3,
      values: [2, 4],
    },
    {
      person: "P2",
      session: 1,
      block: 2,
      label: "task",
      n_windows: 3,
      values: [5, 1],
    },
    {
      person: "P3",
      session: 1,
      block: 1,
      label: "rest",
      n_windows: 3,
      values: [4, 1],
    },
    {
      person: "P1",
      session: 2,
      block: 1,
      label: null,
      n_windows: 3,
      values: [9, 9],
    },
  ],
  scores: [],
  observations: [],
  view: null,
  psds: [
    {
      label: "rest",
      n_windows: 4,
      freqs_hz: [1, 2],
      log_power_mean: [1, 0.5],
      log_power_sem: [0.1, 0.1],
      aperiodic_fit: null,
    },
    { label: "broken" },
  ],
  topographies: [
    { label: "rest", channels: ["TP9"], bands: { alpha: [1] } },
    { label: 3 },
  ],
  connectivities: [
    {
      label: "rest",
      band: "alpha",
      metric: "wpli",
      n_windows: 2,
      channels: ["A", "B"],
      matrix: [
        [1, 0.2],
        [0.2, 1],
      ],
    },
    { label: "bad", channels: ["A", "B"], matrix: [[1]] },
  ],
  erps: [
    {
      label: "go",
      n_epochs: 3,
      times_ms: [0, 4],
      channels: ["AF7"],
      mean_uv: [[1, 2]],
      sem_uv: [[0, 0]],
      window_ms: [0, 4],
    },
    { label: "x", times_ms: "nope" },
  ],
} as unknown as LabVariant;

describe("scales and ticks", () => {
  test("linear scale maps domain to range and centres a flat domain", () => {
    expect(linearScale([0, 10], [0, 100])(5)).toBe(50);
    expect(linearScale([3, 3], [0, 100])(7)).toBe(50);
  });

  test("extent ignores non-finite and defaults to [0,1]", () => {
    expect(extent([3, NaN, -1, Infinity])).toEqual([-1, 3]);
    expect(extent([])).toEqual([0, 1]);
  });

  test("nice ticks use 1-2-5 steps", () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(0.13, 0.91, 4)).toEqual([0.2, 0.4, 0.6, 0.8]);
    expect(niceTicks(2, 2)).toEqual([2]);
    expect(niceTicks(NaN, 1)).toEqual([]);
  });
});

describe("summaries", () => {
  test("box stats give quartiles and mean", () => {
    expect(boxStats([4, 1, 3, 2, NaN])).toEqual({
      n: 4,
      min: 1,
      q1: 1.75,
      median: 2.5,
      q3: 3.25,
      max: 4,
      mean: 2.5,
    });
    expect(boxStats([])).toBeNull();
  });

  test("kernel density peaks at 1 and needs two values", () => {
    const d = kernelDensity([1, 2, 2, 3], 9);
    expect(d).toHaveLength(9);
    expect(Math.max(...d.map((p) => p.density))).toBeCloseTo(1);
    expect(d[0].x).toBe(1);
    expect(kernelDensity([1])).toEqual([]);
    expect(kernelDensity([2, 2], 3).every((p) => p.density === 1)).toBe(true);
  });
});

describe("paths and colours", () => {
  const id = (v: number) => v;
  test("line path breaks at gaps", () => {
    expect(linePath([0, 1, 2, 3], [0, NaN, 2, 3], id, id)).toBe(
      "M0.00,0.00M2.00,2.00L3.00,3.00"
    );
  });

  test("ribbon closes over the band", () => {
    expect(ribbonPath([0, 1], [0, 0], [1, 1], id, id)).toBe(
      "M0.00,1.00L1.00,1.00L1.00,0.00L0.00,0.00Z"
    );
    expect(ribbonPath([], [], [], id, id)).toBe("");
  });

  test("colour ramps clamp", () => {
    expect(divergingColor(0)).toBe("rgb(245,245,245)");
    expect(divergingColor(-5)).toBe("rgb(59,110,220)");
    expect(divergingColor(1)).toBe("rgb(220,70,60)");
    expect(divergingColor(NaN)).toBe("rgb(245,245,245)");
    expect(sequentialColor(0)).toBe("rgb(24,30,64)");
    expect(sequentialColor(1)).toBe("rgb(250,230,90)");
    expect(sequentialColor(NaN)).toBe("rgb(24,30,64)");
  });
});

describe("variant shaping", () => {
  test("groups a measure by label and skips nulls", () => {
    const groups = measureByLabel(variant, "spec.theta");
    expect(groups.map((g) => g.label)).toEqual(["—", "rest", "task"]);
    expect(groups.find((g) => g.label === "task")?.values).toEqual([1]);
    expect(measureByLabel(variant, "missing")).toEqual([]);
  });

  test("pairs people seen in both labels", () => {
    const groups = measureByLabel(variant, "spec.alpha");
    expect(pairedPersonMeans(groups, "rest", "task")).toEqual([
      { person: "P1", a: 1, b: 3 },
      { person: "P2", a: 2, b: 5 },
    ]);
    expect(pairedPersonMeans(groups, "rest", "nope")).toEqual([]);
  });

  test("keeps only well-formed figure payloads", () => {
    expect(psdCurves(variant).map((p) => p.label)).toEqual(["rest"]);
    expect(topographies(variant).map((t) => t.label)).toEqual(["rest"]);
    expect(connectivities(variant).map((c) => c.label)).toEqual(["rest"]);
    expect(erpWaves(variant).map((e) => e.label)).toEqual(["go"]);
    const empty = {
      ...variant,
      psds: undefined,
      topographies: undefined,
      connectivities: undefined,
      erps: undefined,
    } as unknown as LabVariant;
    expect(psdCurves(empty)).toEqual([]);
    expect(topographies(empty)).toEqual([]);
    expect(connectivities(empty)).toEqual([]);
    expect(erpWaves(empty)).toEqual([]);
  });
});

describe("lab dynamics figures", () => {
  const variant = {
    scores: [{ name: "dyn.travel_radius", value: 0.8, detail: {} }],
    observations: [
      { name: "dyn.travel_1s", value: 0.3, status: "info", detail: {} },
      { name: "dyn.travel_16s", value: 1.9, status: "info", detail: {} },
      { name: "dyn.travel_64s", value: null, status: "info", detail: {} },
    ],
    percolations: [
      {
        step: "perc",
        group: "run",
        k: 10,
        curve: [
          [2, 0.9, 0.8],
          [0.5, 0.1, 0.05],
          [1, 0.5, 0.4],
        ],
        balls: [],
        marks: { jump: 1, share: null },
      },
      {
        step: "bad",
        group: "run",
        k: 10,
        curve: [[1, 0.5, 0.4]],
        balls: [],
        marks: {},
      },
    ],
  } as unknown as LabVariant;

  test("the travel curve reads scores and observations, drops empty points", () => {
    const [c] = travelCurves(variant, [
      { id: "dyn", kind: "dynamic_states", lag: 4 },
    ]);
    expect(c.points).toEqual([
      { seconds: 1, distance: 0.3 },
      { seconds: 4, distance: 0.8 },
      { seconds: 16, distance: 1.9 },
    ]);
    expect(travelCurves(variant, [])[0].lag).toBe(4);
    expect(travelCurves({ ...variant, scores: [] } as LabVariant, [])).toEqual(
      []
    );
    expect(runValue(variant, "dyn", "missing")).toBeNull();
  });

  test("percolation curves are sorted by delta and need two rows", () => {
    const curves = percolationCurves(variant);
    expect(curves).toHaveLength(1);
    expect(curves[0].curve.map((r) => r[0])).toEqual([0.5, 1, 2]);
  });

  test("logScale maps decades evenly", () => {
    const s = logScale([1, 100], [0, 200]);
    expect(s(10)).toBeCloseTo(100);
  });
});

describe("state graph", () => {
  test("drops self-loops and edges to states left out", () => {
    const variant = {
      state_graphs: [
        {
          step: "dyn",
          group: "run",
          lag: 1,
          states: [
            {
              id: 0,
              windows: 10,
              share: 0.5,
              xy: [0, 0],
              dwell_s: 3,
              order: 1,
            },
            {
              id: 1,
              windows: 10,
              share: 0.5,
              xy: [1, 1],
              dwell_s: null,
              order: 2,
            },
          ],
          edges: [
            { source: 0, target: 1, n: 4, p: 1 },
            { source: 1, target: 1, n: 1, p: 0.1 },
            { source: 1, target: 9, n: 1, p: 0.1 },
          ],
          states_cut: 3,
          edges_cut: 0,
        },
        {
          step: "dyn",
          group: "p2",
          lag: 1,
          states: [],
          edges: [],
          states_cut: 0,
          edges_cut: 0,
        },
      ],
    } as unknown as LabVariant;
    const graphs = stateGraphs(variant);
    expect(graphs).toHaveLength(1);
    expect(graphs[0].edges).toEqual([{ source: 0, target: 1, n: 4, p: 1 }]);
  });

  test("a bowed arrow stops at both circles and its reverse bows the other way", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const there = bowedArrow(a, b, 10, 10);
    const back = bowedArrow(b, a, 10, 10);
    expect(Math.hypot(there.hx - b.x, there.hy - b.y)).toBeCloseTo(10);
    expect(there.d).not.toEqual(back.d);
    expect(Math.sign(there.d.split(" ")[5] as unknown as number)).not.toBe(
      Math.sign(back.d.split(" ")[5] as unknown as number)
    );
  });

  test("extracts ROC curves, feature importances, correlations, and Muse head chord arcs", () => {
    const rich = {
      scores: [
        {
          name: "clf.auc_new_person",
          value: 0.91,
          detail: {
            classifier: "svm_rbf",
            ci_low: 0.84,
            ci_high: 0.97,
            balanced_accuracy: 0.88,
            f1: 0.87,
            roc: { fpr: [0, 0.2, 1], tpr: [0, 0.85, 1] },
            confusion: { tn: 22, fp: 3, fn: 4, tp: 21 },
            top_features: [
              { feature: "spec.alpha", importance: 0.52 },
              { feature: "spec.aperiodic_exponent", importance: 0.31 },
            ],
          },
        },
        { name: "clf.auc_shuffled_new_person", value: 0.51, detail: {} },
      ],
      mixed_models: {
        correlation_method: "partial",
        correlations: {
          variables: ["spec.alpha", "spec.faa", "sleep"],
          pairs: [
            {
              var_a: "spec.alpha",
              var_b: "spec.faa",
              n: 24,
              r: 0.62,
              p_value: 0.001,
              q_fdr: 0.003,
            },
          ],
        },
      },
    } as unknown as LabVariant;

    const rocs = rocCurves(rich);
    expect(rocs).toHaveLength(1);
    expect(rocs[0].auc).toBe(0.91);
    expect(rocs[0].confusion?.tp).toBe(21);
    expect(rocs[0].shuffledNull).toBe(0.51);

    const imps = featureImportances(rich);
    expect(imps[0].items[0].feature).toBe("spec.alpha");

    const corr = correlationGrid(rich);
    expect(corr?.method).toBe("partial");
    expect(corr?.pairs[0].r).toBe(0.62);

    const chords = headChordArcs(
      ["TP9", "AF7", "AF8", "TP10"],
      [
        [1, 0.4, 0.2, 0.7],
        [0.4, 1, 0.8, 0.3],
        [0.2, 0.8, 1, 0.5],
        [0.7, 0.3, 0.5, 1],
      ],
      120,
      120,
      80
    );
    expect(chords).toHaveLength(6);
    expect(chords.at(-1)?.weight).toBe(0.8);
  });
});
