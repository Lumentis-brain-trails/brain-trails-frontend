/** The story on the screens around a session: the path, its pages, Today, the games. */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import BuildingPage from "@/app/(app)/path/building/[page]/page";
import NotebooksPage from "@/app/(app)/path/notebooks/page";
import OpenNotebookPage from "@/app/(app)/path/notebook/[number]/page";
import OpeningPage from "@/app/(app)/path/opening/page";
import NotebookPage from "@/app/(app)/path/page/[page]/page";
import GamesPage from "@/app/(app)/exercises/page";
import { Path } from "@/components/path/Path";
import { Today } from "@/components/today/Today";
import { ExercisePlay } from "@/components/training/ExercisePlay";
import { resetStoryClockForTests } from "@/lib/story";
import { resetPinnedWorkspace } from "@/lib/workspace";
import { futureGameAt, storyFor } from "@/story";
import {
  CARDS,
  PROGRAM,
  type World,
  answer,
  answerPage,
  newWorld,
  patientWorld,
  refusal,
  renderApp,
  storyWorld,
} from "@/test/person";
import { leadsTo } from "@/test/leads";

let world: World = newWorld();
const get = vi.fn((path: string) => answer(world, path));
const page = vi.fn((path: string) => answerPage(world, path));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    page: (p: string) => page(p),
    post: vi.fn(async () => ({})),
  },
}));
const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/path",
  useRouter: () => ({ replace, push }),
}));
vi.mock("@/lib/headband", () => ({ useHeadbandHere: () => true }));

const NOW = new Date(2026, 11, 24, 10);
const story = storyFor("frank", "en");
const pages = story.notebooks[0].pages!;
const t = en.story;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetStoryClockForTests();
  world = storyWorld(4, NOW);
  get.mockClear();
  page.mockClear();
  replace.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
  window.localStorage.setItem("bt-welcomed", "1");
  window.localStorage.setItem("bt-story-opened", "1");
  window.localStorage.setItem("bt-map-explained", "1");
  // the drawings are files of the site: none is served here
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

/** A page of the app that takes its address's parts as a promise. */
async function open(node: React.ReactNode) {
  await act(async () => {
    renderApp(<Suspense>{node}</Suspense>);
  });
}
const params = (n: number) => Promise.resolve({ page: String(n) });

