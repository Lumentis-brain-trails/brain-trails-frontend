import { mulberry32 } from "@/lib/protocol/rng";
import { describe, expect, test } from "vitest";
import {
  DEFAULT_REWARD,
  isSpring,
  neurofeedbackConfigSchema,
} from "@/lib/protocol/blocks";
import { navigationField } from "./navigation";
import type { EegPacket } from "./engine";
import {
  LandscapeEngine,
  type LandscapeOutput,
  type LandscapePoint,
  MIN_THRESHOLD,
  ON_TARGET_SHARE,
  STILL_SHARE,
  DIRECTION_LAG,
  closeness,
  directionCos,
  rewardAt,
} from "./landscape";

const TARGETS = { points: [[0, 0]], radius: 1, epoch: 3, preset: "focus" };

function config(extra: Record<string, unknown> = {}) {
  return neurofeedbackConfigSchema.parse({
    signal: "landscape_region",
    feedback: "plane",
    targets: TARGETS,
    baseline_s: 10,
    duration_s: 30,
    ...extra,
  });
}

function at(i: number, x: number, y = 0, extra: Partial<LandscapePoint> = {}) {
  return {
    i,
    x,
    y,
    hostMs: 1000 * i,
    lagMs: 0,
    ownMap: true,
    epoch: null,
    ...extra,
  };
}

function updates(out: LandscapeOutput[]) {
  return out.flatMap((o) => (o.type === "update" ? [o.update] : []));
}

test("closeness is one on a point, a half at the radius, and the nearest point counts", () => {
  const two = {
    points: [
      [0, 0],
      [10, 0],
    ],
    radius: 2,
  };
  expect(closeness(0, 0, two).closeness).toBe(1);
  expect(closeness(2, 0, two).closeness).toBeCloseTo(0.5);
  expect(closeness(9, 0, two).distance).toBeCloseTo(1);
  expect(closeness(5, 0, two).closeness).toBeLessThan(0.02);
});

test("the schema wants targets for a landscape signal, and no video for an animation", () => {
  expect(config().feedback).toBe("plane");
  expect(() =>
    neurofeedbackConfigSchema.parse({
      signal: "landscape_region",
      feedback: "plane",
    })
  ).toThrow();
  expect(() =>
    neurofeedbackConfigSchema.parse({
      signal: "alpha",
      feedback: "plane",
      targets: TARGETS,
    })
  ).toThrow();
  // the video stays the default, and still needs its media
  expect(() => neurofeedbackConfigSchema.parse({ signal: "alpha" })).toThrow();
  expect(
    neurofeedbackConfigSchema.parse({ signal: "alpha", feedback: "ribbons" })
      .feedback
  ).toBe("ribbons");
});

test("the baseline sets the threshold from the person's own closeness, then the training rewards coming closer", () => {
  const engine = new LandscapeEngine(config());
  const out: LandscapeOutput[] = [];
  // the baseline wanders at distance 1 to 2 from the target
  for (let i = 0; i < 10; i++) out.push(...engine.push(at(i, 1 + (i % 2))));
  const threshold = out.find((o) => o.type === "threshold");
  expect(threshold).toMatchObject({ type: "threshold", cause: "baseline" });
  expect(out.some((o) => o.type === "baseline_end")).toBe(true);
  expect(
    updates(out).every((u) => u.phase === "baseline" && u.inTarget === null)
  ).toBe(true);

  // then the person moves onto the target, and the picture rises
  const training: LandscapeOutput[] = [];
  for (let i = 10; i < 20; i++) training.push(...engine.push(at(i, 0)));
  const ups = updates(training);
  expect(ups.at(-1)!.inTarget).toBe(true);
  expect(ups.at(-1)!.level).toBeGreaterThan(ups[0].level);
  expect(ups.at(-1)!.distance).toBeCloseTo(0);
});

