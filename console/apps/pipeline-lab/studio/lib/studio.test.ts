import { describe, expect, test } from "vitest";
import type { LabRun, LabVariant } from "./types";
import {
  fileSlug,
  graphResultOf,
  groundTruthFacts,
  isStudioTab,
  measureColumns,
  parseTags,
  runIsActive,
  unitLabels,
} from "./studio";

describe("studio helpers", () => {
  test("recognises working-mode tabs (setup is a stage, not a tab)", () => {
    expect(isStudioTab("canvas")).toBe(true);
    expect(isStudioTab("compass")).toBe(false);
    expect(isStudioTab("nope")).toBe(false);
    expect(isStudioTab(null)).toBe(false);
  });

  test("polls only queued or running runs", () => {
    expect(runIsActive({ status: "queued" })).toBe(true);
    expect(runIsActive({ status: "running" })).toBe(true);
    expect(runIsActive({ status: "done" })).toBe(false);
    expect(runIsActive(null)).toBe(false);
  });

  test("reads a graph result only from a finished run", () => {
    const result = {
      variants: [],
      unit: "recording_block",
      summary: {},
      timing: {},
    };
    expect(graphResultOf({ status: "done", result } as unknown as LabRun)).toBe(
      result
    );
    expect(
      graphResultOf({ status: "running", result } as unknown as LabRun)
    ).toBeNull();
    expect(
      graphResultOf({
        status: "done",
        result: { points: [] },
      } as unknown as LabRun)
    ).toBeNull();
    expect(graphResultOf(undefined)).toBeNull();
  });

  test("lists columns and labels of a variant", () => {
    const variant = {
      columns: [{ name: "a" }, { name: "b" }],
      rows: [
        { label: "task" },
        { label: "rest" },
        { label: null },
        { label: "task" },
      ],
    } as unknown as LabVariant;
    expect(measureColumns(variant)).toEqual(["a", "b"]);
    expect(unitLabels(variant)).toEqual(["rest", "task"]);
    expect(measureColumns(null)).toEqual([]);
    expect(unitLabels(undefined)).toEqual([]);
  });

  test("keeps only numeric ground-truth facts", () => {
    expect(
      groundTruthFacts([
        { label: "n", value: 12 },
        { label: "p", value: "0.01" },
        { label: "x", value: NaN },
        null,
        "text",
      ])
    ).toEqual([{ label: "n", value: 12 }]);
  });

  test("slugs and tags", () => {
    expect(fileSlug("Alpha / Theta — Rest!")).toBe("alpha-theta-rest");
    expect(fileSlug("***")).toBe("figure");
    expect(parseTags(" EEG, alpha,eeg ,, ")).toEqual(["eeg", "alpha"]);
  });
});
