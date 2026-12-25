import { expect, test } from "vitest";
import { defaultExperiment } from "./dag";
import {
  EXPERIMENTS_KEY,
  deleteExperiment,
  isDirty,
  listExperiments,
  saveExperiment,
} from "./experiments";

function memory(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

test("saves, lists newest first, updates in place and deletes", () => {
  const s = memory();
  const a = saveExperiment(
    s,
    null,
    { ...defaultExperiment(), title: "A" },
    new Date("2026-12-24T10:00:00Z"),
    () => "a"
  );
  saveExperiment(
    s,
    null,
    { ...defaultExperiment(), title: "B" },
    new Date("2026-12-24T11:00:00Z"),
    () => "b"
  );
  expect(listExperiments(s).map((e) => e.title)).toEqual(["B", "A"]);
  saveExperiment(
    s,
    a.id,
    { ...defaultExperiment(), title: "A2" },
    new Date("2026-12-24T12:00:00Z")
  );
  expect(listExperiments(s).map((e) => e.title)).toEqual(["A2", "B"]);
  deleteExperiment(s, "b");
  expect(listExperiments(s).map((e) => e.id)).toEqual(["a"]);
});

test("ignores a corrupt store and has no storage at all", () => {
  const s = memory();
  s.setItem(EXPERIMENTS_KEY, "{not json");
  expect(listExperiments(s)).toEqual([]);
  expect(listExperiments(null)).toEqual([]);
});

test("a changed experiment is dirty, an equal one is not", () => {
  const e = defaultExperiment();
  expect(isDirty(e, defaultExperiment())).toBe(false);
  expect(isDirty({ ...e, title: "x" }, e)).toBe(true);
  expect(e.title).toBe("");
});
