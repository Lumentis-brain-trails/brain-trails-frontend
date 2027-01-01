/**
 * The story's thread through a session: why each game is on the walk, the page that
 * takes its colour, the page told at the end, a notebook's last page, and the game still
 * being built. The session itself is in `TodaySession.test.tsx`.
 */
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { resetStoryClockForTests } from "@/lib/story";
import { resetPinnedWorkspace } from "@/lib/workspace";
import { storyFor } from "@/story";
import {
  PROGRAM,
  type World,
  answer,
  answerPage,
  newWorld,
  renderApp,
  storyWorld,
} from "@/test/person";
import { TodaySession } from "./TodaySession";

let world: World = newWorld();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => answer(world, p),
    page: (p: string) => answerPage(world, p),
    post: (p: string, body?: unknown) => post(p, body),
    put: vi.fn(async () => ({})),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
interface Ctx {
  stepId: string;
  onComplete: (result: {
    stepId: string;
    taskKind: string;
    summary: Record<string, unknown>;
  }) => void;
}
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: {
    Renderer: ({ stepId, onComplete }: Ctx) => (
      <button
        type="button"
        onClick={() =>
          onComplete({ stepId, taskKind: "exercise", summary: { level: 3 } })
        }
      >
        end of game
      </button>
    ),
  },
}));

const NOW = new Date(2026, 11, 24, 10);
const story = storyFor("frank", "en");
const book = story.notebooks[0];
const s = en.training.session;
const t = en.story;
const GAMES = ["cucina", "banco-del-mercato", "attraversamento"];
const step = (slug: string, i: number) => ({
  id: String(i),
  kind: "exercise",
  label: slug,
  phase: String(i),
  config: { exercise: `${slug}@0.4.0`, round_s: 120, level: 2 },
  block: {
    block_id: String(i),
    node_path: String(i),
    iteration: null,
    condition: "core",
  },
});

