/**
 * A game still to be made that has a prototype, and the story as told by somebody
 * other than Frank: what the screens show of both.
 */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import BuildingPage from "@/app/(app)/path/building/[page]/page";
import OpeningPage from "@/app/(app)/path/opening/page";
import { Path } from "@/components/path/Path";
import { resetStoryClockForTests } from "@/lib/story";
import { resetPinnedWorkspace } from "@/lib/workspace";
import {
  type World,
  answer,
  answerPage,
  newWorld,
  renderApp,
  storyWorld,
} from "@/test/person";

vi.mock("@/prototypes/games.json", () => ({
  default: {
    orologio: {
      version: "0.1.0",
      manifest: {
        difficulty: { min: 1, max: 1, start: 1 },
        trial_events: [{ type: "round_result" }],
        round: { min_s: 30, max_s: 180 },
      },
    },
  },
}));

let world: World = newWorld();
const get = vi.fn((path: string) => answer(world, path));
const page = vi.fn((path: string) => answerPage(world, path));
const post = vi.fn(async () => ({}));
const put = vi.fn(async () => ({}));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    page: (p: string) => page(p),
    post: (...args: unknown[]) => post(...(args as [])),
    put: (...args: unknown[]) => put(...(args as [])),
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/path",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const NOW = new Date(2026, 11, 24, 10);
const t = en.story;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetStoryClockForTests();
  world = storyWorld(4, NOW);
  get.mockClear();
  page.mockClear();
  post.mockClear();
  put.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
  window.localStorage.setItem("bt-welcomed", "1");
  window.localStorage.setItem("bt-story-opened", "1");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("<svg></svg>"))
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(node: React.ReactNode) {
  await act(async () => {
    renderApp(<Suspense>{node}</Suspense>);
  });
}
const params = (n: number) => Promise.resolve({ page: String(n) });

test("a game with a prototype says so and offers it; one without stays under construction", async () => {
  await open(<BuildingPage params={params(1)} />);
  expect(await screen.findByText(t.games.prototype)).toBeTruthy();
  expect(screen.getByText(t.games.prototypeText)).toBeTruthy();
  expect(screen.queryByText(t.games.building)).toBeNull();
  expect(screen.getByRole("button", { name: t.games.try })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: t.games.skip })).toBeNull();
  cleanup();
  await open(<BuildingPage params={params(4)} />);
  expect(await screen.findByText(t.games.building)).toBeTruthy();
  expect(screen.queryByRole("button", { name: t.games.try })).toBeNull();
});

test("a prototype is played from a page of this site, and nothing of it is asked or kept", async () => {
  await open(<BuildingPage params={params(1)} />);
  fireEvent.click(await screen.findByRole("button", { name: t.games.try }));
  const frame = await waitFor(() => {
    const found = document.querySelector("iframe");
    if (!found) throw new Error("no frame yet");
    return found;
  });
  expect(frame.getAttribute("src")).toBe(
    `${window.location.origin}/prototypes/orologio/index.html`
  );
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  const asked = get.mock.calls.map(([path]) => path);
  expect(asked.filter((path) => path.startsWith("exercises/orologio"))).toEqual(
    []
  );
  // the story reads the person's rounds; the game's own are never asked for
  expect(asked).not.toContain("me/exercise-rounds/orologio");
  expect(post).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

test("followed by Laura, the story is hers: she walks, and her house at first light opens it", async () => {
  world.me = { ...world.me, companion: "laura" };
  renderApp(<Path />);
  const map = await screen.findByRole("img", {
    name: /^The map of the valley/,
  });
  const people = [...map.querySelectorAll(".g-map-person")];
  expect(people.map((one) => one.getAttribute("data-who"))).toEqual(["laura"]);
  cleanup();
  await open(<OpeningPage />);
  // the house on the terrace is the place where every story starts, whoever lives in it
  const house = await screen.findByRole("img", { name: t.opening.picture });
  expect(house.getAttribute("src")).toBe("/art/story/valley/frank-home.svg");
});

test("once the fourth notebook is walked, Frank stands at the door that was Laura's", async () => {
  world = storyWorld(48, NOW);
  world.me = { ...world.me, companion: "laura" };
  renderApp(<Path />);
  const map = await screen.findByRole("img", {
    name: /^The map of the valley/,
  });
  const people = [...map.querySelectorAll(".g-map-person")].map((one) =>
    one.getAttribute("data-who")
  );
  expect(people).toContain("frank");
  expect(people.filter((who) => who === "laura")).toHaveLength(1);
});