test("carry starts on the run's threshold with no baseline, or runs one without (V4-0013)", () => {
  const c = config({ threshold: { mode: "carry", target_fraction: 0.6 } });
  const carried = new LandscapeEngine(c, 0.55);
  expect(carried.isCarried).toBe(true);
  const first = carried.push(at(0, 0));
  expect(first[0]).toMatchObject({
    type: "threshold",
    cause: "carried",
    threshold: 0.55,
  });
  expect(updates(first)[0].phase).toBe("training");

  const fresh = new LandscapeEngine(c);
  expect(fresh.isCarried).toBe(false);
  const out: LandscapeOutput[] = [];
  for (let i = 0; i < 10; i++) out.push(...fresh.push(at(i, 1 + (i % 2))));
  expect(out.find((o) => o.type === "threshold")).toMatchObject({
    cause: "baseline",
  });
});

test("the position is the mean of the last four windows, as the live dot is", () => {
  const engine = new LandscapeEngine(
    config({ baseline_s: 0, threshold: { mode: "fixed", value: 0.5 } })
  );
  const xs = [4, 0, 0, 0];
  const ups = xs.flatMap((x, i) => updates(engine.push(at(i, x))));
  expect(ups[1].x).toBeCloseTo(2);
  expect(ups[3].x).toBeCloseTo(1);
  // on the radius the closeness is the threshold itself: on the edge, not yet in
  expect(ups[3].smoothed).toBeCloseTo(0.5);
  expect(ups[3].inTarget).toBe(false);
});

test("a fixed threshold is announced first, and the training ends after its duration", () => {
  const engine = new LandscapeEngine(
    config({ baseline_s: 0, threshold: { mode: "fixed", value: 0.5 } })
  );
  const first = engine.push(at(0, 0));
  expect(first[0]).toMatchObject({
    type: "threshold",
    cause: "fixed",
    threshold: 0.5,
  });
  const all = [...first];
  for (let i = 1; i < 40 && !engine.done; i++)
    all.push(...engine.push(at(i, 0)));
  expect(updates(all)).toHaveLength(30);
  expect(all.at(-1)).toEqual({ type: "done", reason: "duration" });
  expect(engine.push(at(99, 0))).toEqual([]);
});

test("a window made of noisy EEG, or one on a map of its own, holds the picture", () => {
  const engine = new LandscapeEngine(
    config({ baseline_s: 0, threshold: { mode: "fixed", value: 0.5 } })
  );
  // a second of huge swings on every electrode, arriving before the window at t = 2 s
  for (let p = 0; p < 22; p++)
    for (const channel of ["TP9", "AF7", "AF8", "TP10"] as const) {
      const packet: EegPacket = {
        channel,
        sampleIndex: p * 12,
        samples: Array.from({ length: 12 }, (_, k) =>
          (p * 12 + k) % 2 ? 400 : -400
        ),
        hostMs: 1000 + p * 47,
      };
      engine.pushEeg(packet);
    }
  const [first] = updates(engine.push(at(1, 3)));
  const [noisy] = updates(engine.push(at(2, 0)));
  expect(noisy.gated).toBe("amplitude");
  expect(noisy.value).toBeNull();
  expect(noisy.level).toBe(first.level);
  const [alone] = updates(
    engine.push(at(3, 0, 0, { hostMs: 9000, ownMap: false }))
  );
  expect(alone.gated).toBe("no_map");
  const [redrawn] = updates(
    engine.push(at(4, 0, 0, { hostMs: 9500, epoch: 4 }))
  );
  expect(redrawn.gated).toBe("no_map");
  const [same] = updates(engine.push(at(5, 0, 0, { hostMs: 9900, epoch: 3 })));
  expect(same.gated).toBeNull();
});

test("a baseline that never saw the person's map fails, once extended", () => {
  const engine = new LandscapeEngine(config({ baseline_s: 10 }));
  const out: LandscapeOutput[] = [];
  for (let i = 0; i < 30 && !engine.done; i++)
    out.push(...engine.push(at(i, 0, 0, { ownMap: false })));
  expect(out.some((o) => o.type === "baseline_extended")).toBe(true);
  expect(out.at(-1)).toEqual({ type: "done", reason: "baseline_failed" });
});