/** The person `pages` pages in, with today's three games. */
function at(pages: number) {
  world = storyWorld(pages, NOW);
  const slots = GAMES.map((exercise) => ({
    ...PROGRAM.today.slots[0],
    exercise,
    title: { en: exercise },
  }));
  world.answers["me/program"] = {
    ...PROGRAM,
    organisation: null,
    today: { index: 0, minutes: 9, slots },
  };
  post.mockImplementation(async (path: string) =>
    /start/.test(path)
      ? {
          id: "s1",
          capture: "upload",
          recording_id: null,
          seed: 1,
          upload: null,
          today: { index: 0, minutes: 9, slots },
          resolved_plan: {
            id: "p",
            version: 1,
            title: "s",
            startMarker: "a",
            endMarker: "b",
            steps: GAMES.map(step),
          },
        }
      : {}
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetStoryClockForTests();
  resetPinnedWorkspace();
  window.localStorage.clear();
  post.mockReset();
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

const press = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
const parts = () =>
  document.querySelector<HTMLElement>(".g-page")?.dataset.parts;

test("each game opens with its reason, the page takes its colour, and is told at the end", async () => {
  at(1); // the second page: the market
  const page = book.pages![1];
  const reason = (slug: string) =>
    page.tasks.find((task) => task.slug === slug)!.reason;
  renderApp(<TodaySession backHref="/today" />);
  expect(await screen.findByText(reason("cucina"))).toBeTruthy();
  expect(parts()).toBe("0");
  await press(s.go);
  await press("end of game");
  expect(await screen.findByText(reason("banco-del-mercato"))).toBeTruthy();
  expect(parts()).toBe("1");
  // the page and its reason stand where the trail's sentence would
  expect(document.querySelector("[data-trail-note]")).toBeNull();
  await press(s.next);
  await press("end of game");
  expect(await screen.findByText(reason("attraversamento"))).toBeTruthy();
  expect(parts()).toBe("2");
  await press(s.next);
  await press("end of game");
  // the page whole, the memory, the question, and then the session's own ending
  expect(await screen.findByText(t.session.coloured)).toBeTruthy();
  expect(parts()).toBe("3");
  await press(t.session.continue);
  expect(await screen.findByText(page.memory)).toBeTruthy();
  await press(t.session.continue);
  expect(await screen.findByText(page.question)).toBeTruthy();
  await press(t.session.continue);
  expect(await screen.findByText(s.doneTitle)).toBeTruthy();
});

test("the game still being built has its place before the games and is passed by hand", async () => {
  at(3); // the fourth page: the school, "The right word"
  renderApp(<TodaySession backHref="/today" />);
  expect(await screen.findByText("The right word")).toBeTruthy();
  // it has a try-out, offered and never pressed on the person
  expect(screen.getByText(t.games.prototype)).toBeTruthy();
  expect(screen.getByRole("button", { name: t.games.try })).toBeTruthy();
  // nothing was started for it
  expect(post).not.toHaveBeenCalled();
  await press(t.games.skip);
  expect(await screen.findByRole("button", { name: s.go })).toBeTruthy();
});

test("tried first, it stands before the day's games as on Today, done", async () => {
  at(3);
  renderApp(<TodaySession backHref="/today" />);
  await press(t.games.try);
  await press("end of game");
  await screen.findByRole("button", { name: s.go });
  const coins = [...document.querySelectorAll(".g-row-coin [data-state]")];
  expect(coins.map((coin) => coin.getAttribute("data-state"))).toEqual([
    "done",
    "next",
    "ready",
    "ready",
  ]);
  expect(coins[0].getAttribute("aria-label")).toContain("The right word");
  // nothing of it is sent: no game was played
  expect(post).not.toHaveBeenCalled();
});

test("a first try-out a page opens is news at the end, by its name", async () => {
  at(8); // the ninth page: the platform is the tenth's
  renderApp(<TodaySession backHref="/today" />);
  await press(s.go);
  for (let game = 0; game < 3; game += 1) {
    if (game > 0) await press(s.next);
    await press("end of game");
  }
  for (let screen_ = 0; screen_ < 3; screen_ += 1)
    await press(t.session.continue);
  expect(
    await screen.findByText("The platform is now among your games.")
  ).toBeTruthy();
});

test("the twelfth page: the thanks, the letter, who joins and what opens", async () => {
  at(11);
  renderApp(<TodaySession backHref="/today" />);
  await press(t.games.skip);
  await press(s.go);
  for (let game = 0; game < 3; game += 1) {
    if (game > 0) await press(s.next);
    await press("end of game");
  }
  for (let screen_ = 0; screen_ < 3; screen_ += 1)
    await press(t.session.continue);
  expect(await screen.findByText(t.session.finished)).toBeTruthy();
  // nobody's name is known: no gap and no placeholder is left in the sentence
  expect(document.body.textContent).not.toContain("{name}");
  await press(t.session.continue);
  expect(await screen.findByText("A letter from Marta")).toBeTruthy();
  expect(screen.getByText(book.ending!.letter.text)).toBeTruthy();
  await press(t.session.continue);
  expect(await screen.findByText("Paolo joins the story")).toBeTruthy();
  expect(screen.getByText(/^A new notebook opens/)).toBeTruthy();
  expect(screen.getByText(/^A new trail appears/)).toBeTruthy();
  await press(t.session.continue);
  expect(await screen.findByText(s.doneTitle)).toBeTruthy();
});

test("a session stopped between two games tells none of the page", async () => {
  at(1);
  renderApp(<TodaySession backHref="/today" />);
  await screen.findByText(
    book.pages![1].tasks.find((x) => x.slug === "cucina")!.reason
  );
  await press(s.go);
  await press("end of game");
  await press(s.stop);
  expect(await screen.findByText(s.enoughTitle)).toBeTruthy();
  expect(screen.queryByText(t.session.coloured)).toBeNull();
});

test("the monthly round is no walk", async () => {
  at(1);
  renderApp(<TodaySession backHref="/progress" mode="check" />);
  await screen.findByText(s.checkTitle);
  await waitFor(() => expect(document.querySelector(".g-page")).toBeNull());
});
