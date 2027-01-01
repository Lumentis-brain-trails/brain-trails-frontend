import { expect, test } from "vitest";
import { toWireEvent } from "./marker";
import { createRunLog } from "./runLog";
import { createMemorySink } from "./sink";
import type { ProtocolDefinition } from "./types";

const PLAN: ProtocolDefinition = {
  id: "p1",
  version: 3,
  title: "Program session",
  startMarker: "session_start",
  endMarker: "session_end",
  steps: [
    {
      id: "1-garden-gate",
      kind: "exercise",
      label: "The garden gate",
      phase: "1-garden-gate",
      config: { exercise: "garden-gate@0.2.0", round_s: 120, level: 2 },
      block: {
        block_id: "1-garden-gate",
        node_path: "root/1-garden-gate",
        iteration: null,
        condition: "warm_up",
      },
    },
    {
      id: "2-post-office",
      kind: "exercise",
      label: "The post office",
      startMarker: "post_start",
      endMarker: "post_end",
      config: { exercise: "post-office@0.2.0", round_s: 420, level: 4 },
      block: {
        block_id: "2-post-office",
        node_path: "root/2-post-office",
        iteration: null,
        condition: "core",
      },
    },
  ],
};

function setup(reducedMotion = false) {
  const sink = createMemorySink();
  let t = 1000;
  const clock = { at: (ms: number) => (t = ms) };
  const log = createRunLog(PLAN, sink, { reducedMotion, now: () => t });
  const labels = () => sink.all().map((m) => m.label);
  return { sink, log, clock, labels };
}

