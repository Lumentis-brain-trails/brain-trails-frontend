import { expect, test, vi } from "vitest";
import { defaultExperiment } from "./dag";
import {
  deleteExperiment,
  isDirty,
  listExperiments,
  saveExperiment,
} from "./experiments";
import type { OpsClient } from "./types";

function client(): OpsClient & Record<string, ReturnType<typeof vi.fn>> {
  const out = (id: string, title: string) => ({
    id,
    title,
    config: { ...defaultExperiment(), title },
    created_at: "2026-12-24T10:00:00Z",
    updated_at: "2026-12-24T11:00:00Z",
  });
  return {
    get: vi.fn(async () => [out("b", "B"), out("a", "A")]),
    post: vi.fn(async (_p: string, body: { title: string }) =>
      out("new", body.title)
    ),
    put: vi.fn(async (p: string, body: { title: string }) =>
      out(p.split("/").pop()!, body.title)
    ),
    delete: vi.fn(async () => undefined),
    page: vi.fn(),
  } as never;
}

test("lists the account's experiments in the server's order", async () => {
  const c = client();
  const list = await listExperiments(c);
  expect(c.get).toHaveBeenCalledWith("lab/experiments");
  expect(list.map((e) => e.id)).toEqual(["b", "a"]);
  expect(list[0].experiment.title).toBe("B");
  expect(list[0].updatedAt).toBe("2026-12-24T11:00:00Z");
});

test("a first save creates, a later one replaces, delete removes", async () => {
  const c = client();
  const exp = { ...defaultExperiment(), title: "Alpha" };
  expect((await saveExperiment(c, null, exp)).id).toBe("new");
  expect(c.post).toHaveBeenCalledWith("lab/experiments", {
    title: "Alpha",
    config: exp,
  });
  expect((await saveExperiment(c, "x1", exp)).id).toBe("x1");
  expect(c.put).toHaveBeenCalledWith("lab/experiments/x1", {
    title: "Alpha",
    config: exp,
  });
  await deleteExperiment(c, "x1");
  expect(c.delete).toHaveBeenCalledWith("lab/experiments/x1");
});

test("a changed experiment is dirty, an equal one is not", () => {
  const e = defaultExperiment();
  expect(isDirty(e, defaultExperiment())).toBe(false);
  expect(isDirty({ ...e, title: "x" }, e)).toBe(true);
  expect(e.title).toBe("");
});
