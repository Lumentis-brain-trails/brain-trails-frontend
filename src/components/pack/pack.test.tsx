/** The backpack where it is met: beside Today's bell, on how it is going, on its page. */
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import BackpackPage from "@/app/(app)/progress/backpack/page";
import ProgressPage from "@/app/(app)/progress/page";
import { Today } from "@/components/today/Today";
import { resetStoryClockForTests } from "@/lib/story";
import { type PackSent, packedFrom } from "@/lib/streak";
import { resetPinnedWorkspace } from "@/lib/workspace";
import {
  type World,
  answer,
  answerPage,
  newWorld,
  renderApp,
  storyWorld,
} from "@/test/person";

let world: World = newWorld();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => answer(world, p),
    page: (p: string) => answerPage(world, p),
    post: vi.fn(async () => ({})),
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/today",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/lib/headband", () => ({ useHeadbandHere: () => true }));

const NOW = new Date(2026, 11, 24, 10);
/** The pack after `run` days in a row, the last of them `away` days before today. */
const after = (run: number, away: number): PackSent =>
  packedFrom(
    Array.from({ length: run }, (_, i) =>
      new Date(Date.UTC(2026, 11, 24 - away - i)).toISOString().slice(0, 10)
    ),
    "2026-12-24"
  );
const send = (pack?: PackSent | null) => {
  world.answers["me/progress"] = {
    areas: [],
    check: { due: false, minutes: 5 },
    picture: { month: { today: "2026-12-24", days: [] }, games: [], pack },
  };
};
const pill = () =>
  document.querySelector<HTMLAnchorElement>(".g-today-head a.g-pack-pill");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetStoryClockForTests();
  resetPinnedWorkspace();
  world = storyWorld(2, NOW);
  window.localStorage.clear();
  window.localStorage.setItem("bt-welcomed", "1");
  window.localStorage.setItem("bt-story-opened", "1");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("beside the bell: the pack with its days, in colour once today was played", async () => {
  send(after(7, 0));
  renderApp(<Today />);
  await screen.findByRole("link", { name: "7 days on the trail" });
  expect(pill()!.getAttribute("href")).toBe("/progress/backpack");
  expect(pill()!.querySelector("svg")!.dataset).toMatchObject({
    pack: "4",
    state: "full",
  });
  cleanup();
  send(after(7, 1));
  renderApp(<Today />);
  await screen.findByRole("link", {
    name: "7 days on the trail, before today",
  });
  expect(pill()!.querySelector("svg")!.dataset.state).toBe("outline");
});

test("nothing at all without a pack: none sent, or an empty one", async () => {
  for (const pack of [undefined, null, after(1, 13)]) {
    send(pack);
    renderApp(<Today />);
    await screen.findByRole("link", { name: en.app.today.start });
    expect(pill()).toBeNull();
    cleanup();
  }
});

test("on how it is going: the days and what comes next, or what waits at home", async () => {
  send(after(5, 0));
  renderApp(<ProgressPage />);
  const line = await screen.findByRole("link", { name: /5 days on the trail/ });
  expect(line.textContent).toContain("A day pack. At 7 days a lamp");
  cleanup();
  // three days away: a level went, and it is said kindly
  send(after(7, 4));
  renderApp(<ProgressPage />);
  const away = await screen.findByRole("link", { name: /waiting at home/ });
  expect(away.textContent).toContain(en.backpack.away.back);
  cleanup();
  // empty now, and there was one: what a game today begins
  send(after(7, 14));
  renderApp(<ProgressPage />);
  expect(
    await screen.findByRole("link", { name: en.backpack.again })
  ).toBeTruthy();
});

test("its page: the pack, what is in it, and every pack there is", async () => {
  send(after(10, 0));
  renderApp(<BackpackPage />);
  expect(
    await screen.findByRole("heading", { name: "A hiking pack" })
  ).toBeTruthy();
  const inside = screen
    .getByRole("heading", { name: en.backpack.pack.inside })
    .closest("section")!;
  expect(within(inside).getAllByRole("listitem")).toHaveLength(3);
  const steps = [...document.querySelectorAll<HTMLElement>(".g-pack-step")];
  expect(steps.map((step) => step.dataset.how)).toEqual([
    "reached",
    "reached",
    "reached",
    "reached",
    "now",
    "coming",
    "coming",
    "coming",
  ]);
  expect(screen.getByText(/Every 2 days away/)).toBeTruthy();
});

test("its page after days away: what waits at home, and the best so far marked", async () => {
  send(after(10, 5));
  renderApp(<BackpackPage />);
  expect(await screen.findByText(/waiting at home/)).toBeTruthy();
  expect(document.querySelectorAll('[data-how="best"]')).toHaveLength(1);
  expect(screen.getByText(en.backpack.pack.bestSign)).toBeTruthy();
});

test("its page before the first pack: what a game today packs", async () => {
  send(packedFrom([], "2026-12-24"));
  renderApp(<BackpackPage />);
  expect(await screen.findByText(en.backpack.pack.first)).toBeTruthy();
  expect(document.querySelector("[data-scene-pack]")).toBeNull();
});
