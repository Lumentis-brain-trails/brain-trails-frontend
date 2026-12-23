import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { answer, newWorld, renderApp } from "@/test/person";
import { TrailSession } from "./TrailSession";

let world = newWorld();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => answer(world, p), post: vi.fn() },
}));
let summary: Record<string, unknown> = { rounds: 1 };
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
  summary = { rounds: 1 };
});
afterEach(cleanup);
const tap = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));

test("the day's three games, a moment around each that only the person ends", async () => {
  renderApp(<TrailSession backHref="/today" />);
  await tap(s.go);
  const games: string[] = [];
  for (let i = 0; i < 3; i++) {
    const game = await screen.findByRole("button", { name: /@/ });
    games.push(game.textContent!);
    // the game and nothing else
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("heading")).toBeNull();
    fireEvent.click(game);
    if (i < 2) {
      expect(
        await screen.findByRole("heading", { name: s.pauseTitle })
      ).toBeTruthy();
      await tap(s.next);
    }
  }
  expect(new Set(games).size).toBe(3);
  expect(
    await screen.findByRole("heading", { name: s.doneTitle })
  ).toBeTruthy();
  expect(screen.getByRole("link", { name: s.done }).getAttribute("href")).toBe(
    "/today"
  );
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

  summary = { rounds: 1 };
  renderApp(<TrailSession backHref="/today" />);
  await tap(s.go);
  await tap(/@/);
  await tap(s.stop);
  expect(
    await screen.findByRole("heading", { name: s.enoughTitle })
  ).toBeTruthy();
});
