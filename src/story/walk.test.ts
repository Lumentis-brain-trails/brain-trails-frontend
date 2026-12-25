// Copied from brain-trails-app/src/features/story/walk.test.ts by `npm run story`: the app is the source.
// Never edited here.
import { describe, expect, test } from "vitest";
import type { StoryView } from "@/lib/story";
import { progressOf, storyFor } from "@/story";

import {
  buildingOn,
  endSteps,
  gameContext,
  gamesOpened,
  openingLines,
  reasonFor,
  thanksOf,
  walkOf,
} from "./walk";

const NOW = new Date("2026-12-24T10:00:00Z");
const CATALOGUE = [
  "attraversamento",
  "banco-del-mercato",
  "cucina",
  "rotonda-amici",
  "pranzo",
  "montaggio",
];

/** A person with `pages` pages turned, one every other day up to two days ago. */
function viewAt(
  pages: number,
  given: { today?: boolean; played?: string[] } = {}
): Extract<StoryView, { kind: "story" }> {
  const story = storyFor("frank", "en");
  const finished = Array.from(
    { length: pages },
    (_, i) => new Date(NOW.getTime() - (2 + 2 * i) * 86_400_000)
  );
  if (given.today) finished.push(new Date(NOW.getTime() - 3_600_000));
  return {
    kind: "story",
    story,
    teller: "frank",
    now: NOW,
    progress: progressOf(story, {
      finished,
      timeZone: "UTC",
      now: NOW,
      catalogue: CATALOGUE,
      played: given.played,
    }),
  };
}

describe("a session as a walk of the story", () => {
  test("it is the page the person stands at, with its words", () => {
    const walk = walkOf(viewAt(8));
    expect(walk.position.page).toBe(9);
    expect(walk.page?.place).toBe("The workshop");
    expect(walk.turns).toBe(true);
    expect(walk.waitsFor).toBeNull();
  });

  test("a page ends with what brought the memory back, the memory and the question", () => {
    expect(endSteps(walkOf(viewAt(8)))).toEqual(["page", "memory", "question"]);
  });

  test("a notebook's last page adds the thanks, the letter and who joins", () => {
    const walk = walkOf(viewAt(11));
    expect(walk.position.lastOfNotebook).toBe(true);
    expect(endSteps(walk)).toEqual([
      "page",
      "memory",
      "question",
      "thanks",
      "letter",
      "opens",
    ]);
    expect(walk.opens.map((unlock) => unlock.kind).sort()).toEqual([
      "character",
      "map",
      "notebook",
    ]);
  });

  test("a session beyond the day's page tells nothing of a page", () => {
    const walk = walkOf(viewAt(8, { today: true }));
    expect(walk.turns).toBe(false);
    expect(walk.waitsFor).toBe("tomorrow");
    expect(endSteps(walk)).toEqual([]);
    // the game still has its context: the story's own, not a page's that is not walked
    expect(reasonFor(walk, "cucina")).toBe(walk.story.tasks.cucina);
    expect(buildingOn(walk)).toBeNull();
    expect(gamesOpened(walk)).toEqual([]);
  });

  test("where the story has no page written the walk has no screens of its own", () => {
    const walk = walkOf(viewAt(13));
    expect(walk.page).toBeNull();
    expect(walk.turns).toBe(true);
    expect(endSteps(walk)).toEqual([]);
    expect(reasonFor(walk, "cucina")).toBe(walk.story.tasks.cucina);
    expect(endSteps(null)).toEqual([]);
    expect(reasonFor(null, "cucina")).toBeNull();
  });

  test("why a game is on the walk: the page's reason, else the story's, else none", () => {
    const walk = walkOf(viewAt(8));
    expect(reasonFor(walk, "montaggio")).toMatch(/^I put the bench together/);
    // the page did not plan the stall: the story has a reason for it anywhere
    expect(reasonFor(walk, "banco-del-mercato")).toBe(
      walk.story.tasks["banco-del-mercato"]
    );
    expect(reasonFor(walk, "a-game-published-tomorrow")).toBeNull();
  });

  test("a game a page opens is news only to who has not played it", () => {
    expect(gamesOpened(walkOf(viewAt(3)))).toEqual(["rotonda-amici"]);
    expect(gamesOpened(walkOf(viewAt(3, { played: ["rotonda-amici"] })))).toEqual([]);
    // a first try-out opens with its own page, like the others
    expect(gamesOpened(walkOf(viewAt(8)))).toEqual(["binario"]);
    expect(gamesOpened(walkOf(viewAt(7)))).toEqual(["montaggio"]);
    expect(gamesOpened(walkOf(viewAt(1)))).toEqual([]);
  });

  test("the pages whose own game is still being built say which", () => {
    const own = (pages: number) => buildingOn(walkOf(viewAt(pages)))?.title.en ?? null;
    expect(own(0)).toBe("The station clock");
    expect(own(3)).toBe("The right word");
    expect(own(6)).toBe("Remember to…");
    expect(own(9)).toBe("The platform");
    expect(own(10)).toBe("The feast in the square");
    expect(own(11)).toBe("The other door");
    for (const pages of [1, 2, 4, 5, 7, 8, 12, 13]) expect(own(pages)).toBeNull();
  });
});