test("a baseline far from every target still leaves a threshold worth reaching", () => {
  const engine = new LandscapeEngine(config());
  const out: LandscapeOutput[] = [];
  for (let i = 0; i < 10; i++) out.push(...engine.push(at(i, 20)));
  const threshold = out.find((o) => o.type === "threshold");
  expect(threshold).toMatchObject({ threshold: MIN_THRESHOLD });
  expect(engine.nudge(2)!.threshold).toBeCloseTo(MIN_THRESHOLD * 1.05 ** 2);
});

test("a tree is known to need the live service when any of its blocks trains on the map", async () => {
  const { hasLandscapeBlock } = await import("./landscape");
  const block = (signal: string) => ({
    type: "block",
    kind: "neurofeedback",
    config: { signal },
  });
  expect(hasLandscapeBlock({ root: { children: [block("alpha")] } })).toBe(
    false
  );
  expect(
    hasLandscapeBlock({
      root: { children: [{ children: [block("landscape_region")] }] },
    })
  ).toBe(true);
  expect(hasLandscapeBlock(null)).toBe(false);
});

test("a burst of windows moves the picture by the clock, not by the windows (H4)", () => {
  const fixed = {
    baseline_s: 0,
    ramp_s: 10,
    threshold: { mode: "fixed", value: 0.5 },
  };
  // one window a second: ten seconds of training on the target
  const spaced = new LandscapeEngine(config(fixed));
  let spacedLevel = 0;
  for (let i = 0; i < 10; i++)
    spacedLevel = updates(spaced.push(at(i, 0))).at(-1)!.level;
  // the same ten windows arriving together after the first (a reconnect's backlog)
  const burst = new LandscapeEngine(config(fixed));
  const first = updates(burst.push(at(0, 0, 0, { arrivalMs: 0 })))[0].level;
  let burstLevel = first;
  for (let i = 1; i < 10; i++)
    burstLevel = updates(
      burst.push(at(i, 0, 0, { hostMs: 1000 * i, arrivalMs: 1000 }))
    ).at(-1)!.level;
  const oneStep = new LandscapeEngine(config(fixed));
  oneStep.push(at(0, 0, 0, { arrivalMs: 0 }));
  const afterOneSecond = updates(
    oneStep.push(at(1, 0, 0, { arrivalMs: 1000 }))
  ).at(-1)!.level;
  expect(burstLevel).toBeCloseTo(afterOneSecond);
  expect(burstLevel).toBeLessThan(spacedLevel);
});

