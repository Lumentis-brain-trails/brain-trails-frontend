/** The story's drawings: every one the story names is served, and what is said to it holds. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { PLACES, STRETCHES, progressOf, storyFor } from "@/story";
import {
  VALLEY_URL,
  artUrl,
  focusOf,
  homeUrl,
  inlined,
  houseUrl,
  onValley,
  partsAfter,
  partsCss,
  styled,
  valleyCss,
} from "./art";

const file = (url: string) =>
  path.resolve(__dirname, "../../../public", url.replace(/^\//, ""));
const story = storyFor("frank", "en");
const at = (pages: number) =>
  progressOf(story, {
    finished: Array.from(
      { length: pages },
      (_, i) => new Date(Date.UTC(2026, 8, 1 + 2 * i, 9))
    ),
    timeZone: "UTC",
    now: new Date(Date.UTC(2026, 11, 24, 10)),
  });

describe("the files", () => {
  test("every page of the story has its pencil and its colour, in three parts", () => {
    const pages = story.notebooks.flatMap((book) => book.pages ?? []);
    expect(pages).toHaveLength(12);
    for (const { drawing } of pages) {
      expect(existsSync(file(artUrl(drawing.pencil))), drawing.pencil).toBe(
        true
      );
      const colour = readFileSync(file(artUrl(drawing.colour)), "utf8");
      for (const part of drawing.parts)
        expect(colour, drawing.colour).toContain(`id="${part}"`);
    }
  });

  test("hold no words: a picture of its own cannot use the page's typeface", () => {
    for (const url of [
      artUrl("valley/valley.svg"),
      homeUrl("frank")!,
      ...PLACES.flatMap((place) => houseUrl(place.id) ?? []),
      ...(story.notebooks[0].pages ?? []).flatMap(({ drawing }) => [
        artUrl(drawing.pencil),
        artUrl(drawing.colour),
      ]),
    ])
      expect(readFileSync(file(url), "utf8"), url).not.toContain("<text");
  });

  test("a house for each friend, none for the village; a home only where drawn", () => {
    expect(houseUrl("paolo")).toBe("/art/story/valley/house-paolo.svg");
    expect(houseUrl("village")).toBeNull();
    expect(houseUrl(null)).toBeNull();
    expect(homeUrl("rosa")).toBeNull();
  });
});

describe("the valley", () => {
  const svg = readFileSync(file(artUrl("valley/valley.svg")), "utf8");

  test("holds every stretch in the three states, unmarked as it is drawn", () => {
    for (const { id } of STRETCHES)
      for (const state of ["unmarked", "today", "trodden"])
        expect(svg).toContain(`id="${id}-${state}"`);
  });

  test("is told each stretch's state, and nothing of a trail to come", () => {
    const css = valleyCss(at(4).trail, "morning");
    expect(css).toContain("#trail-frank-paolo-4-trodden{display:inline}");
    expect(css).toContain("#trail-frank-paolo-5-today{display:inline}");
    expect(css).not.toContain("#trail-frank-paolo-6-");
    expect(css).toContain("#trail-paolo-maria-1{display:none}");
  });

  test("takes the hour's colours; an hour it does not know leaves it as made", () => {
    const { trail } = at(0);
    const night = valleyCss(trail, "night");
    expect(night).not.toBe(valleyCss(trail, "morning"));
    for (const [, id] of night.matchAll(/#(\w+) stop:/g))
      expect(svg, id).toMatch(new RegExp(`Gradient id="${id}"`));
    expect(valleyCss(trail, "noon")).not.toContain("stop-color");
  });

  test("a sheet is added to a drawing and nothing in it is edited", () => {
    const url = styled('<svg><g id="a"/></svg>', "#a{display:none}");
    expect(decodeURIComponent(url.split(",").slice(1).join(","))).toBe(
      '<svg><g id="a"/><style>#a{display:none}</style></svg>'
    );
  });

  test("whoever stands on it stands where it is drawn, inside the picture", () => {
    for (const pages of [0, 1, 7, 12]) {
      const { trail } = at(pages);
      for (const point of [trail.walkerAt, focusOf(trail)]) {
        const [x, y] = onValley(point);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1);
      }
    }
    // the walk's first end is Frank's door, and the next steps go down from it
    expect(onValley(at(0).trail.walkerAt)).toEqual([58.5 / 390, 265.5 / 780]);
    expect(onValley(at(3).trail.walkerAt)[1]).toBeGreaterThan(265.5 / 780);
    // a point that is neither a place nor an end is laid as it is
    expect(onValley([0.5, 0.01])).toEqual([0.5, 0.01]);
  });

  test("is written into the page as shapes: the drawing without its own frame", () => {
    const svg = readFileSync(file(VALLEY_URL), "utf8");
    const inside = inlined(svg, "#a{display:none}");
    expect(inside.startsWith("<svg")).toBe(false);
    expect(inside.endsWith("<style>#a{display:none}</style>")).toBe(true);
    expect(svg).toContain(inside.slice(0, -31));
    // shapes all the way: nothing in it that would blur when enlarged
    expect(inside).not.toMatch(/<image|<filter|<foreignObject/);
  });
});

describe("a page's colour", () => {
  test("comes a part a game, shared when they are not three", () => {
    expect([0, 1, 2, 3].map((done) => partsAfter(done, 3))).toEqual([
      0, 1, 2, 3,
    ]);
    expect([1, 2].map((done) => partsAfter(done, 2))).toEqual([2, 3]);
    expect([1, 2, 3, 4].map((done) => partsAfter(done, 4))).toEqual([
      1, 2, 2, 3,
    ]);
    expect(partsAfter(0, 0)).toBe(0);
  });

  test("the parts not brought yet are hidden", () => {
    expect(partsCss(1)).toBe("#part-2{display:none}#part-3{display:none}");
    expect(partsCss(3)).toBe("");
  });
});
