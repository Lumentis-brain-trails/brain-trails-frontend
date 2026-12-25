/** The coins: each its own, readable without colour, and none for an unknown game. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { TRAIL } from "@/lib/exercises/trail";
import { Coin, type CoinState, GameScene } from "./Coin";
import { CoinRow } from "./CoinRow";
import { GameTile } from "./GameTile";
import {
  GAMES,
  GAME_SLUGS,
  HUES,
  TRIALS,
  TRIAL_SLUGS,
  hasCoin,
  hueOf,
  isGameSlug,
} from "./games";
import { FUTURE_GAMES } from "@/story";

afterEach(cleanup);

test("the games on the trail and the games with a coin are the same six", () => {
  expect(TRAIL.map((stop) => stop.slug).sort()).toEqual([...GAME_SLUGS].sort());
});

test("one colour per game", () => {
  expect(new Set(GAME_SLUGS.map((s) => GAMES[s].hue)).size).toBe(6);
  expect(hueOf("cucina")).toBe(HUES.violet);
  expect(isGameSlug("something-new")).toBe(false);
  expect(hueOf("something-new")).toBe(HUES.water);
});

test("each of the story's first try-outs has a coin in a colour of its own", () => {
  expect([...TRIAL_SLUGS]).toEqual(FUTURE_GAMES.map((game) => game.slug));
  const hues = [...Object.values(GAMES), ...Object.values(TRIALS)];
  expect(new Set(hues.map((coin) => coin.hue)).size).toBe(12);
  for (const slug of TRIAL_SLUGS) {
    expect(hasCoin(slug) && !isGameSlug(slug)).toBe(true);
    const { container, unmount } = render(<Coin slug={slug} state="locked" />);
    expect(container.querySelector("filter")).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/NaN|Gradient|<[A-Z]/);
    unmount();
  }
});

test("a state is told by its shape and its words, not only by colour", () => {
  const states: CoinState[] = ["ready", "done", "locked", "next"];
  for (const slug of GAME_SLUGS)
    for (const state of states)
      render(<Coin slug={slug} state={state} label={`${slug} ${state}`} />);
  for (const slug of GAME_SLUGS) {
    const marks = states.map((state) => {
      const coin = screen.getByRole("img", { name: `${slug} ${state}` });
      expect(coin.getAttribute("data-state")).toBe(state);
      expect(coin.innerHTML).not.toMatch(/NaN|Gradient/);
      return coin.children.length;
    });
    expect(marks).toEqual([1, 2, 2, 1]);
  }
});

test("no two drawings on a page share an id", () => {
  const { container } = render(
    <CoinRow
      coins={[{ slug: "pranzo" }, { slug: "pranzo" }, { slug: "cucina" }]}
      big={1}
    />
  );
  const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
  expect(ids).toHaveLength(6);
  expect(new Set(ids).size).toBe(6);
});

test("on its page a game's figure is a drawing of its own, never cut with the world", () => {
  for (const slug of GAME_SLUGS) {
    const { container, unmount } = render(<GameScene slug={slug} />);
    const [world, figure] = container.querySelectorAll("svg");
    expect(world.getAttribute("preserveAspectRatio")).toBe("xMidYMax slice");
    expect(world.querySelector("filter")).toBeNull();
    expect(figure.getAttribute("preserveAspectRatio")).toBe("xMidYMax meet");
    expect(figure.querySelector("filter")).toBeTruthy();
    expect(figure.closest(".g-game-figure")).toBeTruthy();
    unmount();
  }
});

test("a tile is one link with the game's name and what it trains", () => {
  render(
    <GameTile slug="cucina" title="The kitchen" note="Memory" href="/x" />
  );
  const link = screen.getByRole("link", { name: "The kitchen Memory" });
  expect(link.getAttribute("href")).toBe("/x");
});

test("a closed tile is no link: a few words to see, the sentence to hear", () => {
  render(
    <GameTile
      slug="binario"
      title="The platform"
      tag="From page 10"
      says="Opens at page 10 of the notebook"
    />
  );
  expect(screen.queryByRole("link")).toBeNull();
  expect(
    document.querySelector("[data-state]")!.getAttribute("data-state")
  ).toBe("locked");
  expect(
    screen.getByText("From page 10").closest("[aria-hidden]")
  ).toBeTruthy();
  expect(
    screen
      .getByText("Opens at page 10 of the notebook")
      .closest("[aria-hidden]")
  ).toBeNull();
});
