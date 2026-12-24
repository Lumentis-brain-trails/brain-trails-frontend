/** The path: today's session at its head, the week, and the stages as rows. */
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { PROGRAM, answer, newWorld, renderApp } from "@/test/person";
import { resetPinnedWorkspace } from "@/lib/workspace";
import { Path } from "./Path";

let world = newWorld();
const get = vi.fn((path: string) => answer(world, path));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p), post: vi.fn(async () => ({})) },
}));
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/path",
  useRouter: () => ({ replace, push: vi.fn() }),
}));

const t = en.app.path;
const round = (slug: string) => ({
  slug,
  id: `${slug}-1`,
  level: 1,
  stars: 3,
  at: "2026-12-20T10:00:00Z",
  cond: "larga",
  ms: 400,
  right: 8,
  total: 10,
});

beforeEach(() => {
  world = newWorld();
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  get.mockClear();
  replace.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
});
afterEach(cleanup);

test("today's session stands at the head of the path, as the same card, and starts from there", async () => {
  renderApp(<Path />);
  const start = await screen.findByRole("link", { name: en.app.today.start });
  expect(start.getAttribute("href")).toBe("/today/session");
  expect(start.classList.contains("g-session-go")).toBe(true);
  expect(within(start).getByText(en.app.today.session)).toBeTruthy();
  expect(within(start).getByText("9 minutes")).toBeTruthy();
  // what it holds is said to whoever listens
  expect(
    document.getElementById(start.getAttribute("aria-describedby")!)
      ?.textContent
  ).toBe("Today's session, 9 minutes, The crossing, The kitchen");
  // before the week and the stages: it is the next step
  const week = await screen.findByText("Week 2 of 8");
  const stages = (await screen.findByText(t.name[1])).closest("ol")!;
  for (const later of [week, stages])
    expect(
      start.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  // without the names under the coins here: the stages below need the room
  expect(start.textContent).not.toContain("The crossing · The kitchen");
});

test("the stages are rows in one panel: where I have been, where I am, what comes next", async () => {
  world.answers["me/exercise-rounds"] = [
    round("attraversamento"),
    round("rotonda-amici"),
  ];
  renderApp(<Path />);
  const here = await screen.findByText(`Stage 2 · ${t.state.here}`);
  const panel = here.closest("ol")!;
  expect(panel.classList.contains("g-panel")).toBe(true);
  const rows = [...panel.children] as HTMLElement[];
  expect(rows).toHaveLength(5);
  expect(rows.map((row) => row.querySelector("h2")?.textContent)).toEqual(
    Object.values(t.name)
  );
  expect(rows.map((row) => row.querySelector("p")?.textContent)).toEqual([
    `Stage 1 · ${t.state.done}`,
    `Stage 2 · ${t.state.here}`,
    `Stage 3 · ${t.state.next}`,
    `Stage 4 · ${t.state.later}`,
    `Stage 5 · ${t.state.later}`,
  ]);
  // where I am is told to a screen reader, and a stage behind me wears a tick
  expect(rows.map((row) => row.getAttribute("aria-current"))).toEqual([
    null,
    "step",
    null,
    null,
    null,
  ]);
  expect(rows[0].querySelector("p svg")).toBeTruthy();
  expect(rows[2].querySelector("p svg")).toBeNull();
  // every game of every stage can be played from here: none is closed
  const games = within(panel).getAllByRole("link");
  expect(games.map((a) => a.getAttribute("href"))).toEqual([
    "/exercises/attraversamento?v=0.4.0",
    "/exercises/rotonda-amici?v=0.4.0",
    "/exercises/banco-del-mercato?v=0.4.0",
    "/exercises/cucina?v=0.4.0",
    "/exercises/pranzo?v=0.4.0",
    "/exercises/montaggio?v=0.4.0",
  ]);
  expect(
    within(rows[0]).getByRole("img", { name: "The crossing, done" })
  ).toBeTruthy();
});

test("the week and its rhythm are one line; what the clinic asks is said once, under the title", async () => {
  world.answers["me/program"] = {
    ...PROGRAM,
    targets: { sessions_per_week: 3 },
  };
  renderApp(<Path />);
  const week = await screen.findByText("Week 2 of 8");
  const where = week.closest("section")!;
  expect(within(where).getByText("1 of 3 sessions")).toBeTruthy();
  // the sentence says whose path it is and what they ask for: on the sky, under the
  // title, in place of the page's own line and of the clinic's name above it
  const asked = screen.getByText("Studio Uno suggests three times a week.");
  const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
  expect(header.contains(asked)).toBe(true);
  expect(where.contains(asked)).toBe(false);
  expect(screen.queryByText(t.intro)).toBeNull();
  expect(screen.queryByText("Studio Uno")).toBeNull();
  // the week's panel is its one line, and the page stands closer on a phone
  expect(where.querySelectorAll("p")).toHaveLength(0);
  expect(screen.getByRole("main").classList.contains("g-fit")).toBe(true);
});

test("a clinic that asks for no rhythm is named above the title, over the page's own line", async () => {
  world.answers["me/program"] = PROGRAM;
  renderApp(<Path />);
  await screen.findByText("Week 2 of 8");
  const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
  expect(within(header).getByText("Studio Uno")).toBeTruthy();
  expect(within(header).getByText(t.intro)).toBeTruthy();
  expect(screen.queryByText(/suggests/)).toBeNull();
});

test("a day already done has no session to start on the path", async () => {
  world.answers["me/program"] = { ...PROGRAM, trained_today: true };
  renderApp(<Path />);
  expect(await screen.findByText("Week 2 of 8")).toBeTruthy();
  expect(screen.queryByRole("link", { name: en.app.today.start })).toBeNull();
});

test("Free has no path: its address leads to Today", async () => {
  world.tier = "free";
  delete world.answers["me/program"];
  renderApp(<Path />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
  expect(screen.queryByText(t.title)).toBeNull();
});
