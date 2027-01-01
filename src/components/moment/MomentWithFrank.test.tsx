import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { MomentWithFrank } from "./MomentWithFrank";
import { type SimulatedHeadband, simulatedHeadband } from "./simulated";
import { type MomentControls, useMoment } from "./useMoment";

let events: MarkerDraft[];
let headband: SimulatedHeadband;
let controls: MomentControls;
const emit = (draft: MarkerDraft) => void events.push(draft);

function Session({ enabled = true }: { enabled?: boolean }) {
  const frank = useMoment({ enabled, person: "p1", signal: headband, emit });
  useEffect(() => {
    controls = frank;
  });
  return (
    <IntlEn>
      {frank.moment ? (
        <MomentWithFrank
          {...frank.moment}
          signal={headband}
          emit={emit}
          next="The kitchen"
        />
      ) : (
        <p>playing</p>
      )}
    </IntlEn>
  );
}

/** A minute of rest and a game that goes far; true when Frank is there. */
function playFar(): boolean {
  let asked = false;
  act(() => {
    controls.restStarted();
    headband.setTheta(2);
    headband.push(60);
    controls.restEnded();
    controls.roundStarted();
    headband.setTheta(12);
    headband.push(90);
    asked = controls.roundEnded({ next: true });
  });
  return asked;
}

/** Real seconds with the headband streaming, a tenth at a time. */
function pass(seconds: number, streaming = true) {
  act(() => {
    for (let k = 0; k < seconds * 10; k += 1) {
      vi.advanceTimersByTime(100);
      if (streaming) headband.push(0.1);
    }
  });
}

const labels = () => events.map((e) => e.label);
const last = (label: string) => events.findLast((e) => e.label === label);

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  events = [];
  headband = simulatedHeadband();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("yes: the clearing, a block on the timeline, and back to the next game", () => {
  render(<Session />);
  expect(playFar()).toBe(true);
  expect(labels()).toEqual(["moment_offered"]);
  const answers = screen.getAllByRole("button");
  expect(answers.map((b) => b.textContent)).toEqual([
    "Yes, let us stop",
    "Keep playing",
  ]);
  // two equal answers: neither is dressed as the right one
  expect(new Set(answers.map((b) => b.dataset.kind)).size).toBe(1);
  fireEvent.click(answers[0]);
  expect(last("moment_answered")?.meta?.answer).toBe("yes");
  expect(last("block_start")?.meta).toMatchObject({
    block_id: "moment-1",
    kind: "moment",
    condition: "moment",
  });
  expect(last("nf_start")?.meta).toMatchObject({
    signal: "theta_beta",
    direction: "down",
    live_signal: true,
  });
  headband.setTheta(2);
  pass(60);
  // settled before the two minutes
  expect(last("block_end")?.meta).toMatchObject({
    block_id: "moment-1",
    ended: "settled",
  });
  expect(labels()).toContain("nf_threshold");
  expect(last("nf_update")?.meta).toMatchObject({ nf_phase: "training" });
  expect(screen.getByText(/The next one is The kitchen/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Go to the game" }));
  expect(screen.getByText("playing")).toBeTruthy();
  expect(labels().filter((l) => l === "block_end")).toHaveLength(1);
});

test("keep playing: straight to the game, and not again today", () => {
  const view = render(<Session />);
  expect(playFar()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Keep playing" }));
  expect(screen.getByText("playing")).toBeTruthy();
  expect(labels()).toEqual(["moment_offered", "moment_answered"]);
  view.unmount();
  render(<Session />); // another session, the same day
  expect(playFar()).toBe(false);
});

test("the pause can be left at any time, for the game itself", () => {
  render(<Session />);
  playFar();
  fireEvent.click(screen.getByRole("button", { name: /^Yes/ }));
  pass(5);
  fireEvent.click(screen.getByRole("button", { name: "Go to the game" }));
  expect(screen.getByText("playing")).toBeTruthy();
  expect(last("block_end")?.meta).toMatchObject({
    ended: "left",
    ended_by: "user",
  });
});

test("two minutes at most, also when the headband goes away", () => {
  render(<Session />);
  playFar();
  fireEvent.click(screen.getByRole("button", { name: /^Yes/ }));
  pass(119, false);
  expect(labels()).toContain("nf_signal_lost");
  expect(labels()).not.toContain("block_end");
  pass(2, false);
  expect(last("block_end")?.meta?.ended).toBe("duration");
});

test("the block is closed when the page goes away in the middle", () => {
  const view = render(<Session />);
  playFar();
  fireEvent.click(screen.getByRole("button", { name: /^Yes/ }));
  view.unmount();
  expect(last("block_end")?.meta?.ended).toBe("gone");
});

test("switched off, he never comes and nothing is written", () => {
  render(<Session enabled={false} />);
  expect(playFar()).toBe(false);
  expect(events).toEqual([]);
});
