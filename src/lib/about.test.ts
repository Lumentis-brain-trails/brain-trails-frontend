import { describe, expect, test } from "vitest";
import en from "../../messages/en.json";
import it from "../../messages/it.json";

import {
  ABOUT_ALL,
  ABOUT_LANDSCAPE,
  ABOUT_PREMIUM,
  ABOUT_PRO,
  ABOUT_TRIAL,
  type AboutKey,
  aboutFor,
  aboutToday,
} from "./about";

const free = { tier: "free", patient: false, trial: true } as const;
const day = (n: number) => new Date(2026, 11, n, 10);

describe("what a character tells about the app", () => {
  test("a Free person is told what Pro and Premium add, and of the free month while it is there", () => {
    expect(aboutFor(free)).toEqual([
      ...ABOUT_ALL,
      ...ABOUT_PRO,
      ABOUT_TRIAL,
      ...ABOUT_PREMIUM,
    ]);
    expect(aboutFor({ ...free, trial: false })).not.toContain(ABOUT_TRIAL);
  });

  test("nobody is told about a plan they are on", () => {
    const pro = aboutFor({ tier: "pro", patient: false, trial: false });
    for (const key of [...ABOUT_PRO, ABOUT_TRIAL])
      expect(pro).not.toContain(key);
    expect(pro).toEqual(expect.arrayContaining([...ABOUT_PREMIUM]));
    const premium = aboutFor({ tier: "premium", patient: false, trial: false });
    for (const key of [...ABOUT_PRO, ABOUT_TRIAL, ...ABOUT_PREMIUM])
      expect(premium).not.toContain(key);
    expect(premium).toContain(ABOUT_LANDSCAPE);
  });

  test("a clinic's patient is told about no plan at all, whatever their own", () => {
    for (const tier of ["free", "pro", "premium"] as const)
      expect(aboutFor({ tier, patient: true, trial: true })).toEqual([
        ...ABOUT_ALL,
      ]);
  });

  test("every other day, and the same thing all day", () => {
    const told = [1, 2, 3, 4].map((n) => aboutToday(free, day(n)));
    expect(told.filter((key) => key === null)).toHaveLength(2);
    expect(aboutToday(free, new Date(2026, 11, 1, 7))).toBe(
      aboutToday(free, new Date(2026, 11, 1, 22))
    );
  });

  test("the days go round everything there is to tell, in order", () => {
    const told: AboutKey[] = [];
    for (let n = 0; n < 60; n += 1) {
      const key = aboutToday(free, new Date(2026, 0, 1 + n));
      if (key) told.push(key);
    }
    const all = aboutFor(free);
    expect(new Set(told)).toEqual(new Set(all));
    expect(told.slice(0, all.length).sort()).toEqual([...all].sort());
  });

  test("every sentence is written in both languages, and none presses", () => {
    const pressing =
      /\b(right now|buy|today only|hurry|don't miss|last chance|upgrade)\b/i;
    const incalza =
      /\b(subito|compra|solo oggi|affrettati|non perdere|ultima occasione)\b/i;
    for (const key of aboutFor(free).concat(ABOUT_LANDSCAPE)) {
      expect(en.app.about[key].length).toBeGreaterThan(20);
      expect(it.app.about[key].length).toBeGreaterThan(20);
      expect(en.app.about[key]).not.toMatch(pressing);
      expect(it.app.about[key]).not.toMatch(incalza);
    }
  });
});
