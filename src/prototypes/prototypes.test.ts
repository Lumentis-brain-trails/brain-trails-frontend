/** A prototype is the site's own page, and nothing played in it reaches the server. */
import { expect, test, vi } from "vitest";
import { FUTURE_GAMES } from "@/story";

vi.mock("./games.json", () => ({
  default: {
    orologio: {
      version: "0.1.0",
      manifest: {
        difficulty: { min: 1, max: 1, start: 1 },
        trial_events: [{ type: "round_result" }],
        round: { min_s: 30, max_s: 180 },
      },
    },
  },
}));

import { isPrototype, prototypeGame, prototypeVersion } from "./index";

test("a prototype mounts like any game, from a page of this site", () => {
  const own = prototypeGame("orologio", "https://app.example");
  expect(own).toMatchObject({ slug: "orologio", version: "0.1.0", level: 1 });
  expect(own?.base_url).toBe("https://app.example/prototypes/orologio/");
  expect(own?.entry).toBe("index.html");
  expect(prototypeVersion("orologio")).toBe("0.1.0");
});

test("a published game, and a name every object has, are no prototypes", () => {
  expect(isPrototype("attraversamento")).toBe(false);
  expect(isPrototype("toString")).toBe(false);
  expect(prototypeGame("attraversamento", "https://app.example")).toBeNull();
  expect(prototypeVersion("attraversamento")).toBeNull();
});

test("every game still to be made has a package name of its own", () => {
  const slugs = FUTURE_GAMES.map((game) => game.slug);
  expect(new Set(slugs).size).toBe(slugs.length);
  for (const slug of slugs)
    expect(slug).toMatch(/^[a-z][a-z0-9-]{1,46}[a-z0-9]$/);
});

test("each prototype of the list has its page among the site's files, and only they do", async () => {
  // the list as it is on disk, not the one this file stands in for it
  const { readFileSync, readdirSync, existsSync } = await import("node:fs");
  const listed = Object.keys(
    JSON.parse(readFileSync("src/prototypes/games.json", "utf8"))
  ).sort();
  const pages = existsSync("public/prototypes")
    ? readdirSync("public/prototypes").sort()
    : [];
  expect(pages).toEqual(listed);
  for (const slug of listed) {
    expect(FUTURE_GAMES.map((game) => game.slug)).toContain(slug);
    expect(
      readFileSync(`public/prototypes/${slug}/index.html`, "utf8")
    ).toMatch(/^<!doctype html>/i);
  }
});
