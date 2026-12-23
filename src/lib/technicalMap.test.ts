import { expect, test } from "vitest";
import { makePerson } from "./landscape.fixture";
import { INK, gameFill, lightness, tint } from "./mapInk";
import { hexToRgb } from "./landscapePaint";
import {
  type AreaField,
  type ValueField,
  addDays,
  commonLevels,
  commonRange,
  dayOf,
  defaultChoice,
  halves,
  layerField,
  namedAreas,
  nearestWindow,
  rangeQuery,
  readAt,
  sameMap,
  timeField,
  trailPath,
  windowAtTime,
} from "./technicalMap";

const person = makePerson({ sessions: 6, n: 60 });
const map = person.landscape;
const whole = person.period();
const time = timeField(whole, map);

test("time is a share of the period around each place, whatever the period's length", () => {
  const [low, high] = commonRange([time], 20)!;
  expect(low).toBeGreaterThanOrEqual(0);
  expect(high).toBeGreaterThan(2);
  expect(high).toBeLessThan(40);
  // the densest place holds the same share in a period three times as long
  const half = timeField(
    person.period(null, person.sessions[2].started_at),
    map
  );
  expect(commonRange([half], 20)![1] / high).toBeGreaterThan(0.5);
  expect(commonRange([half], 20)![1] / high).toBeLessThan(2);
});

test("two periods share their levels, counted from zero for time", () => {
  const cut = person.sessions[3].started_at;
  const a = timeField(person.period(null, cut), map);
  const b = timeField(person.period(cut, null), map);
  const levels = commonLevels([a, b], 20);
  expect(levels.length).toBeGreaterThan(2);
  expect(levels[0]).toBeCloseTo(levels[1] - levels[0]);
  expect(levels.at(-1)!).toBeLessThan(
    Math.max(commonRange([a], 20)![1], commonRange([b], 20)![1])
  );
  expect(commonLevels([null], 20)).toEqual([]);
});

test("nothing is read where too few windows went", () => {
  const [x0, x1, y0, y1] = map.bounds;
  const corner = readAt(time, map, 20, x1 - 0.01, y1 - 0.01)!;
  expect(corner.known).toBe(false);
  const busy = readAt(time, map, 20, 1.1, -1)!;
  expect(busy).toMatchObject({ known: true });
  expect(readAt(time, map, 20, x0 - 5, y0)).toBeNull();
});

test("bands and accuracy come as percentages, response time in milliseconds", () => {
  const layers = person.layers();
  const band = layerField(layers, {
    layer: "band",
    band: "alpha",
  }) as ValueField;
  expect(band.unit).toBe("bandShare");
  const [low, high] = commonRange([band], 20)!;
  expect(low).toBeGreaterThan(5);
  expect(high).toBeLessThan(40);
  const hits = layerField(layers, {
    layer: "score",
    task: "Il banco",
    metric: "accuracy",
  }) as ValueField;
  expect(hits.unit).toBe("accuracy");
  expect(commonRange([hits], 20)![0]).toBeGreaterThan(60);
  const rt = layerField(layers, {
    layer: "score",
    task: "Il banco",
    metric: "rt_ms",
  }) as ValueField;
  expect(rt.unit).toBe("ms");
  expect(commonRange([rt], 20)![0]).toBeGreaterThan(300);
  expect(
    layerField(
      { ...layers, bands: undefined },
      { layer: "band", band: "alpha" }
    )
  ).toBeNull();
});

test("every place belongs to the game played most around it", () => {
  const field = layerField(person.layers(), { layer: "game" }) as AreaField;
  expect(namedAreas([field], 20)).toContain("Il banco");
  expect(readAt(field, map, 20, -1.9, -1.5)).toMatchObject({
    name: "Eyes closed",
  });
  expect(namedAreas([null, time], 20)).toEqual([]);
});