describe("the direction reward", () => {
  const one = { points: [[0, 0]], radius: 1, spring: undefined };
  const p = (x: number, y: number) => ({ x, y });

  test("heading straight for the target is 1, straight away 0, sideways a half", () => {
    const towards = rewardAt("direction", p(4, 0), p(3, 0), one);
    expect(towards.cos).toBeCloseTo(1);
    expect(towards.value).toBeCloseTo(1);
    const away = rewardAt("direction", p(3, 0), p(4, 0), one);
    expect(away.cos).toBeCloseTo(-1);
    expect(away.value).toBeCloseTo(0);
    const sideways = rewardAt("direction", p(3, 0), p(3, 1), one);
    expect(sideways.cos).toBeCloseTo(0);
    expect(sideways.value).toBeCloseTo(0.5);
    // the closeness is recorded alongside, whichever the reward
    expect(towards.closeness).toBeCloseTo(2 ** -9);
    expect(towards.distance).toBeCloseTo(3);
  });

  test("standing still has no direction: the closeness stands in", () => {
    const step = (STILL_SHARE / 2) * one.radius;
    const still = rewardAt("direction", p(1, 0), p(1 + step, 0), one);
    expect(still.cos).toBeNull();
    expect(still.value).toBeCloseTo(closeness(1 + step, 0, one).closeness);
    // nor has the first position, with nothing before it
    const first = rewardAt("direction", null, p(1, 0), one);
    expect(first.cos).toBeNull();
    expect(first.value).toBeCloseTo(0.5);
  });

  test("on the target the direction is 1, whatever the step", () => {
    const on = (ON_TARGET_SHARE / 2) * one.radius;
    const there = rewardAt("direction", p(-1, 0), p(on, 0), one);
    expect(there.value).toBe(1);
    expect(there.cos).toBeNull();
  });

  test("the pull is towards the target nearest to where the step starts", () => {
    const two = {
      points: [
        [0, 0],
        [10, 0],
      ],
      radius: 1,
      spring: undefined,
    };
    // from 8, the nearest is 10: heading to 9 is towards it
    expect(directionCos(p(8, 0), p(9, 0), two)).toBeCloseTo(1);
    expect(directionCos(p(2, 0), p(1, 0), two)).toBeCloseTo(1);
    // no step, or a start on the target itself: no cosine
    expect(directionCos(p(2, 0), p(2, 0), two)).toBeNull();
    expect(directionCos(p(0, 0), p(1, 0), two)).toBeNull();
  });

  test("a spring pulls harder along its stiff axis", () => {
    const loose = { points: [[0, 0]], radius: 1, spring: undefined };
    const stiffY = {
      points: [[0, 0]],
      radius: 1,
      spring: [
        [1, 0],
        [0, 4],
      ] as [[number, number], [number, number]],
    };
    // from (3, 3), moving straight down in y
    const down = [p(3, 3), p(3, 2)] as const;
    const isotropic = directionCos(...down, loose)!;
    const anisotropic = directionCos(...down, stiffY)!;
    expect(isotropic).toBeCloseTo(Math.SQRT1_2);
    expect(anisotropic).toBeCloseTo(12 / Math.hypot(3, 12));
    expect(anisotropic).toBeGreaterThan(isotropic);
    // and the diagonal, best with no spring, is no longer the best
    expect(directionCos(p(3, 3), p(2, 2), loose)).toBeCloseTo(1);
    const diagonal = directionCos(p(3, 3), p(2, 2), stiffY)!;
    expect(diagonal).toBeCloseTo(15 / (Math.hypot(3, 12) * Math.SQRT2));
    expect(diagonal).toBeLessThan(anisotropic);
  });

  test("the blend follows the direction far away and the closeness near", () => {
    // far: the closeness is ~0, so the blend is the direction
    const far = rewardAt("blend", p(6, 0), p(5, 0), one);
    expect(far.value).toBeCloseTo(1, 4);
    // at the radius, heading straight in: half the direction, half the closeness
    const edge = rewardAt("blend", p(2, 0), p(1, 0), one);
    expect(edge.closeness).toBeCloseTo(0.5);
    expect(edge.value).toBeCloseTo(0.5 * 1 + 0.5 * 0.5);
    // the closeness reward ignores the step
    expect(rewardAt("closeness", p(0, 5), p(1, 0), one)).toEqual({
      value: 0.5,
      closeness: 0.5,
      distance: 1,
      cos: null,
      read: false,
    });
  });
});

describe("the reward's settings", () => {
  test("a protocol without them keeps the closeness, and no spring", () => {
    const parsed = config();
    expect(parsed.targets?.reward).toBe("closeness");
    expect(parsed.targets?.spring).toBeUndefined();
    expect(
      config({ targets: { ...TARGETS, reward: "direction" } }).targets?.reward
    ).toBe("direction");
    expect(() =>
      config({ targets: { ...TARGETS, reward: "nearness" } })
    ).toThrow();
  });

  test("a spring must be symmetric positive definite", () => {
    const spring = (k: number[][]) =>
      config({ targets: { ...TARGETS, reward: "direction", spring: k } });
    expect(
      spring([
        [2, 0.5],
        [0.5, 1],
      ]).targets?.spring
    ).toEqual([
      [2, 0.5],
      [0.5, 1],
    ]);
    for (const bad of [
      [
        [1, 2],
        [2, 1],
      ], // indefinite: ac - b² < 0
      [
        [1, 0.5],
        [0.4, 1],
      ], // not symmetric
      [
        [-1, 0],
        [0, 1],
      ], // a <= 0
      [
        [0, 0],
        [0, 1],
      ], // only semi-definite
      [[1, 0]], // not 2 x 2
    ])
      expect(() => spring(bad), JSON.stringify(bad)).toThrow();
    expect(
      isSpring([
        [1, 0],
        [0, 1],
      ])
    ).toBe(true);
    expect(
      isSpring([
        [1, Number.NaN],
        [Number.NaN, 1],
      ])
    ).toBe(false);
  });
});