describe("the path", () => {
  test("is the valley with today's stretch, the companion walking, and the notebook", async () => {
    renderApp(<Path />);
    const today = `Today: ${pages[4].stretch.from} → ${pages[4].stretch.to}`;
    const map = await screen.findByRole("img", {
      name: `The map of the valley. ${today}`,
    });
    // the one followed walks; nobody has joined yet, so nobody else is on it
    const people = [...map.querySelectorAll(".g-map-person")];
    expect(people.map((one) => one.getAttribute("data-who"))).toEqual([
      "frank",
    ]);
    expect(people[0].hasAttribute("data-walks")).toBe(true);
    // the twelve pages: four in colour, today's, seven in pencil
    const grid = document.querySelector(".g-notebook")!;
    expect(grid.children).toHaveLength(12);
    expect(grid.querySelectorAll('[data-parts="3"]')).toHaveLength(4);
    expect(grid.querySelectorAll("[aria-current]")).toHaveLength(1);
    const read = within(grid as HTMLElement).getAllByRole("link");
    expect(read.map((a) => a.getAttribute("href"))).toEqual([
      "/path/page/1",
      "/path/page/2",
      "/path/page/3",
      "/path/page/4",
    ]);
    // the stages of the path before the story are gone
    expect(screen.queryByText(en.app.path.name[1])).toBeNull();
  });

  test("on a phone one of the two is shown at a time, chosen by the switch", async () => {
    renderApp(<Path />);
    const views = (
      await screen.findByRole("img", { name: /map of the/ })
    ).closest<HTMLElement>(".g-story-views")!;
    expect(views.dataset.shown).toBe("map");
    fireEvent.click(screen.getByRole("radio", { name: t.path.book }));
    expect(views.dataset.shown).toBe("book");
    // the way back from a page of the notebook leads to the notebook again
    cleanup();
    renderApp(<Path />);
    await screen.findByRole("img", { name: /map of the/ });
    expect(
      document.querySelector<HTMLElement>(".g-story-views")!.dataset.shown
    ).toBe("book");
    fireEvent.click(screen.getByRole("radio", { name: t.path.map }));
  });

  test("whoever arrives here first, by a link, reads the story's opening first", async () => {
    window.localStorage.removeItem("bt-story-opened");
    world = storyWorld(0, NOW);
    renderApp(<Path />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/path/opening"));
  });

  test("a friend reached stands at their own door", async () => {
    world = storyWorld(12, NOW);
    renderApp(<Path />);
    const map = await screen.findByRole("img", { name: /map of the/ });
    expect(
      [...map.querySelectorAll("[data-who]")].map((one) =>
        one.getAttribute("data-who")
      )
    ).toEqual(["paolo", "frank"]);
    // the second notebook is not written yet: the walk goes on, and says so
    expect(screen.getByText(story.words.continues)).toBeTruthy();
  });

  test("a page turned today: the next one is said to open tomorrow", async () => {
    world = storyWorld(4, NOW, 0);
    renderApp(<Path />);
    expect(
      (await screen.findAllByText(new RegExp(t.path.waitTomorrow))).length
    ).toBeGreaterThan(0);
  });

  test("where the sessions cannot be read, the path from before the story", async () => {
    world.answers["sessions?mine=true&limit=100&workspace=p"] = refusal(
      404,
      "not_found"
    );
    renderApp(<Path />);
    expect(await screen.findByText(en.app.path.name[1])).toBeTruthy();
  });

  test("a clinic's patient follows it too, by the door their clinic gives", async () => {
    world = patientWorld();
    world.answers["me/sessions?limit=100"] = [];
    renderApp(<Path />);
    expect(await screen.findByRole("img", { name: /map of the/ })).toBeTruthy();
    expect(screen.getByText("Studio Uno")).toBeTruthy();
    expect(page).toHaveBeenCalledWith("me/sessions?limit=100");
  });
});

describe("the notebook's pages", () => {
  test("one in colour is read again: its memory and its question", async () => {
    await open(<NotebookPage params={params(2)} />);
    expect(await screen.findByText(pages[1].memory)).toBeTruthy();
    expect(screen.getByText(pages[1].question)).toBeTruthy();
    expect(
      screen.getByRole("img", { name: `${pages[1].place}, in colour` })
    ).toBeTruthy();
  });

  test("one still in pencil tells nothing early", async () => {
    await open(<NotebookPage params={params(9)} />);
    expect(await screen.findByText(t.page.stillPencil)).toBeTruthy();
    expect(screen.queryByText(pages[8].memory)).toBeNull();
  });

  test("an address that is no page leads back to the path", async () => {
    await open(<NotebookPage params={params(Number.NaN)} />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/path"));
  });

  test("one page is leafed to the next, as far as there is colour", async () => {
    await open(<NotebookPage params={params(1)} />);
    const on = await screen.findByRole("link", { name: "Go to page 2" });
    expect(on.getAttribute("href")).toBe("/path/page/2");
    expect(screen.queryByRole("link", { name: "Go to page 0" })).toBeNull();
    cleanup();
    await open(<NotebookPage params={params(4)} />);
    await screen.findByRole("link", { name: "Go to page 3" });
    // the fifth is today's, still in pencil
    expect(screen.queryByRole("link", { name: "Go to page 5" })).toBeNull();
  });

  test("the diary: a cover for each notebook, and only the one reached opens", async () => {
    renderApp(<NotebooksPage />);
    expect(
      await screen.findByRole("heading", { name: "The diary of Frank's life" })
    ).toBeTruthy();
    const mine = screen.getByRole("link", { name: /You are here/ });
    expect(mine.getAttribute("href")).toBe("/path/notebook/1");
    expect(screen.getAllByText("Still closed")).toHaveLength(7);
    expect(screen.queryByRole("link", { name: /Still closed/ })).toBeNull();
    expect(screen.getByText(t.notebooks.laterText)).toBeTruthy();
    expect(screen.queryByText(story.notebooks[1].outline[0])).toBeNull();
  });

  test("a notebook opens on what it is about and its pages; one to come tells nothing", async () => {
    const number = (n: number) => Promise.resolve({ number: String(n) });
    await open(<OpenNotebookPage params={number(1)} />);
    expect(await screen.findByText(story.notebooks[0].outline[0])).toBeTruthy();
    expect(document.querySelectorAll(".g-notebook-page")).toHaveLength(12);
    leadsTo(push, "Back", "/path/notebooks");
    cleanup();
    await open(<OpenNotebookPage params={number(2)} />);
    expect(await screen.findByText(t.notebooks.laterText)).toBeTruthy();
    expect(screen.queryByText(story.notebooks[1].outline[0])).toBeNull();
    expect(document.querySelector(".g-notebook")).toBeNull();
  });

  test("whoever has no program is led to Today", async () => {
    world = newWorld();
    renderApp(<NotebooksPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
  });
});

describe("Today", () => {
  const start = () => screen.findByRole("link", { name: en.app.today.start });

  test("is a page of the story: its line, where the walk goes, and why", async () => {
    renderApp(<Today />);
    const card = await start();
    expect(card.textContent).toContain(
      `Page 5 · ${pages[4].place}, ${pages[4].year}`
    );
    expect(card.textContent).toContain(
      `${pages[4].stretch.from} → ${pages[4].stretch.to}`
    );
    expect(document.querySelector(".g-balloon")!.textContent).toContain(
      pages[4].hint
    );
    fireEvent.click(screen.getByRole("button", { name: t.today.why }));
    const sheet = screen.getByRole("dialog");
    // the program's games, each with the page's reason or the story's own
    expect(
      within(sheet).getByText(
        pages[4].tasks.find((task) => task.slug === "cucina")!.reason
      )
    ).toBeTruthy();
    expect(within(sheet).getByText(story.tasks.attraversamento)).toBeTruthy();
  });

  test("on a page whose own game is a first try-out, that game is the day's first", async () => {
    world = storyWorld(3, NOW);
    renderApp(<Today />);
    const card = await start();
    const coins = within(card).getAllByRole("img", { hidden: true });
    expect(coins.map((coin) => coin.getAttribute("aria-label"))).toEqual([
      "The right word, the next one",
      "The crossing",
      "The kitchen",
    ]);
    fireEvent.click(screen.getByRole("button", { name: t.today.why }));
    const first = within(screen.getByRole("dialog")).getAllByRole(
      "listitem"
    )[0];
    expect(first.textContent).toContain("The right word");
    expect(first.textContent).toContain(t.today.trial);
    expect(first.textContent).toContain(futureGameAt(4)!.what.en);
    // nothing is "under construction" about a game that can be tried
    expect(screen.queryByText(/is under construction/)).toBeNull();
  });

  test("after the day's page, says when the next one opens, with the page in colour", async () => {
    world = storyWorld(5, NOW, 0);
    world.answers["me/program"] = {
      ...PROGRAM,
      organisation: null,
      trained_today: true,
    };
    renderApp(<Today />);
    expect(await screen.findByText(t.path.waitTomorrow)).toBeTruthy();
    expect(
      screen.getByRole("img", { name: `${pages[4].place}, in colour` })
    ).toBeTruthy();
    // and it opens from here, to be read again
    expect(
      screen.getByRole("link", { name: t.today.open }).getAttribute("href")
    ).toBe("/path/page/5");
  });

  test("a week or more away: the brambles, said kindly", async () => {
    world = storyWorld(3, NOW, 9);
    renderApp(<Today />);
    await start();
    expect(document.querySelector(".g-balloon")!.textContent).toContain(
      story.words.brambles
    );
  });

  test("the first time, the opening comes before it, once on a browser", async () => {
    window.localStorage.removeItem("bt-story-opened");
    renderApp(<Today />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/path/opening"));
    cleanup();
    renderApp(<OpeningPage />);
    // already four pages in: said, and the button says so too
    expect(await screen.findByText(t.opening.already)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.opening.goOn }));
    expect(window.localStorage.getItem("bt-story-opened")).toBe("1");
    expect(replace).toHaveBeenLastCalledWith("/today");
  });

  test("Free keeps its day, with one quiet line and no opening", async () => {
    window.localStorage.removeItem("bt-story-opened");
    world = newWorld();
    renderApp(<Today />);
    expect(
      await screen.findByText(t.today.withProgram.replace("{name}", "Frank"))
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(page).not.toHaveBeenCalled();
  });
});

describe("the games", () => {
  /** The tiles as they stand, by name; a closed one is no link. */
  const tiles = () =>
    [...document.querySelectorAll(".g-tiles > li")].map((tile) => ({
      name: tile.querySelector(".g-body")!.textContent,
      href: tile.querySelector("a")?.getAttribute("href") ?? null,
      coin: tile.querySelector("[data-state]")!.getAttribute("data-state"),
    }));

  test("stand in the order the pages open them, the try-outs among the others", async () => {
    renderApp(<GamesPage />);
    // at page 5: the lunch, the assembly and the try-outs of the pages to come are closed
    const closed = await screen.findByText("Opens at page 8 of the notebook");
    expect(closed.classList.contains("sr-only")).toBe(true);
    // what is seen is short, and not said twice
    expect(screen.getByText("From page 8").getAttribute("aria-hidden")).toBe(
      "true"
    );
    const all = tiles();
    expect(all.map((tile) => tile.name)).toEqual([
      "The crossing",
      "The market stall",
      "The kitchen",
      "The station clock",
      "The right word",
      "The roundabout",
      "Remember to…",
      "Lunch",
      "Assembly",
      "The platform",
      "The feast in the square",
      "The other door",
    ]);
    expect(
      all.filter((tile) => tile.href === null).map((tile) => tile.name)
    ).toEqual(all.slice(6).map((tile) => tile.name));
    expect(all.map((tile) => tile.coin === "locked")).toEqual(
      all.map((tile) => tile.href === null)
    );
    // an open try-out says what it is, and leads to its own page
    expect(
      screen
        .getAllByRole("link", { name: new RegExp(t.games.prototype) })
        .map((a) => a.getAttribute("href"))
    ).toEqual(["/path/building/1", "/path/building/4"]);
  });

  test("what today's session asks for is never closed", async () => {
    const slot = PROGRAM.today.slots[0];
    world.answers["me/program"] = {
      ...PROGRAM,
      organisation: null,
      today: { ...PROGRAM.today, slots: [{ ...slot, exercise: "montaggio" }] },
    };
    renderApp(<GamesPage />);
    expect(await screen.findByRole("link", { name: /Assembly/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Lunch/ })).toBeNull();
  });

  test("a game already played is open whatever the page", async () => {
    world.answers["me/exercise-rounds"] = [
      { slug: "pranzo", id: "1", at: "2026-12-01T10:00:00Z" },
    ];
    renderApp(<GamesPage />);
    expect(
      await screen.findByText("Opens at page 9 of the notebook")
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: /Lunch/ })).toBeTruthy();
  });

  test("without a story every game is open and none is announced", async () => {
    world = newWorld();
    renderApp(<GamesPage />);
    expect(await screen.findAllByRole("link")).toHaveLength(CARDS.length);
  });

  test("one still being built has a calm page and the way back", async () => {
    await open(<BuildingPage params={params(4)} />);
    expect(await screen.findByText("The right word")).toBeTruthy();
    // it has a try-out: the page says so and offers it, and the way back is still there
    expect(screen.getByText(t.games.prototype)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.games.try })).toBeTruthy();
    leadsTo(push, "Back", "/exercises");
  });

  test("a game's place in the story is said before it starts", async () => {
    world.answers["exercises/cucina"] = CARDS.find((c) => c.slug === "cucina");
    renderApp(<ExercisePlay slug="cucina" backHref="/exercises" />);
    await waitFor(() => expect(page).toHaveBeenCalled());
    const button = await screen.findByRole("button", {
      name: en.training.play.start,
    });
    await act(async () => undefined);
    fireEvent.click(button);
    expect(await screen.findByText(story.tasks.cucina)).toBeTruthy();
    expect(screen.getByText(/^Its place in the valley/)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.games.begin })).toBeTruthy();
  });
});
