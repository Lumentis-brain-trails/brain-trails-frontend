/** "Your sessions": every day played, from the sessions and the rounds kept. */
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../../messages/en.json";
import {
  answer,
  newWorld,
  patientWorld,
  refusal,
  renderApp,
} from "@/test/person";
import { regionalLocale } from "@/i18n/formatLocale";
import { resetPinnedWorkspace } from "@/lib/workspace";
import SessionsPage from "./page";

let world = newWorld();
let sessions: unknown[] = [];
const get = vi.fn((path: string) =>
  path.startsWith("sessions?") ? Promise.resolve(sessions) : answer(world, path)
);
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/account/sessions",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  world = newWorld();
  world.tier = "pro";
  sessions = [];
  get.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
});
afterEach(cleanup);

/** A moment of the person's own calendar in December 2026, as the API writes it. */
const at = (day: number, hour: number) =>
  new Date(2026, 11, day, hour).toISOString();
/** That day as the page writes it, in this browser's flavour of English. */
const date = (day: number) =>
  new Date(at(day, 12)).toLocaleDateString(
    regionalLocale("en", navigator.languages),
    { weekday: "long", day: "numeric", month: "long" }
  );
const session = (
  id: string,
  status: string,
  day: number,
  ...slugs: string[]
) => ({
  id,
  status,
  started_at: at(day, 10),
  ended_at: null,
  title: "Program session",
  block_scores: slugs.map((slug) => ({ exercise: `${slug}@0.4.0` })),
});
const SESSIONS = [
  session("done", "done", 20, "attraversamento", "cucina"),
  session("left", "aborted", 18, "pranzo"),
  session("unplayed", "aborted", 16),
];
const ROUNDS = [
  { slug: "cucina", at: at(20, 11) },
  { slug: "montaggio", at: at(17, 9) },
  { slug: "montaggio", at: at(17, 15) },
];

/** Each day as "date | what", in the order shown. */
const rows = () =>
  [...document.querySelectorAll("section")].map((panel) =>
    [panel.querySelector("h2"), panel.querySelector("p")]
      .map((part) => part?.textContent)
      .join(" | ")
  );
const s = en.app.me.sessions;

test("every day played is listed: a session left early, a game played on its own", async () => {
  sessions = SESSIONS;
  world.answers["me/exercise-rounds"] = ROUNDS;
  renderApp(<SessionsPage />);
  await waitFor(() => expect(rows()).toHaveLength(3));
  expect(rows()).toEqual([
    `${date(20)} | The crossing · The kitchen`,
    `${date(18)} | Lunch`,
    `${date(17)} | Assembly`,
  ]);
  // the games as coins, done; no level and no count; nothing to open without statistics
  expect(screen.getByRole("img", { name: "The crossing, done" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: s.open })).toBeNull();
  expect(get).toHaveBeenCalledWith("me/exercise-rounds");
});

test("rounds that cannot be read take nothing away: the sessions alone are shown", async () => {
  sessions = SESSIONS;
  world.answers["me/exercise-rounds"] = refusal(500, "internal");
  renderApp(<SessionsPage />);
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(rows()).toEqual([
    `${date(20)} | The crossing · The kitchen`,
    `${date(18)} | Lunch`,
  ]);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("nothing played yet: the page says so", async () => {
  sessions = [session("unplayed", "aborted", 16)];
  renderApp(<SessionsPage />);
  expect(await screen.findByText(s.none)).toBeTruthy();
  expect(rows()).toEqual([]);
});

test("below Pro there is no history, and the rounds are not asked for", async () => {
  world.tier = "free";
  world.answers["me/exercise-rounds"] = ROUNDS;
  renderApp(<SessionsPage />);
  expect(await screen.findByText(s.none)).toBeTruthy();
  expect(get).not.toHaveBeenCalledWith("me/exercise-rounds");
});

test("a clinic's patient: their days from the clinic's list and their rounds, a shared result still a tap away", async () => {
  world = patientWorld();
  world.answers["me/sessions?limit=50"] = [
    { ...session("shared", "done", 20), recording_id: "rec-1" },
    { ...session("plain", "done", 19) },
    { ...session("stopped", "aborted", 18) },
  ];
  world.answers["me/exercise-rounds"] = [
    { slug: "cucina", at: at(19, 11) },
    { slug: "pranzo", at: at(18, 11) },
  ];
  renderApp(<SessionsPage />);
  await waitFor(() => expect(rows()).toHaveLength(3));
  // it had no game, and is there all the same: its result can be opened
  expect(rows()[0].startsWith(`${date(20)} | `)).toBe(true);
  expect(
    screen.getByRole("link", { name: new RegExp(s.open) }).getAttribute("href")
  ).toBe("/today/results/rec-1");
  expect(rows()[1]).toBe(`${date(19)} | The kitchen`);
  // left early before any game: the day is there through the round played on its own
  expect(rows()[2]).toBe(`${date(18)} | Lunch`);
});

test("a patient's sessions are listed by their games: a program's session, and one stopped after a game", async () => {
  world = patientWorld();
  world.answers["me/sessions?limit=50"] = [
    session("program", "done", 21, "attraversamento", "cucina", "montaggio"),
    session("stopped", "aborted", 19, "pranzo"),
    session("unplayed", "aborted", 17),
    session("running", "running", 16, "cucina"),
  ];
  // nothing played on its own: the sessions alone say what was played
  world.answers["me/exercise-rounds"] = [];
  renderApp(<SessionsPage />);
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(rows()).toEqual([
    `${date(21)} | The crossing · The kitchen · Assembly`,
    `${date(19)} | Lunch`,
  ]);
});

test("where the statistics are open, each session of a day is a row by its hour, the first one first", async () => {
  sessions = [
    { ...session("later", "done", 20, "pranzo"), started_at: at(20, 17) },
    { ...session("sooner", "done", 20, "cucina"), started_at: at(20, 9) },
  ];
  world.answers["me/exercise-rounds"] = [];
  world.answers["me/statistics?window=month"] = { games: [] };
  renderApp(<SessionsPage />);
  await waitFor(() =>
    expect(
      screen.queryAllByRole("link").map((a) => a.getAttribute("href"))
    ).toEqual(["/today", "/account/sessions/sooner", "/account/sessions/later"])
  );
});
