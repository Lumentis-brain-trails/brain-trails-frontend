import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import en from "../../../messages/en.json";
import { ContextDrawing, drawingOf } from "./drawings";

afterEach(cleanup);

const ITEMS = en.context.items as Record<
  string,
  { options?: Record<string, string>; points?: Record<string, string> }
>;
const BUILT_IN = Object.entries(ITEMS).flatMap(([item, words]) => [
  [item, undefined] as const,
  ...Object.keys({ ...words.options, ...words.points }).map(
    (option) => [item, option] as const
  ),
]);

test.each(BUILT_IN)("%s %s has a drawing of ours", (item, option) => {
  expect(drawingOf(item, option)).toBeTruthy();
  const { container } = render(<ContextDrawing item={item} option={option} />);
  const svg = container.querySelector("svg")!;
  // decoration: the words beside it say it
  expect(svg.getAttribute("aria-hidden")).toBe("true");
  expect(svg.childElementCount).toBeGreaterThan(0);
});

test("an answer nobody drew has none, and its words stand alone", () => {
  const { container } = render(<ContextDrawing item="new" option="thing" />);
  expect(container.innerHTML).toBe("");
});
