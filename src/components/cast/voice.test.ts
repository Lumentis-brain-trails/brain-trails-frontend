/** The rule that decides who speaks, and that nobody is ever left without a line. */
import { describe, expect, test } from "vitest";
import en from "../../../messages/en.json";
import it from "../../../messages/it.json";
import { WHO } from "./shapes";
import { type Companion, MOMENTS, VARIANTS, lineOf, pick } from "./voice";

const CATALOGUES = { en: en.cast.lines, it: it.cast.lines } as const;
type Lines = Record<string, Record<string, Record<string, string>>>;
const COMPANIONS: Companion[] = [...WHO, "everyone"];
const days = Array.from(
  { length: 120 },
  (_, i) => new Date(2026, 11, 1 + i, 9, 30)
);

describe.each(Object.entries(CATALOGUES))("the lines in %s", (_, lines) => {
  test("every person has every line of every moment, and nothing more", () => {
    const wanted = MOMENTS.flatMap((m) =>
      WHO.flatMap((who) => VARIANTS[m].map((v) => `${m}.${who}.${v}`))
    );
    const written = Object.entries(lines as Lines).flatMap(([m, people]) =>
      Object.entries(people).flatMap(([who, said]) =>
        Object.entries(said)
          .filter(([, text]) => text.trim())
          .map(([v]) => `${m}.${who}.${v}`)
      )
    );
    expect(wanted.filter((k) => !written.includes(k))).toEqual([]);
    expect(written.filter((k) => !wanted.includes(k))).toEqual([]);
  });

  test("no two lines are the same, and none is long", () => {
    const all = Object.values(lines as Lines).flatMap((people) =>
      Object.values(people).flatMap((said) => Object.values(said))
    );
    expect(new Set(all).size).toBe(all.length);
    for (const line of all) expect(line.length, line).toBeLessThanOrEqual(110);
  });
});

test("the same day says the same thing, at any hour of it", () => {
  for (const moment of MOMENTS)
    for (const companion of COMPANIONS)
      expect(pick(moment, new Date(2026, 11, 23, 6), companion)).toEqual(
        pick(moment, new Date(2026, 11, 23, 23, 59), companion)
      );
});

test("the companion opens the day and explains; the others take turns", () => {
  for (const who of WHO) {
    for (const day of days)
      for (const moment of ["hello", "before", "message", "check"] as const)
        expect(pick(moment, day, who).who).toBe(who);
    const others = new Set(days.map((d) => pick("done", d, who).who));
    expect([...others].sort()).toEqual(WHO.filter((w) => w !== who).sort());
  }
});

test("two moments of one day are not the same voice twice", () => {
  for (const day of days)
    for (const companion of COMPANIONS)
      expect(pick("between", day, companion).who).not.toBe(
        pick("done", day, companion).who
      );
});

test("every line is reached, whoever keeps company", () => {
  for (const moment of MOMENTS) {
    const said = new Set(
      COMPANIONS.flatMap((c) => days.map((d) => pick(moment, d, c).key))
    );
    expect(said.size, moment).toBe(WHO.length * VARIANTS[moment].length);
  }
});

test("a game's host speaks before their own game", () => {
  const line = lineOf("before", "rosa", days[0]);
  expect(line.who).toBe("rosa");
  expect(line.key).toMatch(/^lines\.before\.rosa\.[ab]$/);
});

test("days before 1970 still have a voice", () => {
  expect(WHO).toContain(pick("hello", new Date(1950, 4, 2), "everyone").who);
});