test("closeness updates are as before, and say so", () => {
  const engine = new LandscapeEngine(
    config({ baseline_s: 0, threshold: { mode: "fixed", value: 0.5 } })
  );
  const [first, second] = [at(0, 2), at(1, 1)].flatMap((w) =>
    updates(engine.push(w))
  );
  expect(first.reward).toBe("closeness");
  expect(first.smoothed).toBe(first.closeness);
  expect(second.smoothed).toBeCloseTo(closeness(1.5, 0, TARGETS).closeness);
  expect(second.cos).toBeNull();
});

test("the direction rewards approaching from far away, where the closeness gives nothing", () => {
  const train = (reward: string) => {
    const engine = new LandscapeEngine(
      config({
        targets: { ...TARGETS, reward },
        baseline_s: 0,
        threshold: { mode: "fixed", value: 0.6 },
      })
    );
    // from 20 radii away, one radius closer a second
    return Array.from({ length: 14 }, (_, i) => at(i, 20 - i)).flatMap((w) =>
      updates(engine.push(w))
    );
  };
  const near = train("closeness");
  expect(near.every((u) => u.inTarget === false)).toBe(true);
  const heading = train("direction");
  // the first DIRECTION_LAG positions have no step before them: the closeness, ~0
  for (const u of heading.slice(0, DIRECTION_LAG)) {
    expect(u.inTarget).not.toBe(true);
    expect(u.cos).toBeNull();
  }
  expect(heading.slice(DIRECTION_LAG).every((u) => u.inTarget === true)).toBe(
    true
  );
  expect(heading.at(-1)).toMatchObject({ reward: "direction" });
  expect(heading.at(-1)!.cos).toBeCloseTo(1);
  expect(heading.at(-1)!.closeness).toBeLessThan(0.01);
  // turning back is no longer rewarded
  const blended = train("blend");
  expect(blended.at(-1)!.smoothed).toBeGreaterThan(0.99);
});

/** Around a circle of three radii, ten radii from the target: steps every way. */
function circling(i: number, from = 0) {
  return at(from + i, 10 + 3 * Math.cos(i), 3 * Math.sin(i));
}

test("the direction's baseline sets its threshold from the direction values", () => {
  const engine = new LandscapeEngine(
    config({ targets: { ...TARGETS, reward: "direction" }, baseline_s: 20 })
  );
  const out: LandscapeOutput[] = [];
  for (let i = 0; i < 20; i++) out.push(...engine.push(circling(i)));
  const threshold = out.find((o) => o.type === "threshold");
  expect(threshold).toMatchObject({ cause: "baseline" });
  const read = updates(out).filter((u) => u.cos !== null);
  const values = read.map((u) => u.smoothed!);
  expect(Math.max(...values)).toBeGreaterThan(0.5);
  expect(Math.min(...values)).toBeLessThan(0.5);
});

test("still steps far away do not feed the direction's baseline, nor lower it below sideways", () => {
  const engine = new LandscapeEngine(
    config({ targets: { ...TARGETS, reward: "direction" }, baseline_s: 30 })
  );
  const out: LandscapeOutput[] = [];
  // ten seconds standing still far away (closeness ~0), then moving every way
  for (let i = 0; i < 10; i++) out.push(...engine.push(at(i, 20)));
  for (let i = 0; i < 20; i++) out.push(...engine.push(circling(i, 10)));
  const baseline = updates(out);
  const read = baseline.filter((u) => u.cos !== null).length;
  expect(read).toBeGreaterThanOrEqual(10);
  expect(read).toBeLessThan(baseline.length);
  expect(out.find((o) => o.type === "baseline_end")).toMatchObject({
    updates: 30,
    clean: read,
    extended: false,
  });
  const threshold = out.find((o) => o.type === "threshold");
  expect(threshold).toMatchObject({ cause: "baseline" });
  // walking away, or standing still far away, is never rewarded
  const away = Array.from({ length: 6 }, (_, k) => at(30 + k, 20 + k)).flatMap(
    (w) => updates(engine.push(w))
  );
  const still = Array.from({ length: 6 }, (_, k) => at(36 + k, 25)).flatMap(
    (w) => updates(engine.push(w))
  );
  expect([...away, ...still].every((u) => u.inTarget !== true)).toBe(true);
});

