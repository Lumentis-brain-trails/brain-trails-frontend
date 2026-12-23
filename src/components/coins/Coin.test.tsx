/** The six coins: each its own, readable without colour, and none for an unknown game. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { TRAIL } from "@/lib/exercises/trail";
import { Coin, type CoinState } from "./Coin";
import { CoinRow } from "./CoinRow";
import { GameTile } from "./GameTile";
import { GAMES, GAME_SLUGS, HUES, hueOf, isGameSlug } from "./games";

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

test("a tile is one link with the game's name and what it trains", () => {
  render(
    <GameTile slug="cucina" title="The kitchen" note="Memory" href="/x" />
  );
  const link = screen.getByRole("link", { name: "The kitchen Memory" });
  expect(link.getAttribute("href")).toBe("/x");
});
