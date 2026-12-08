import { expect, test } from "vitest";
import {
  type ExerciseCard,
  exerciseHref,
  levelParam,
  localized,
  suggestionFor,
} from "./catalogue";

function card(
  slug: string,
  base_url: string | null = "https://x.test/"
): ExerciseCard {
  return {
    slug,
    version: "1.0.0",
    title: { en: slug },
    summary: {},
    paradigm: "go-no-go",
    domains: ["attention"],
    eeg_ready: true,
    sensory: {},
    base_url,
    entry: "index.html",
  };
}

test("a manifest's text falls back from the locale to its language to English", () => {
  const texts = { en: "The garden gate", it: "Il cancello" };
  expect(localized(texts, "it")).toBe("Il cancello");
  expect(localized(texts, "it-CH")).toBe("Il cancello");
  expect(localized(texts, "fr")).toBe("The garden gate");
  expect(localized({ fr: "Le portail" }, "en")).toBe("Le portail");
  expect(localized({}, "en")).toBe("");
  expect(localized(null, "en")).toBe("");
});

test("today's suggestion: a never-played exercise first, by slug", () => {
  const cards = [card("recipe"), card("garden-gate"), card("flock")];
  expect(suggestionFor(cards, [], new Date(2026, 11, 8))?.slug).toBe("flock");
  expect(
    suggestionFor(
      cards,
      [
        { slug: "flock", level: 3 },
        { slug: "garden-gate", level: 1 },
      ],
      new Date(2026, 11, 8)
    )?.slug
  ).toBe("recipe");
});

test("once all are played the suggestion rotates one step a day, stable within a day", () => {
  const cards = [card("a"), card("b"), card("c")];
  const levels = cards.map((c) => ({ slug: c.slug, level: 2 }));
  const morning = suggestionFor(cards, levels, new Date(2026, 11, 8, 7));
  const evening = suggestionFor(cards, levels, new Date(2026, 11, 8, 22));
  expect(morning?.slug).toBe(evening?.slug);
  const days = [8, 9, 10].map(
    (d) => suggestionFor(cards, levels, new Date(2026, 11, d))?.slug
  );
  expect(new Set(days).size).toBe(3);
});

test("no suggestion without anything playable here", () => {
  expect(suggestionFor([], [], new Date())).toBeNull();
  expect(suggestionFor([card("a", null)], [], new Date())).toBeNull();
  expect(
    suggestionFor([card("a", null), card("b")], [], new Date())?.slug
  ).toBe("b");
});

test("an exercise's link carries a pinned version and a carer's level", () => {
  expect(exerciseHref("/exercises", "flock")).toBe("/exercises/flock");
  expect(
    exerciseHref("/my/exercises", "flock", { version: "1.2.0", level: 4 })
  ).toBe("/my/exercises/flock?v=1.2.0&level=4");
  expect(
    exerciseHref("/exercises", "flock", { version: null, level: null })
  ).toBe("/exercises/flock");
});

test("the level in the link is read back only when it is a level", () => {
  expect(levelParam("4")).toBe(4);
  expect(levelParam(null)).toBeNull();
  expect(levelParam("0")).toBeNull();
  expect(levelParam("101")).toBeNull();
  expect(levelParam("2.5")).toBeNull();
  expect(levelParam("x")).toBeNull();
});