test("a direction's threshold is its baseline mean; noise alone leaves the picture in the middle, heading there lifts it", () => {
  const run = (drift: number) => {
    const engine = new LandscapeEngine(
      config({
        targets: { ...TARGETS, reward: "direction" },
        baseline_s: 60,
        duration_s: 300,
      })
    );
    const rng = mulberry32(5);
    const noise = () => (rng() - 0.5) * 6;
    const out: LandscapeOutput[] = [];
    let x = 30;
    for (let i = 0; i < 360; i++) {
      if (i >= 60) x -= drift;
      out.push(...engine.push(at(i, x + noise(), noise())));
    }
    const baseline = updates(out).filter((u) => u.phase === "baseline");
    const read = baseline.filter((u) => u.cos !== null).map((u) => u.smoothed!);
    const mean = read.reduce((a, v) => a + v, 0) / read.length;
    expect(engine.currentThreshold).toBeCloseTo(mean, 10);
    const levels = updates(out)
      .filter((u) => u.phase === "training")
      .map((u) => u.level);
    return levels.slice(60).reduce((a, v) => a + v, 0) / (levels.length - 60);
  };
  const still = run(0);
  expect(Math.abs(still - 0.5)).toBeLessThan(0.15);
  expect(run(0.08)).toBeGreaterThan(still + 0.1);
});
test("a step spans DIRECTION_LAG windows, and a gated or missing one in between does not reset it", () => {
  const engine = new LandscapeEngine(
    config({
      targets: { ...TARGETS, reward: "direction" },
      baseline_s: 0,
      threshold: { mode: "fixed", value: 0.6 },
    })
  );
  const cos = (w: LandscapePoint) => updates(engine.push(w))[0].cos;
  // nothing DIRECTION_LAG windows before them
  for (let i = 0; i < DIRECTION_LAG; i++) expect(cos(at(i, 20 - i))).toBeNull();
  expect(cos(at(DIRECTION_LAG, 20 - DIRECTION_LAG))).toBeCloseTo(1);
  const g = DIRECTION_LAG + 1;
  expect(cos(at(g, 20 - g, 0, { ownMap: false }))).toBeNull(); // gated
  // the step from window 2 still reaches over the gated second
  expect(cos(at(g + 1, 20 - g - 1))).toBeCloseTo(1);
  // a long gap: nothing clean between DIRECTION_LAG and DIRECTION_LAG + 2 back
  const far = g + 1 + DIRECTION_LAG + 4;
  expect(cos(at(far, 5))).toBeNull();
});

/** Two averaged positions a window apart share three windows: one noisy window moved them. */
test("no targets give no direction, and do not throw", () => {
  const none = { points: [] as number[][], radius: 1, spring: undefined };
  expect(directionCos({ x: 1, y: 0 }, { x: 0, y: 0 }, none)).toBeNull();
  const r = rewardAt("direction", { x: 2, y: 0 }, { x: 1, y: 0 }, none);
  expect(r).toMatchObject({ cos: null, read: false, closeness: 0 });
  expect(r.value).toBe(0);
});

