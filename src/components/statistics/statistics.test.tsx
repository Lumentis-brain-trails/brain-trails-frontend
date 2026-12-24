/** The person's statistics: who is shown the way, a window, a session opened. */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import SessionPage from "@/app/(app)/account/sessions/[id]/page";
import SessionsPage from "@/app/(app)/account/sessions/page";
import StatisticsPage from "@/app/(app)/account/statistics/page";
import ProgressPage from "@/app/(app)/progress/page";
import { Me } from "@/components/me/Me";
import type { SessionDetail, StatPoint, Statistics } from "@/lib/statistics";
import { resetPinnedWorkspace } from "@/lib/workspace";
import {
  type World,
  answer,
  newWorld,
  patientWorld,
  refusal,
  renderApp,
  storyWorld,
} from "@/test/person";

let world: World = newWorld();
const get = vi.fn((path: string) => answer(world, path));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p), post: vi.fn(async () => ({})) },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/account",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
}));

const s = en.statistics;
const point = (day: number, level: number, stars: number): StatPoint => ({
  at: `2026-12-${day}T09:00:00Z`,
  value: 300,
  level,
  stars,
  right: 8,
  total: 10,
  solo: false,
  session_id: "s1",
});
const game = (exercise: string, points: StatPoint[]) => ({
  exercise,
  area: "attention",
  key: `game.${exercise}.threshold`,
  unit: null,
  direction: "lower" as const,
  level: 2,
  rounds: points.length,
  points,
  first: null,
  last: null,
  best: null,
});
const MONTH: Statistics = {
  window: "month",
  since: "2026-11-24T00:00:00Z",
  until: "2026-12-24T00:00:00Z",
  days_played: 11,
  sessions: 9,
  rounds: 30,
  minutes: 84,
  games: [
    game("cucina", [point(10, 1, 4), point(14, 2, 3), point(18, 2, 1)]),
    game("attraversamento", [point(18, 3, 2)]),
    game("pranzo", []),
  ],
};
const SESSION: SessionDetail = {
  id: "s1",
  started_at: "2026-12-18T09:00:00Z",
  ended_at: "2026-12-18T09:09:00Z",
  status: "done",
  minutes: 9,
  headband: false,
  games: [
    {
      exercise: "attraversamento",
      version: "0.4.0",
      area: "attention",
      key: "game.attraversamento.view_time_ms",
      unit: "ms",
      direction: "lower",
      level: 3,
      stars: 4,
      right: 9,
      total: 12,
      value: 338,
      previous: 300,
      best: false,
    },
    {
      exercise: "cucina",
      version: "0.4.0",
      area: "memory",
      key: "game.cucina.objects_held",
      unit: null,
      direction: "higher",
      level: 2,
      stars: null,
      right: null,
      total: null,
      value: 3.5,
      previous: 3,
      best: true,
    },
  ],
};
const TIER = refusal(403, "tier_required");
const WINDOW = "me/statistics?window=month";

beforeEach(() => {
  world = storyWorld(0, new Date());
  world.answers[WINDOW] = MONTH;
  get.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
});
afterEach(cleanup);

test("a window: its totals, then a line for each game that was played", async () => {
  renderApp(<StatisticsPage />);
  expect(await screen.findByText(s.how)).toBeTruthy();
  expect(
    screen.getByText(
      "In the last month: 11 days played, 9 sessions, 84 minutes."
    )
  ).toBeTruthy();
  const charts = screen.getAllByRole("img", { name: /line from|one point/ });
  // the game not played is not drawn; one round alone is a dot and no line
  expect(charts).toHaveLength(2);
  expect(charts[0].querySelector("[data-line]")).toBeTruthy();
  expect(charts[1].querySelector("[data-line]")).toBeNull();
  expect(charts[1].querySelector("[data-dot]")).toBeTruthy();
  // where they are now, and the highest only because it is above it
  expect(screen.getByText("Now: level 2, 1 star out of 5")).toBeTruthy();
  expect(screen.getAllByText(/^Your highest/)).toHaveLength(1);
});

