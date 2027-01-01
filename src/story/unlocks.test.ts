// Copied from brain-trails-app/src/story/unlocks.test.ts by `npm run story`: the app is the source.
// Never edited here.
import { describe, expect, it } from "vitest";
import { TRAIL } from "@/lib/exercises/trail";

import { storyFor } from "./index";
import { NEVER_SAID } from "./check";
import {
  FUTURE_GAMES,
  GAME_UNLOCKS,
  PAGES_PER_NOTEBOOK,
  firstPageOf,
  gameOpensAt,
  openGames,
  unlocksOf,
} from "./unlocks";

const frank = storyFor("frank", "it");
const SLUGS = GAME_UNLOCKS.map((game) => game.slug);

describe("the games and the page each opens at", () => {
  it("opens the app's six games, and only those", () => {
    expect([...SLUGS].sort()).toEqual(TRAIL.map((stop) => stop.slug).sort());
    expect(new Set(SLUGS).size).toBe(6);
  });

  it("has three from the first day, and all six within the first notebook", () => {
    expect(
      GAME_UNLOCKS.filter((game) => game.atPage === 1).map((game) => game.slug)
    ).toEqual(["attraversamento", "banco-del-mercato", "cucina"]);
    for (const game of GAME_UNLOCKS) {
      expect(game.atPage).toBeGreaterThanOrEqual(1);
      expect(game.atPage).toBeLessThanOrEqual(PAGES_PER_NOTEBOOK);
    }
  });

  const cases: { page: number; open: string[] }[] = [
    { page: 1, open: ["attraversamento", "banco-del-mercato", "cucina"] },
    { page: 4, open: ["attraversamento", "banco-del-mercato", "cucina"] },
    {
      page: 5,
      open: ["attraversamento", "banco-del-mercato", "cucina", "rotonda-amici"],
    },
    {
      page: 7,
      open: ["attraversamento", "banco-del-mercato", "cucina", "rotonda-amici"],
    },
    {
      page: 8,
      open: ["attraversamento", "banco-del-mercato", "cucina", "rotonda-amici", "pranzo"],
    },
    { page: 9, open: SLUGS },
    { page: 500, open: SLUGS },
  ];

  it.each(cases)("at page $page", ({ page, open }) => {
    expect(openGames(SLUGS, page)).toEqual(open);
  });

  it("opens a first try-out with the page it belongs to", () => {
    for (const game of FUTURE_GAMES) expect(gameOpensAt(game.slug)).toBe(game.page);
    expect(
      unlocksOf(frank).flatMap((unlock) =>
        unlock.kind === "game" && !SLUGS.includes(unlock.slug)
          ? [[unlock.slug, unlock.atPage]]
          : []
      )
    ).toEqual(FUTURE_GAMES.map((game) => [game.slug, game.page]));
  });

  it("never hides a game it does not know, nor one already played", () => {
    expect(gameOpensAt("a-new-game")).toBe(1);
    expect(openGames(["a-new-game", "montaggio"], 1)).toEqual(["a-new-game"]);
    expect(openGames(["a-new-game", "montaggio"], 1, ["montaggio"])).toEqual([
      "a-new-game",
      "montaggio",
    ]);
    expect(openGames([], 50)).toEqual([]);
  });

  it("names the design's other games as pages to come, which open no game of the catalogue", () => {
    expect(FUTURE_GAMES.map((game) => game.page)).toEqual([1, 4, 7, 10, 11, 12]);
    for (const game of FUTURE_GAMES) {
      expect(game.title.it).not.toBe("");
      expect(game.title.en).not.toBe("");
      // the name its package will have: the table of games does not know it yet
      expect(GAME_UNLOCKS.map((unlock) => unlock.slug)).not.toContain(game.slug);
      // the area and the line of what it will be are read by people, like the story
      for (const text of [game.area, game.what])
        for (const said of [text.it, text.en]) {
          expect(said.trim()).not.toBe("");
          expect(said).not.toMatch(NEVER_SAID);
        }
    }
    // with the six that open, every page of the first notebook has its game
    const pages = [...FUTURE_GAMES.map((game) => game.page), 2, 3, 5, 6, 8, 9];
    expect(pages.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("what Frank's story opens", () => {
  const unlocks = unlocksOf(frank);

  it("opens in the order of the pages", () => {
    const pages = unlocks.map((unlock) => unlock.atPage);
    expect(pages).toEqual([...pages].sort((a, b) => a - b));
    expect(firstPageOf(1)).toBe(1);
    expect(firstPageOf(2)).toBe(13);
    expect(firstPageOf(9)).toBe(97);
  });

  it("opens a notebook and its trail every twelve pages", () => {
    const notebooks = unlocks.filter((unlock) => unlock.kind === "notebook");
    expect(notebooks.map((unlock) => unlock.atPage)).toEqual([
      1, 13, 25, 37, 49, 61, 73, 85, 97,
    ]);
    const maps = unlocks.flatMap((unlock) => (unlock.kind === "map" ? [unlock] : []));
    expect(maps.map((unlock) => [unlock.atPage, unlock.trail])).toEqual([
      [1, "trail-frank-paolo"],
      [13, "trail-paolo-maria"],
      [25, "trail-frank-rosa"],
      [37, "trail-rosa-laura"],
      [49, "trail-maria-village"],
      [61, "trail-laura-pass"],
      [73, "trail-village-rosa"],
      [85, "trail-village-frank"],
    ]);
  });

  it("has Frank and Marta from the first day, and a friend after each of four notebooks", () => {
    const characters = unlocks.flatMap((unlock) =>
      unlock.kind === "character" ? [unlock] : []
    );
    expect(characters.map((unlock) => [unlock.who, unlock.atPage])).toEqual([
      ["frank", 1],
      ["marta", 1],
      ["paolo", 13],
      ["maria", 25],
      ["rosa", 37],
      ["laura", 49],
    ]);
  });

  it("only ever adds: nothing closes, and nothing opens before the first page", () => {
    for (const unlock of unlocks) expect(unlock.atPage).toBeGreaterThanOrEqual(1);
    for (let page = 1; page < 110; page++)
      expect(openGames(SLUGS, page + 1)).toEqual(
        expect.arrayContaining(openGames(SLUGS, page))
      );
  });
});