describe("the navigation reward", () => {
  // a hollow that is not the target's, between the person and the target at (0, 0)
  const map = (() => {
    const n = 41;
    const z: number[][] = [];
    for (let j = 0; j < n; j += 1) {
      const y = -4 + (8 * j) / (n - 1);
      const row: number[] = [];
      for (let i = 0; i < n; i += 1) {
        const x = -4 + (8 * i) / (n - 1);
        row.push(
          0.6 * Math.exp(-(x ** 2 + y ** 2) / 0.5) +
            Math.exp(-((x + 2) ** 2 + (y - 0.3) ** 2) / 0.6)
        );
      }
      z.push(row);
    }
    return { bounds: [-4, 4, -4, 4], grid: { nx: n, ny: n, z } };
  })();

  test("is what new targets get; a stored block without a reward keeps closeness", () => {
    expect(DEFAULT_REWARD).toBe("navigation");
    expect(config().targets!.reward).toBe("closeness");
    expect(
      config({ targets: { ...TARGETS, reward: "navigation", lambda: 2 } })
        .targets!.lambda
    ).toBe(2);
    expect(() =>
      config({ targets: { ...TARGETS, reward: "navigation", lambda: -1 } })
    ).toThrow();
  });

  test("without a map it is the straight direction: Phi at lambda 0", () => {
    const targets = { points: [[0, 0]], radius: 1 };
    const from = { x: -3, y: 0 };
    const to = { x: -2.5, y: 0.5 };
    expect(rewardAt("navigation", from, to, targets).cos).toBeCloseTo(
      rewardAt("direction", from, to, targets).cos!,
      12
    );
    const nav = navigationField(map, targets.points, 0)!;
    expect(rewardAt("navigation", from, to, targets, nav).cos!).toBeCloseTo(
      rewardAt("direction", from, to, targets).cos!,
      1
    );
  });

  test("heading there, then being there: closeness takes over near the target", () => {
    const targets = { points: [[0, 0]], radius: 1 };
    // far away the direction is all of it
    const far = rewardAt(
      "navigation",
      { x: -9, y: 0 },
      { x: -8.5, y: 0 },
      targets
    );
    expect(far.value).toBeCloseTo(
      rewardAt("direction", { x: -9, y: 0 }, { x: -8.5, y: 0 }, targets).value,
      6
    );
    // standing still inside the radius is read, and pays its closeness
    const still = rewardAt(
      "navigation",
      { x: 0.2, y: 0 },
      { x: 0.2, y: 0 },
      targets
    );
    expect(still.read).toBe(true);
    expect(still.value).toBeGreaterThan(0.9);
    // standing still far away is not read
    expect(
      rewardAt("navigation", { x: -5, y: 0 }, { x: -5, y: 0 }, targets).read
    ).toBe(false);
  });

  test("on the map it rewards the way around a hollow in the way", () => {
    const targets = { points: [[0, 0]], radius: 0.5 };
    const nav = navigationField(map, targets.points, 10)!;
    const from = { x: -3.2, y: 0.3 };
    const straight = rewardAt(
      "navigation",
      from,
      { x: -2.9, y: 0.3 },
      targets,
      nav
    );
    const around = rewardAt(
      "navigation",
      from,
      { x: -3.1, y: -0.2 },
      targets,
      nav
    );
    expect(around.value).toBeGreaterThan(straight.value);
  });

  test("the engine says whether a step was read on the potential", () => {
    const engine = new LandscapeEngine(
      config({
        baseline_s: 0,
        threshold: { mode: "fixed", value: 0.5 },
        targets: {
          ...TARGETS,
          radius: 0.5,
          epoch: 3,
          reward: "navigation",
          lambda: 4,
        },
      })
    );
    expect(engine.lambda).toBe(4);
    const before = updates(
      Array.from({ length: DIRECTION_LAG + 1 }, (_, i) =>
        engine.push(at(i, -3 + 0.1 * i, 0))
      ).flat()
    );
    expect(before.at(-1)!.onPotential).toBe(false);
    engine.setNavigation(navigationField(map, [[0, 0]], 4));
    const after = updates(
      engine.push(at(DIRECTION_LAG + 1, -3 + 0.1 * (DIRECTION_LAG + 1), 0))
    );
    expect(after[0].reward).toBe("navigation");
    expect(after[0].onPotential).toBe(true);
    expect(after[0].cos).not.toBeNull();
  });

  test("sitting calmly in one resting basin during baseline succeeds with neutral c0, and holding inside the target well climbs to full altitude", () => {
    const engine = new LandscapeEngine(
      config({
        baseline_s: 15,
        duration_s: 30,
        targets: {
          ...TARGETS,
          radius: 1,
          epoch: 3,
          reward: "navigation",
          gain: 0.2,
        },
      })
    );
    const baseOut: LandscapeOutput[] = [];
    // Calm stationary baseline far away at x = 5: steps < STILL_SHARE, yet clean EEG on map
    for (let i = 0; i < 15; i += 1)
      baseOut.push(...engine.push(at(i, 5 + (i % 2) * 0.005, 0)));
    expect(baseOut.some((o) => o.type === "baseline_end")).toBe(true);
    expect(engine.currentThreshold).toBeCloseTo(0.5, 4);

    // Approach and hold steady inside the target circle (x = 0.2 < radius = 1)
    let lastLevel = 0.5;
    for (let i = 15; i < 38; i += 1) {
      const ups = updates(engine.push(at(i, 0.2 + (i % 2) * 0.01, 0)));
      lastLevel = ups.at(-1)!.level;
    }
    expect(lastLevel).toBeGreaterThan(0.8);
  });

  test("a single slightly noisy ear electrode does not hold a landscape window when the other three are clean", () => {
    const engine = new LandscapeEngine(
      config({ baseline_s: 0, threshold: { mode: "fixed", value: 0.5 } })
    );
    for (let p = 0; p < 24; p += 1) {
      for (const channel of ["TP9", "AF7", "AF8", "TP10"] as const) {
        const amp = channel === "TP9" ? 65 : 12; // TP9 ptp ~130 uV (>100, <180 severe); others 24 uV clean
        engine.pushEeg({
          channel,
          sampleIndex: p * 12,
          samples: Array.from(
            { length: 12 },
            (_, k) => amp * Math.sin((2 * Math.PI * 10 * (p * 12 + k)) / 256)
          ),
          hostMs: 1000 + p * 47,
        });
      }
    }
    const [u] = updates(engine.push(at(2, 0)));
    expect(u.gated).toBeNull();
  });

  test("setMapEpoch detects a redrawn map on the very first window", () => {
    const engine = new LandscapeEngine(
      config({ baseline_s: 0, threshold: { mode: "fixed", value: 0.5 } })
    );
    engine.setMapEpoch(4); // target was chosen on epoch 3
    const [u] = updates(engine.push(at(0, 0)));
    expect(u.gated).toBe("no_map");
  });
});