describe("the thanks, by name", () => {
  const en = "Thank you, {name}. Without you these pages would have stayed in pencil.";
  const it = "Grazie, {name}. Senza di te queste pagine sarebbero rimaste a matita.";

  test("with a name it is said", () => {
    expect(thanksOf(en, "Anna")).toBe(
      "Thank you, Anna. Without you these pages would have stayed in pencil."
    );
  });

  test("without one the sentence is whole all the same, in both languages", () => {
    for (const name of [null, undefined, "", "  "]) {
      expect(thanksOf(en, name)).toBe(
        "Thank you. Without you these pages would have stayed in pencil."
      );
      expect(thanksOf(it, name)).toBe(
        "Grazie. Senza di te queste pagine sarebbero rimaste a matita."
      );
    }
    expect(thanksOf("{name}, thank you.", null)).toBe("thank you.");
  });

  test("the story's own thanks leave no gap", () => {
    for (const locale of ["en", "it"]) {
      const thanks = storyFor("frank", locale).notebooks[0].ending?.thanks ?? "";
      expect(thanks).toContain("{name}");
      expect(thanksOf(thanks, null)).not.toMatch(/\{|\}|,\s*\.|\s{2,}/);
    }
  });
});

describe("the opening's three sentences", () => {
  test("where he lives, what the storm took, the invitation", () => {
    expect(openingLines(storyFor("frank", "en").words.opening)).toEqual([
      "I live high up because I like it here, in the house I came to when I was five.",
      "One winter night a storm took the footbridge, the marks on the stones and the telephone line, and grass has grown over the trails.",
      "I would love to see my friends again, and a trail is made by walking it: shall we open it together?",
    ]);
    const italian = openingLines(storyFor("frank", "it").words.opening);
    expect(italian).toHaveLength(3);
    expect(italian[0]).toMatch(/^Abito/);
    expect(italian[2]).toMatch(/\?$/);
  });

  test("a shorter opening is read whole", () => {
    expect(openingLines("One. Two.")).toEqual(["One.", "Two."]);
  });
});

describe("a game's place in the story, outside a session", () => {
  test("the story's reason, and the stretch where the story first meets it", () => {
    const story = storyFor("frank", "en");
    expect(gameContext(story, "rotonda-amici")).toEqual({
      reason: story.tasks["rotonda-amici"],
      stretch: { from: "The gate of the wood", to: "The round clearing" },
    });
    expect(gameContext(story, "cucina")?.stretch).toEqual({
      from: "The front door",
      to: "The trough",
    });
    expect(gameContext(story, "a-game-published-tomorrow")).toBeNull();
  });
});
