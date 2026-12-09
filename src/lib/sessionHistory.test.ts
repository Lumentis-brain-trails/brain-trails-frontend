import { expect, test } from "vitest";
import {
  type SessionOut,
  exerciseScores,
  exerciseSlug,
  finished,
  levelMove,
  programPlace,
} from "./sessionHistory";

const base = {
  id: "s1",
  status: "done",
  capture: "none",
  title: "Today's session",
  recording_id: "",
  subject_id: "u1",
  protocol_id: null,
  protocol_version: null,
  seed: 1,
  n_events: 0,
  summary: {},
  started_at: "2026-12-08T10:00:00Z",
  ended_at: null,
  params: {},
} as SessionOut;

test("an exercise reference loses its version", () => {
  expect(exerciseSlug("garden-gate@1.0.0")).toBe("garden-gate");
  expect(exerciseSlug("garden-gate")).toBe("garden-gate");
});

test("only exercise blocks are scored, malformed rows skipped", () => {
  const scores = exerciseScores({
    ...base,
    block_scores: [
      {
        exercise: "garden-gate@1.0.0",
        domains: ["inhibition", 3],
        measure: { name: "d_prime", higher_is_better: false, value: 1.5 },
        level_start: 3,
        level_end: 2,
      },
      // a task block of a headband protocol: no exercise
      { kind: "go_no_go", exercise: null },
      // a row with no measure and no levels
      { exercise: "recipe@2.0.0", measure: "nope", level_start: "x" },
    ],
  });
  expect(scores).toEqual([
    {
      slug: "garden-gate",
      domains: ["inhibition"],
      measure: { name: "d_prime", higherIsBetter: false, value: 1.5 },
      levelStart: 3,
      levelEnd: 2,
    },
    {
      slug: "recipe",
      domains: [],
      measure: null,
      levelStart: null,
      levelEnd: null,
    },
  ]);
  expect(exerciseScores({ ...base, block_scores: null })).toEqual([]);
  expect(exerciseScores(base)).toEqual([]);
});

test("a session's place in its program, or null outside one", () => {
  expect(
    programPlace({
      ...base,
      params: { program: { program: "calm", week: 3, index: 2, extra: true } },
    })
  ).toEqual({ program: "calm", week: 3, index: 2, extra: true });
  expect(programPlace(base)).toBeNull();
  expect(
    programPlace({ ...base, params: { program: { program: "calm" } } })
  ).toBeNull();
});

test("where the level went", () => {
  expect(levelMove({ levelStart: 2, levelEnd: 3 })).toBe("up");
  expect(levelMove({ levelStart: 3, levelEnd: 2 })).toBe("down");
  expect(levelMove({ levelStart: 2, levelEnd: 2 })).toBe("same");
  expect(levelMove({ levelStart: null, levelEnd: 2 })).toBeNull();
});

test("history keeps finished sessions only", () => {
  const list = [
    base,
    { ...base, id: "s2", status: "running" },
    { ...base, id: "s3", status: "aborted" },
  ] as SessionOut[];
  expect(finished(list).map((s) => s.id)).toEqual(["s1"]);
});