test("neural hike progress: the baseline's mean is the start, read from training on", () => {
  const n = 41;
  const z: number[][] = [];
  for (let j = 0; j < n; j += 1) {
    const y = -4 + (8 * j) / (n - 1);
    const row: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const x = -4 + (8 * i) / (n - 1);
      row.push(0.6 * Math.exp(-(x ** 2 + y ** 2) / 0.5));
    }
    z.push(row);
  }
  const engine = new LandscapeEngine(
    config({
      baseline_s: 10,
      // a fixed threshold: the baseline only fixes where the run starts
      threshold: { mode: "fixed", value: 0.5 },
      targets: { ...TARGETS, radius: 0.5, reward: "navigation", lambda: 4 },
    })
  );
  engine.setNavigation(
    navigationField(
      { bounds: [-4, 4, -4, 4], grid: { nx: n, ny: n, z } },
      [[0, 0]],
      4
    )
  );
  const out: LandscapeOutput[] = [];
  // a baseline round (-3, 1): its mean is the start
  for (let i = 0; i < 10; i += 1)
    out.push(
      ...engine.push(at(i, -3 + 0.1 * Math.cos(i), 1 + 0.1 * Math.sin(i)))
    );
  const baseline = updates(out);
  expect(baseline.every((u) => u.neuralHikeProgress === null)).toBe(true);
  const start = out.find((o) => o.type === "neural_hike_start");
  expect(start).toMatchObject({ type: "neural_hike_start", missing: null });
  // walking to the target: progress rises past a half
  const walk: LandscapeOutput[] = [];
  for (let i = 10; i < 25; i += 1)
    walk.push(...engine.push(at(i, -3 + 0.2 * (i - 9), 0)));
  const p = updates(walk).map((u) => u.neuralHikeProgress!);
  expect(p.every((v) => v !== null)).toBe(true);
  expect(p.at(-1)!).toBeGreaterThan(0.5);
  expect(p.at(-1)!).toBeGreaterThan(p[0]);
});
