import { cleanup, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test } from "vitest";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";
import {
  type Point,
  isGameMeasure,
  isNamed,
  linesOf,
  splitKey,
  unitOf,
  useMeasureWords,
} from "./measures";

afterEach(() => cleanup());

const words = (locale: "en" | "it") =>
  renderHook(() => useMeasureWords(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider
        locale={locale}
        messages={locale === "en" ? en : it_}
      >
        {children}
      </NextIntlClientProvider>
    ),
  }).result.current;

const point = (at: string, more: Partial<Point> = {}): Point =>
  ({ session_id: at, at, value: 1, ...more }) as Point;

test("a key names a game and its metric, or a block and its reading", () => {
  expect(splitKey("game.cucina.objects_held")).toEqual({
    block: "game",
    game: "cucina",
    metric: "objects_held",
  });
  expect(splitKey("rest_open.rel_alpha")).toEqual({
    block: "rest_open",
    game: null,
    metric: "rel_alpha",
  });
  expect(isGameMeasure("game.cucina.objects_held")).toBe(true);
  expect(isGameMeasure("rest_open.rel_alpha")).toBe(false);
});

test("the page keeps the readings that are followed over the weeks", () => {
  expect(isNamed("rest_closed.peak_alpha")).toBe(true);
  expect(isNamed("rest_closed.abs_gamma_uv2")).toBe(false);
  expect(isNamed("game.cucina.objects_held")).toBe(true);
  expect(isNamed("session.good_minutes")).toBe(true);
});

describe("points are joined only within one task", () => {
  test("another level, another version and a measurement round each start a line", () => {
    const lines = linesOf([
      point("2026-12-04", { level: 3, series: null }),
      point("2026-12-01", { level: 2, series: null }),
      point("2026-12-02", { level: 2, series: null }),
      point("2026-12-03", { level: 2, series: 1, measurement: true }),
      point("2026-12-05", { level: 2, series: 2, measurement: true }),
      point("2026-12-06", { level: 2, series: null }),
    ]);
    expect(lines.map((l) => l.points.map((p) => p.at.slice(-1)))).toEqual([
      ["1", "2", "6"],
      ["3"],
      ["4"],
      ["5"],
    ]);
  });

  test("a measure with no level at all is one line", () => {
    expect(linesOf([point("2026-12-01"), point("2026-12-02")])).toHaveLength(1);
  });
});

test("a unit is a symbol after the number, or a word beside the name", () => {
  expect(unitOf("view_time_ms", null)).toEqual({ kind: "sign", text: " ms" });
  expect(unitOf("rel_alpha", "share 0-1")).toEqual({
    kind: "word",
    key: "share",
  });
  expect(unitOf("objects_held", null)).toBeNull();
});

test("names and values are written in the reader's language", () => {
  const e = words("en");
  const i = words("it");
  expect(e.value("rest_open.rel_alpha", 0.2918, "share 0-1")).toBe("0.292");
  expect(i.value("rest_open.rel_alpha", 0.2918, "share 0-1")).toBe("0,292");
  expect(i.value("game.attraversamento.view_time_ms", 380.6)).toBe("381 ms");
  expect(i.name("game.attraversamento.view_time_ms")).toBe(
    "L'attraversamento, quanto è rimasta visibile la scena"
  );
  expect(e.name("rest_closed.rel_alpha")).toMatch(/, eyes closed$/);
  // a measure of the whole session has no place to name
  expect(e.where("session.good_minutes")).toBeNull();
  // a key nobody named yet is shown as it is, never an empty line
  expect(e.name("rest_open.brand_new")).toContain("brand_new");
});

test("a missing value says why, with the seconds when they are known", () => {
  const e = words("en");
  expect(
    e.reason({ code: "too_little_signal", good_s: 12.4, needed_s: 30 })
  ).toMatch(/12.*30/);
  expect(e.reason("too_little_signal")).not.toMatch(/\d/);
  expect(e.reason("no_pulse")).toBe(en.clinic.reason.no_pulse);
  expect(e.reason("something_new")).toBe(en.clinic.reason.other);
});
