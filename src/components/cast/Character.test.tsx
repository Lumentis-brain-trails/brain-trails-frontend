/** Every person in every pose and mood draws, and stays drawable twice on a page. */
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test } from "vitest";
import { Character, Portrait } from "./Character";
import { MOODS, POSES, bendTo, figure, lengthOf } from "./figure";
import { WHO } from "./shapes";

afterEach(cleanup);

describe.each(WHO)("%s", (who) => {
  test.each(POSES)("%s", (pose) => {
    const svg = renderToStaticMarkup(<Character who={who} pose={pose} />);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    // the language of the cast: flat, no outline filters, nothing to download
    expect(svg).not.toMatch(/Gradient|<filter|<image|href=/);
    expect(figure(who, pose)).toBe(figure(who, pose));
  });

  test("every mood has its own face", () => {
    const faces = MOODS.map((mood) =>
      renderToStaticMarkup(<Portrait who={who} mood={mood} />)
    );
    expect(new Set(faces).size).toBe(MOODS.length);
  });

  test("the headband goes on and comes off", () => {
    const draw = (headband: boolean) =>
      renderToStaticMarkup(
        <Character who={who} pose="stop" headband={headband} />
      );
    expect(draw(true)).toContain("#4C7FE0");
    expect(draw(true)).not.toBe(draw(false));
  });
});

test("a limb keeps its length wherever the hand goes", () => {
  for (const to of [
    [50, 10],
    [20, -30],
    [-12, 40],
    [0, 58],
  ] as const)
    for (const side of [1, -1])
      expect(lengthOf(bendTo([0, 0], to, 62, side))).toBeCloseTo(62, 0);
});

test("two of the same person do not share clip ids", () => {
  const { container } = render(
    <>
      <Character who="frank" />
      <Character who="frank" />
    </>
  );
  const ids = [...container.querySelectorAll("clipPath")].map((c) => c.id);
  expect(ids.length).toBeGreaterThan(4);
  expect(new Set(ids).size).toBe(ids.length);
  for (const g of container.querySelectorAll("g[clip-path]"))
    expect(ids).toContain(
      /url\(#(.+)\)/.exec(g.getAttribute("clip-path")!)?.[1]
    );
});

test("with a label it is a picture, without one it is decoration", () => {
  const { container } = render(
    <>
      <Character who="maria" label="Maria waves" />
      <Portrait who="maria" />
    </>
  );
  expect(screen.getByRole("img", { name: "Maria waves" })).toBeTruthy();
  expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
});
