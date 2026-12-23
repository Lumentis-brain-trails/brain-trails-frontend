import { expect, test } from "vitest";
import {
  type SessionOut,
  exerciseSlug,
  finished,
  playedSlugs,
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

test("the games of a session: each once, in order, malformed rows skipped", () => {
  const block_scores = [
    { exercise: "cucina@1.0.0", measure: { name: "span", value: 3 } },
    { kind: "go_no_go", exercise: null },
    null,
    { exercise: "pranzo@2.0.0" },
    { exercise: "cucina@1.0.0" },
  ] as SessionOut["block_scores"];
  expect(playedSlugs({ block_scores })).toEqual(["cucina", "pranzo"]);
  expect(playedSlugs({ block_scores: null })).toEqual([]);
});

test("history keeps finished sessions only", () => {
  const list = [
    base,
    { ...base, id: "s2", status: "running" },
    { ...base, id: "s3", status: "aborted" },
  ] as SessionOut[];
  expect(finished(list).map((s) => s.id)).toEqual(["s1"]);
});
