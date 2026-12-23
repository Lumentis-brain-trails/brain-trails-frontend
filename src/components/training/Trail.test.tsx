import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../messages/en.json";
import { Trail } from "./Trail";

const get = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));

/** What the game was told and opened with; buttons end it as the bridge would. */
const seen: { exercise?: string; nextLabel?: string } = {};
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: {
    Renderer: (ctx: {
      config: { exercise: string };
      nextLabel?: string;
      onComplete: (result: {
        stepId: string;
        taskKind: string;
        summary: Record<string, unknown>;
      }) => void;
    }) => {
      seen.exercise = ctx.config.exercise;
      seen.nextLabel = ctx.nextLabel;
      const end = (summary: Record<string, unknown>) =>
        ctx.onComplete({ stepId: "trail", taskKind: "exercise", summary });
      return (
        <>
          <button
            type="button"
            onClick={() => end({ rounds: 1, after: "done" })}
          >
            next after the round
          </button>
          <button
            type="button"
            onClick={() => end({ rounds: 0, after: "home" })}
          >
            back home
          </button>
        </>
      );
    },
  },
}));

const card = (slug: string, title: string) => ({
  slug,
  version: "0.2.0",
  title: { en: title },
  summary: { en: "" },
  paradigm: "threshold",
  domains: ["attention"],
  eeg_ready: false,
  sensory: {},
  base_url: `https://ex.test/${slug}/0.2.0/`,
  entry: "index.html",
  cover: "cover.png",
});
// the catalogue's order is not the trail's
const CARDS = [
  card("montaggio", "The assembly"),
  card("cucina", "Interrupted in the kitchen"),
  card("attraversamento", "The crossing"),
  card("rotonda-amici", "The roundabout"),
  card("banco-del-mercato", "The market stall"),
  card("pranzo", "Lunch for twelve"),
];

afterEach(() => {
  cleanup();
  get.mockReset();
  seen.exercise = undefined;
  seen.nextLabel = undefined;
});

function renderTrail(rounds: unknown[] = []) {
  get.mockImplementation(async (path: string) =>
    path === "exercises" ? CARDS : rounds
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <Trail />
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

test("the stops follow the trail, each with its stage, level and stars", async () => {
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  renderTrail([
    {
      slug: "cucina",
      id: "r1",
      level: 1,
      stars: 3,
      at: yesterday,
      cond: "due",
      ms: 3,
      right: 8,
      total: 10,
    },
  ]);
  const stops = await screen.findAllByRole("button", { name: /Stage \d/ });
  expect(stops.map((b) => b.textContent)).toEqual([
    expect.stringContaining("The crossing"),
    expect.stringContaining("The roundabout"),
    expect.stringContaining("The market stall"),
    expect.stringContaining("Interrupted in the kitchen"),
    expect.stringContaining("Lunch for twelve"),
    expect.stringContaining("The assembly"),
  ]);
  // three stars on level 1 opened level 2
  expect(stops[3].textContent).toContain("Stage 3 · At friends' house");
  expect(stops[3].textContent).toContain("Level 2 of 5");
  expect(stops[3].textContent).toContain("0 stars out of 5");
  expect(screen.getByText("Today, 3 games are waiting for you.")).toBeTruthy();
});

test("today's button plays the three in a row, naming the next on the game's button", async () => {
  renderTrail();
  fireEvent.click(await screen.findByRole("button", { name: "Start" }));
  expect(seen.exercise).toBe("attraversamento@0.2.0");
  expect(seen.nextLabel).toBe("Next: The roundabout");
  fireEvent.click(screen.getByRole("button", { name: "next after the round" }));
  expect(seen.exercise).toBe("rotonda-amici@0.2.0");
  expect(seen.nextLabel).toBe("Next: The market stall");
  // the game's own way home goes back to the trail
  fireEvent.click(screen.getByRole("button", { name: "back home" }));
  expect(
    await screen.findByText(messages.training.trail.week.title)
  ).toBeTruthy();
});

test("a stop opened on its own has no next game", async () => {
  renderTrail();
  fireEvent.click(await screen.findByRole("button", { name: /The assembly/ }));
  expect(seen.exercise).toBe("montaggio@0.2.0");
  expect(seen.nextLabel).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "next after the round" }));
  expect(await screen.findByRole("button", { name: "Start" })).toBeTruthy();
});
