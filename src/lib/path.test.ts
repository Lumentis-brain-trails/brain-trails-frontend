import { expect, test } from "vitest";
import type { ExerciseCard } from "@/lib/exercises/catalogue";
import type { ExerciseRound } from "@/lib/exercises/rounds";
import { CARDS } from "@/test/person";
import { stages } from "./path";

const cards = CARDS as unknown as ExerciseCard[];
const played = (...slugs: string[]) =>
  slugs.map((slug) => ({ slug }) as ExerciseRound);
const states = (...slugs: string[]) =>
  stages(cards, played(...slugs)).map((s) => s.state);

test("at the start the first stage is here, the second next, the others further on", () => {
  expect(states()).toEqual(["here", "next", "later", "later", "later"]);
});

test("a stage is behind once each of its games was played", () => {
  expect(states("attraversamento")[0]).toBe("here");
  expect(states("attraversamento", "rotonda-amici")).toEqual([
    "done",
    "here",
    "next",
    "later",
    "later",
  ]);
});

test("a game played further on does not move the person past the stages before it", () => {
  expect(states("montaggio")).toEqual([
    "here",
    "next",
    "later",
    "later",
    "later",
  ]);
});

test("with every game played the person is at the last stage", () => {
  expect(states(...CARDS.map((c) => c.slug)).at(-1)).toBe("here");
});

test("a stage whose games are not published here is left out", () => {
  const some = cards.filter((c) => c.slug !== "cucina");
  expect(stages(some, []).map((s) => s.stage)).toEqual([1, 2, 4, 5]);
});
