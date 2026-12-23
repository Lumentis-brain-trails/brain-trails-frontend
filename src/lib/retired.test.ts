// @vitest-environment node
import { expect, test } from "vitest";
import { config } from "@/middleware";
import { FRONT_DOOR, RETIRED, isRetired } from "./retired";

test("a retired page takes everything below it, and nothing beside it", () => {
  expect(isRetired("/protocols")).toBe(true);
  expect(isRetired("/protocols/p1/edit")).toBe(true);
  expect(isRetired("/recordings/r1")).toBe(true);
  expect(isRetired("/record")).toBe(true);
  expect(isRetired("/account/import")).toBe(true);
  expect(isRetired("/account")).toBe(false);
  expect(isRetired("/admin/exercises")).toBe(false);
  expect(isRetired("/today/run/a1")).toBe(false);
  expect(isRetired("/runner")).toBe(false);
  expect(isRetired(FRONT_DOOR)).toBe(false);
});

test("the middleware sees every retired page: none is served by forgetting to list it", () => {
  const covered = (path: string) =>
    config.matcher.some((m) =>
      m.endsWith("/:path*")
        ? path.startsWith(`${m.slice(0, -"/:path*".length)}/`)
        : m === path
    );
  for (const root of RETIRED) {
    expect(covered(root) || covered(`${root}/x`), root).toBe(true);
  }
});