test("another window is asked for, and a quiet one is said kindly, without noughts", async () => {
  world.answers["me/statistics?window=week"] = {
    ...MONTH,
    window: "week",
    days_played: 0,
    sessions: 0,
    rounds: 0,
    minutes: 0,
    games: [],
  };
  renderApp(<StatisticsPage />);
  await screen.findByText(s.how);
  fireEvent.click(screen.getByRole("radio", { name: s.window.week }));
  expect(await screen.findByText(s.none.week)).toBeTruthy();
  expect(document.querySelector("main")!.textContent).not.toMatch(/\b0\b/);
});

test("Free is told what it is, with one quiet way to the plan and no number", async () => {
  world = newWorld();
  world.answers[WINDOW] = TIER;
  renderApp(<StatisticsPage />);
  expect(await screen.findByText(s.pro.title)).toBeTruthy();
  expect(
    screen.getByRole("link", { name: en.app.me.plan.row }).getAttribute("href")
  ).toBe("/account/plan");
  expect(screen.queryByRole("radio")).toBeNull();
});

test("the ways there: open to Pro, named to Free, absent on an older backend and for a patient refused", async () => {
  const row = () => screen.queryByRole("link", { name: new RegExp(s.row) });
  renderApp(<Me />);
  await waitFor(() => expect(row()).toBeTruthy());
  expect(row()!.textContent).not.toContain(s.withPro);
  cleanup();

  world = newWorld();
  world.answers[WINDOW] = TIER;
  renderApp(<Me />);
  await waitFor(() => expect(row()?.textContent).toContain(s.withPro));
  cleanup();

  for (const refused of [refusal(404, "not_found"), TIER]) {
    world = patientWorld();
    world.answers[WINDOW] = refused;
    renderApp(<Me />);
    await screen.findByRole("link", { name: en.app.me.sessions.row });
    await waitFor(() => expect(get).toHaveBeenCalledWith(WINDOW));
    await act(async () => undefined);
    expect(row()).toBeNull();
    cleanup();
  }
});

test("how it is going leads there too, only where they are open", async () => {
  world.answers["me/progress"] = { areas: [], check: { due: false } };
  renderApp(<ProgressPage />);
  expect(
    (await screen.findByRole("link", { name: s.row })).getAttribute("href")
  ).toBe("/account/statistics");
});

test("a day's sessions open one by one, by their hour", async () => {
  world.answers["sessions?mine=true&limit=30&workspace=p"] = [
    {
      id: "s1",
      status: "done",
      started_at: SESSION.started_at,
      block_scores: [{ exercise: "cucina@0.4.0" }],
    },
  ];
  renderApp(<SessionsPage />);
  const open = await screen.findByRole("link", { name: /^Session at/ });
  expect(open.getAttribute("href")).toBe("/account/sessions/s1");
  cleanup();
  world.answers[WINDOW] = refusal(404, "not_found");
  renderApp(<SessionsPage />);
  expect(await screen.findByText("The kitchen")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /^Session at/ })).toBeNull();
});

test("a session opened: each game in words with its unit, and only good news beside it", async () => {
  world.answers["me/sessions/s1"] = SESSION;
  await act(async () => {
    renderApp(
      <Suspense>
        <SessionPage params={Promise.resolve({ id: "s1" })} />
      </Suspense>
    );
  });
  const value = await screen.findByText(
    "How long the scene stayed visible: 338 milliseconds"
  );
  const crossing = value.closest("section")!;
  expect(within(crossing).getByText("Level 3")).toBeTruthy();
  expect(
    within(crossing).getByRole("img", { name: "4 stars out of 5" })
  ).toBeTruthy();
  expect(within(crossing).getByText("9 right answers out of 12")).toBeTruthy();
  // longer than last time: the value stands alone, nothing is said against it
  expect(crossing.textContent).not.toMatch(/last time|best/i);
  const kitchen = screen
    .getByText("Objects kept in mind: 3.5")
    .closest("section")!;
  expect(within(kitchen).getByText(s.session.compare.best)).toBeTruthy();
  expect(within(kitchen).queryByRole("img", { name: /stars/ })).toBeNull();
});
