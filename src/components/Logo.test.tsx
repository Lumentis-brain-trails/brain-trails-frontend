import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Logo } from "./Logo";

afterEach(() => cleanup());

test("two marks on a page share no id: a hidden one must not answer for the other", () => {
  const { container } = render(
    <>
      <Logo />
      <Logo />
    </>
  );
  const [a, b] = [...container.querySelectorAll("svg")];
  const ids = (svg: Element) =>
    [...svg.querySelectorAll("[id]")].map((el) => el.id);
  expect(ids(a).length).toBeGreaterThan(3);
  expect(ids(a).filter((id) => ids(b).includes(id))).toEqual([]);
  // and each points at its own
  const used = [...b.outerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
  expect(used.length).toBeGreaterThan(0);
  for (const id of used) expect(ids(b)).toContain(id);
});
