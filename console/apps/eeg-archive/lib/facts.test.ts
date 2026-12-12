import { describe, expect, test } from "vitest";
import type { ArchiveFactBlock, ArchiveTrend } from "@console/lib/client";
import { noFilters } from "./archive";
import {
  csvPath,
  dictionaryMarkdown,
  factsFilename,
  factsPath,
  formatChange,
  formatValue,
  measureGroups,
  sparkline,
  trendsByBlock,
} from "./facts";

const KEY = "0123456789abcdef";

describe("paths and names", () => {
  test("a sheet's path and file name carry only the environment and the key", () => {
    expect(factsPath("recording", KEY)).toBe(`archive/recordings/${KEY}/facts`);
    expect(factsPath("person", KEY)).toBe(`archive/people/${KEY}/facts`);
    expect(factsFilename("prod", "person", KEY, "json")).toBe(
      `fact-sheet-prod-person-${KEY}.json`
    );
    expect(factsFilename(null, "recording", KEY, "md")).toBe(
      `fact-sheet-home-recording-${KEY}.md`
    );
  });

  test("the CSV follows the list's filters, without paging", () => {
    expect(csvPath(noFilters())).toBe("archive/blocks.csv");
    expect(
      csvPath({ protocol: "p1", device: "Muse 2", quality: "good", reve: "no" })
    ).toBe(
      "archive/blocks.csv?protocol=p1&device=Muse+2&quality=good&has_reve=false"
    );
  });
});

describe("numbers", () => {
  test("values read with their unit", () => {
    expect(formatValue(0.2, "share 0-1")).toBe("20.0 %");
    expect(formatValue(1.05678, "z units")).toBe("1.057");
    expect(formatValue(1234.5, "µV²")).toBe("1235");
    expect(formatValue(0.00012, "ratio")).toBe("1.20e-4");
    expect(formatValue(0, "ratio")).toBe("0");
    expect(formatValue(null, "ms")).toBe("–");
    expect(formatValue(Number.NaN, "ms")).toBe("–");
  });

  test("changes are signed, shares in percentage points", () => {
    expect(formatChange(0.2, "share 0-1")).toBe("+20.0 pts");
    expect(formatChange(-12.345, "ms")).toBe("−12.35");
    expect(formatChange(0, "ms")).toBe("±0");
    expect(formatChange(null, "ms")).toBe("–");
  });
});

describe("a sheet's shape", () => {
  const block: ArchiveFactBlock = {
    index: 1,
    label: "Task",
    kind: "gonogo",
    t_start_s: 0,
    t_end_s: 10,
    duration_s: 10,
    measures: [
      { key: "hr_bpm", group: "heart", value: 60, unit: "beats/min" },
      { key: "new", group: "future", value: 1, unit: "x" },
      { key: "rel_alpha", group: "power", value: 0.2, unit: "share 0-1" },
      { key: "d_prime", group: "behaviour", value: 1, unit: "z units" },
    ],
    flags: [],
  };

  test("measures come by group in a fixed order, labelled from the glossary", () => {
    const groups = measureGroups(block, [
      {
        key: "rel_alpha",
        group: "power",
        label: "Relative alpha",
        unit: "share 0-1",
        meaning: "Alpha's share.",
        across_recordings: true,
      },
    ]);
    expect(groups.map((g) => g.group)).toEqual([
      "power",
      "behaviour",
      "heart",
      "future",
    ]);
    expect(groups[0].rows[0]).toMatchObject({
      label: "Relative alpha",
      meaning: "Alpha's share.",
    });
    expect(groups[1].rows[0]).toMatchObject({
      label: "d_prime",
      meaning: null,
    });
  });

  const trend = (block: string, measure: string, values: number[]) =>
    ({
      block,
      measure,
      unit: "ratio",
      n: values.length,
      points: values.map((value, i) => ({ session: i + 1, day: i * 7, value })),
      first: values[0],
      last: values[values.length - 1],
      change: values[values.length - 1] - values[0],
      min: Math.min(...values),
      max: Math.max(...values),
      slope_per_week: null,
    }) satisfies ArchiveTrend;

  test("trends group by block in bt-ops's order", () => {
    const grouped = trendsByBlock([
      trend("Eyes closed", "a", [1, 2]),
      trend("Eyes closed", "b", [1, 2]),
      trend("Task", "a", [1, 2]),
    ]);
    expect(grouped.map((g) => [g.block, g.trends.length])).toEqual([
      ["Eyes closed", 2],
      ["Task", 1],
    ]);
  });

  test("a sparkline runs left to right, higher values up; flat sits in the middle", () => {
    expect(sparkline(trend("x", "a", [1, 3]), 10, 10, 0)).toBe(
      "0.0,10.0 10.0,0.0"
    );
    expect(sparkline(trend("x", "a", [2, 2, 2]), 10, 10, 0)).toBe(
      "0.0,5.0 5.0,5.0 10.0,5.0"
    );
  });
});

test("the dictionary reads as a Markdown table, pipes escaped", () => {
  const text = dictionaryMarkdown({
    format: "brain-trails/recording-facts@1",
    columns: [
      { name: "a", type: "string", unit: "", meaning: "One | two\nthree." },
      { name: "b", type: "number", unit: "ms", meaning: "Time." },
    ],
    notes: ["UTF-8."],
  });
  expect(text).toContain("| `a` | string | - | One \\| two three. |");
  expect(text).toContain("| `b` | number | ms | Time. |");
  expect(text).toContain("- UTF-8.");
  expect(text.startsWith("# EEG archive CSV: data dictionary")).toBe(true);
});