test("a finger finds the window under it, a second finds its window", () => {
  const trail = map.trails!["rec-6"];
  const k = 200;
  const found = nearestWindow(trail, trail.x[k], trail.y[k], 0.1)!;
  expect(trail.x[found]).toBe(trail.x[k]);
  expect(nearestWindow(trail, 90, 90, 0.5)).toBeNull();
  expect(windowAtTime(trail, 41.7)).toBe(41);
  expect(windowAtTime(trail, -3)).toBe(0);
});

test("the path stops at the frame and starts again inside it", () => {
  const n = 30;
  const x = Array.from({ length: n }, (_, k) => (k >= 10 && k < 15 ? 99 : 0));
  const trail = { t: x.map((_, k) => k), x, y: x.map(() => 0) };
  expect(trailPath(trail, map).map((piece) => piece.length)).toEqual([2, 3]);
  // a signal that steps over the frame every other second still leaves its line
  const [, x1] = map.bounds;
  const restless = {
    ...trail,
    x: x.map((_, k) => (k % 5 === 0 ? x1 * 1.5 : 0)),
  };
  const [line, ...more] = trailPath(restless, map);
  expect(more).toEqual([]);
  expect(line).toHaveLength(6);
  expect(line[0].x).toBeCloseTo((x1 * 1.5) / 5);
});

test("a range holds its last day whole, on the reader's own clock", () => {
  const query = new URLSearchParams(
    rangeQuery({ from: "2026-12-01", to: "2026-12-10" }).slice(1)
  );
  expect(dayOf(query.get("since")!)).toBe("2026-12-01");
  expect(dayOf(query.get("until")!)).toBe("2026-12-11");
  expect(rangeQuery({ from: null, to: null })).toBe("");
  expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
});

test("two periods start as halves, never cutting a day in two", () => {
  expect(
    halves(["2026-12-05", "2026-12-01", "2026-12-03", "2026-12-09"])
  ).toEqual([
    { from: "2026-12-01", to: "2026-12-03" },
    { from: "2026-12-05", to: "2026-12-09" },
  ]);
  expect(
    halves(["2026-12-01", "2026-12-05", "2026-12-05", "2026-12-05"])
  ).toEqual([
    { from: "2026-12-01", to: "2026-12-01" },
    { from: "2026-12-05", to: "2026-12-05" },
  ]);
  expect(halves(["2026-12-01", "2026-12-01"])).toBeNull();
  expect(halves([])).toBeNull();
});

test("two drawings of the map never stand side by side", () => {
  expect(sameMap({ version: 3, epoch: 1 }, { version: 3, epoch: 1 })).toBe(
    true
  );
  expect(sameMap({ version: 3, epoch: 1 }, { version: 4, epoch: 1 })).toBe(
    false
  );
});

test("a layer starts from what the data has", () => {
  const layers = person.layers();
  expect(defaultChoice("time", undefined)).toEqual({ layer: "time" });
  expect(defaultChoice("band", undefined)).toBeNull();
  expect(defaultChoice("band", layers)).toEqual({
    layer: "band",
    band: "alpha",
  });
  expect(defaultChoice("game", layers)).toEqual({ layer: "game" });
  expect(defaultChoice("score", layers)).toMatchObject({ metric: "accuracy" });
  expect(defaultChoice("score", { ...layers, runs: [] })).toBeNull();
  expect(defaultChoice("game", { ...layers, runs: [] })).toBeNull();
});

test("the tints grow darker evenly enough to be told apart in grey", () => {
  for (const n of [3, 5, 8]) {
    const steps = Array.from({ length: n }, (_, k) => lightness(tint(k, n)));
    for (let k = 1; k < n; k += 1)
      expect(steps[k - 1] - steps[k]).toBeGreaterThan(0.03);
  }
});

test("no ink is red or green", () => {
  const inks = [
    ...Object.values(INK),
    ...Array.from({ length: 8 }, (_, k) => gameFill(k)),
    ...Array.from({ length: 9 }, (_, k) => tint(k, 9)),
  ];
  for (const ink of inks) {
    const [r, g, b] = hexToRgb(ink);
    expect(g - Math.max(r, b), ink).toBeLessThan(14); // no green
    expect(r - g, ink).toBeLessThan(45); // no red
  }
});