test("a run from start to end: the runner's markers, on the run clock", () => {
  const { sink, log, clock, labels } = setup();
  log.begin();
  log.startStep(0);
  clock.at(1500);
  log.emit(0, {
    label: "stimulus_on",
    kind: "stimulus",
    meta: { trial_id: 1 },
  });
  log.emit(
    0,
    { label: "response", kind: "response", meta: { trial_id: 1 } },
    1620
  );
  clock.at(4000);
  log.endStep(0);
  clock.at(9000);
  log.startStep(1);
  clock.at(12_500);
  log.endStep(1);
  log.end();

  expect(labels()).toEqual([
    "session_start",
    "block_start",
    "stimulus_on",
    "response",
    "block_end",
    "block_start",
    "post_start",
    "post_end",
    "block_end",
    "session_end",
  ]);
  const [start, block, stimulus, response, end] = sink.all();
  expect(start).toMatchObject({
    kind: "system",
    tRunMs: 0,
    tSessionS: null,
    seq: 0,
    meta: {
      protocol_id: "p1",
      protocol_version: 3,
      motion_profile: "full",
      anchor_kind: "run",
      host_ms: 1000,
    },
  });
  // every marker of a step carries where it came from in the plan
  expect(block.meta).toMatchObject({
    step_id: "1-garden-gate",
    task_kind: "exercise",
    phase: "1-garden-gate",
    block_id: "1-garden-gate",
    node_path: "root/1-garden-gate",
    iteration: null,
    condition: "warm_up",
  });
  // an onset nobody observed on a frame says so; an offered host time is kept
  expect(stimulus.meta).toMatchObject({
    timing_source: "ui",
    block_id: "1-garden-gate",
    trial_id: 1,
  });
  expect(stimulus.tRunMs).toBe(500);
  expect(response).toMatchObject({ tMonotonicMs: 1620, tRunMs: 620 });
  expect(response.meta.timing_source).toBeUndefined();
  expect(end.meta).toMatchObject({ duration: 3, block_id: "1-garden-gate" });
  // a step without a phase of its own is its id
  expect(sink.all()[5].meta.phase).toBe("2-post-office");
  expect(sink.all().map((m) => m.seq)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  // no headband: the wire says the session clock is the run's
  expect(toWireEvent(end)).toMatchObject({
    t: 3,
    type: "block_end",
    payload: { t_session_estimated: true },
  });
  expect(log.closed).toBe(true);
});

test("only the step on screen writes; nothing is stamped before the start or after the end", () => {
  const { log, labels } = setup();
  log.startStep(0);
  log.emit(0, { label: "early", kind: "stimulus" });
  log.visibility(true);
  expect(labels()).toEqual([]);

  log.begin();
  log.begin();
  log.startStep(0);
  log.startStep(1); // a step is still open
  log.emit(1, { label: "other step", kind: "stimulus" });
  log.endStep(1);
  log.endStep(0);
  log.emit(0, { label: "late", kind: "outcome" });
  log.endStep(0);
  log.end();
  log.startStep(1);
  log.visibility(true);
  log.abort({ stepIndex: 1 });
  log.end();
  expect(labels()).toEqual([
    "session_start",
    "block_start",
    "block_end",
    "session_end",
  ]);
});

test("a hidden page and its return are on the timeline, with how long it lasted", () => {
  const { sink, log, clock } = setup(true);
  log.begin();
  log.visibility(false); // shown again without having been hidden
  clock.at(2000);
  log.visibility(true);
  clock.at(5500);
  log.visibility(false);
  const [, first, hidden, visible] = sink.all();
  expect(first.meta.hidden_ms).toBeNull();
  expect(hidden).toMatchObject({ label: "visibility_hidden", tRunMs: 1000 });
  expect(visible).toMatchObject({
    label: "visibility_visible",
    meta: { hidden_ms: 3500, motion_profile: "reduced" },
  });
});

test("leaving a step closes its block as the person's choice, then the run", () => {
  const { sink, log, clock, labels } = setup();
  log.begin();
  log.startStep(0);
  clock.at(2500);
  log.endStep(0, { ended_by: "user" });
  log.abort({ stepIndex: 0 });
  expect(labels()).toEqual([
    "session_start",
    "block_start",
    "block_end",
    "run_aborted",
  ]);
  expect(sink.all()[2].meta).toMatchObject({
    duration: 1.5,
    ended_by: "user",
  });
  expect(sink.all()[3].meta).toMatchObject({
    step_id: "1-garden-gate",
    step_index: 0,
    reason: "user",
  });
  expect(log.closed).toBe(true);
});

test("stopping between two steps names the one that would have come", () => {
  const { sink, log } = setup();
  log.begin();
  log.startStep(0);
  log.endStep(0);
  log.abort({ stepIndex: 1, between: true });
  const aborted = sink.all().at(-1)!;
  expect(aborted.label).toBe("run_aborted");
  expect(aborted.meta).toMatchObject({
    next_step_id: "2-post-office",
    step_index: 1,
    reason: "user",
  });
  expect(aborted.meta.step_id).toBeUndefined();
});

test("what happens between two steps is on the timeline as itself, never inside a step", () => {
  const { sink, log, clock, labels } = setup();
  log.between({ label: "too_soon", kind: "stage" });
  log.begin();
  log.startStep(0);
  log.between({ label: "during_a_game", kind: "stage" });
  log.endStep(0);
  clock.at(2500);
  log.between({
    label: "moment_offered",
    kind: "stage",
    meta: { number: 1 },
  });
  log.startStep(1);
  expect(labels()).not.toContain("too_soon");
  expect(labels()).not.toContain("during_a_game");
  const offered = sink.all().find((m) => m.label === "moment_offered")!;
  expect(offered).toMatchObject({ tRunMs: 1500, meta: { number: 1 } });
  // no step of the plan is named on it
  expect(offered.meta.step_id).toBeUndefined();
  expect(offered.meta.block_id).toBeUndefined();
  expect(sink.all().map((m) => m.seq)).toEqual(sink.all().map((_, i) => i));
});

test("a plan without markers or blocks of its own stamps only what its steps say", () => {
  const sink = createMemorySink();
  const log = createRunLog(
    {
      id: "p2",
      version: 1,
      title: "Bare",
      steps: [{ id: "a", kind: "exercise", label: "A", config: {} }],
    },
    sink
  );
  log.begin();
  log.startStep(0);
  log.emit(0, { label: "tick", kind: "response" });
  log.endStep(0);
  log.end();
  expect(sink.all().map((m) => m.label)).toEqual(["tick"]);
  expect(sink.all()[0].tRunMs).toBeGreaterThanOrEqual(0);
});
