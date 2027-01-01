/** The way out of a rest: dim, in two presses, and never mistaken for a rest finished. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { IntlEn } from "@/i18n/testing";
import { RestStage } from "./RestStage";

vi.mock("@/components/protocol/kinds/BaselineTask", () => ({
  baselineTaskKind: {
    Renderer: ({
      onComplete,
    }: {
      onComplete: (result: Record<string, unknown>) => void;
    }) => (
      <button
        type="button"
        onClick={() => onComplete({ stepId: "r", summary: { eyes: "open" } })}
      >
        end of the minute
      </button>
    ),
  },
}));

afterEach(cleanup);
const s = en.training.session;
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

function show() {
  const onComplete = vi.fn();
  const props = {
    stepId: "r",
    config: { duration_s: 60, eyes: "open" },
    onComplete,
  } as unknown as React.ComponentProps<typeof RestStage>;
  render(
    <IntlEn>
      <RestStage {...props} />
    </IntlEn>
  );
  return () => onComplete.mock.calls.map(([result]) => result.summary);
}

test("a rest nobody touches ends as it did", () => {
  const ends = show();
  press("end of the minute");
  expect(ends()).toEqual([{ eyes: "open" }]);
});

test("one press asks, the second stops", () => {
  const ends = show();
  press(s.restStop);
  expect(ends()).toEqual([]);
  press(s.stop);
  expect(ends()).toEqual([{ eyes: "open", left: true }]);
});

test("resting on after being asked says the rest was interrupted", () => {
  const ends = show();
  press(s.restStop);
  press(s.restCarryOn);
  press("end of the minute");
  expect(ends()).toEqual([{ eyes: "open", interrupted: true }]);
});
