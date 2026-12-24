/** The games: all six in sight, two across, each on the room's own paper. */
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import { CARDS, answer, newWorld, renderApp } from "@/test/person";
import { resetPinnedWorkspace } from "@/lib/workspace";
import GamesPage from "./page";

let world = newWorld();
const get = vi.fn((path: string) => answer(world, path));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p), post: vi.fn(async () => ({})) },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/exercises",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

beforeEach(() => {
  world = newWorld();
  get.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
});
afterEach(cleanup);

test("the six games are tiles of one grid, each a way into its game", async () => {
  renderApp(<GamesPage />);
  const first = await screen.findByRole("link", { name: /The crossing/ });
  const grid = first.closest("ul")!;
  // two across on a phone: the grid's own rule (`.g-tiles` in glass.css)
  expect(grid.classList.contains("g-tiles")).toBe(true);
  const tiles = [...grid.querySelectorAll("a")];
  expect(tiles.map((a) => a.getAttribute("href"))).toEqual(
    CARDS.map((card) => `/exercises/${card.slug}?v=0.4.0`)
  );
  for (const tile of tiles) {
    // on paper, like everything else: the coin is the only thing in the game's colour
    expect(tile.classList.contains("g-panel")).toBe(true);
    expect(tile.getAttribute("style")).toBeNull();
    expect(tile.querySelector("svg")).toBeTruthy();
  }
  // its name and what it trains, in words
  expect(first.textContent).toContain(en.glass.area.attraversamento);
});

test("a game played today wears its tick, the others are ready", async () => {
  world.answers["me/exercise-rounds"] = [
    {
      slug: "cucina",
      id: "r1",
      level: 1,
      stars: 3,
      at: new Date().toISOString(),
      cond: "larga",
      ms: 400,
      right: 8,
      total: 10,
    },
  ];
  renderApp(<GamesPage />);
  const kitchen = await screen.findByRole("link", { name: /The kitchen/ });
  await vi.waitFor(() =>
    expect(kitchen.querySelector("[class*=badge]")).toBeTruthy()
  );
  const crossing = screen.getByRole("link", { name: /The crossing/ });
  expect(crossing.querySelector("[class*=badge]")).toBeNull();
});

test("where the games are not open it says so, and draws no tile", async () => {
  world.features.exercises = false;
  renderApp(<GamesPage />);
  expect(await screen.findByText(en.app.games.closed)).toBeTruthy();
  expect(document.querySelector(".g-tiles")).toBeNull();
});
