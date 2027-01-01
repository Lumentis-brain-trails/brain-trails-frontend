import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { answer, newWorld, renderApp } from "@/test/person";
import { TrailSession } from "./TrailSession";
import { leadsTo } from "@/test/leads";

let world = newWorld();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => answer(world, p), post: vi.fn() },
}));
let summary: Record<string, unknown> = { rounds: 1, level: 2 };
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: {
    Renderer: (ctx: {
      config: { exercise: string };
      onComplete: (r: { summary: Record<string, unknown> }) => void;
    }) => (
      <button type="button" onClick={() => ctx.onComplete({ summary })}>
        {ctx.config.exercise}
      </button>
    ),
  },
}));

const s = en.training.session;
beforeEach(() => {
  world = newWorld();
  summary = { rounds: 1, level: 2 };
});
afterEach(cleanup);
const tap = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));
/** The sentence from the trail on screen, by its key; null when there is none. */
const note = () =>
  document
    .querySelector("[data-trail-note]")
    ?.getAttribute("data-trail-note") ?? null;
const why = () => screen.queryByRole("link", { name: en.app.trails.note.more });

test("the day's three games, a moment around each that only the person ends", async () => {
  renderApp(<TrailSession backHref="/today" />);
  // before the first game there is nothing from the trail yet
  await screen.findByRole("button", { name: s.go });
  expect(note()).toBeNull();
  await tap(s.go);
  const games: string[] = [];
  const notes: (string | null)[] = [];
  for (let i = 0; i < 3; i++) {
    const game = await screen.findByRole("button", { name: /@/ });
    games.push(game.textContent!);
    // the game and nothing else
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(note()).toBeNull();
    fireEvent.click(game);
    if (i < 2) {
      expect(
        await screen.findByRole("heading", { name: s.pauseTitle })
      ).toBeTruthy();
      // a sentence from the trail, and no way out of the day half played
      notes.push(note());
      expect(why()).toBeNull();
      await tap(s.next);
    }
  }
  expect(new Set(games).size).toBe(3);
  expect(
    await screen.findByRole("heading", { name: s.doneTitle })
  ).toBeTruthy();
  // two pauses, two different sentences, neither the one kept for the end
  expect(notes.every((key) => key !== null && key !== "h")).toBe(true);
  expect(new Set(notes).size).toBe(2);
  expect(note()).toBe("h");
  expect(screen.getByText(en.app.trails.notes.h)).toBeTruthy();
  expect(why()?.getAttribute("href")).toBe("/account/trails");
  leadsTo(push, s.done, "/today");
});

test("leaving a game, or stopping between two, is said to be fine", async () => {
  summary = { rounds: 0, left: true };
  const view = renderApp(<TrailSession backHref="/today" />);
  await tap(s.go);
  await tap(/@/);
  expect(
    await screen.findByRole("heading", { name: s.enoughTitle })
  ).toBeTruthy();
  view.unmount();

  summary = { rounds: 1, level: 2 };
  renderApp(<TrailSession backHref="/today" />);
  await tap(s.go);
  await tap(/@/);
  await tap(s.stop);
  expect(
    await screen.findByRole("heading", { name: s.enoughTitle })
  ).toBeTruthy();
  // a day stopped early is not told it walked its trails
  expect(note()).toBeNull();
});
