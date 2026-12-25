/** What is behind the bell: the clinic's word, the monthly round, and the ways on. */
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import {
  PROGRAM,
  answer,
  newWorld,
  patientWorld,
  renderApp,
} from "@/test/person";
import { resetPinnedWorkspace } from "@/lib/workspace";
import { Notices } from "./Notices";
import { leadsTo } from "@/test/leads";

let world = newWorld();
const get = vi.fn((path: string) => answer(world, path));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p), post: vi.fn(async () => ({})) },
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/notices",
  useRouter: () => ({ replace: vi.fn(), push }),
}));

const t = en.app.notices;
const THREAD = {
  enabled: true,
  organisation: "Studio Uno",
  reply_days: 3,
  waiting: false,
  messages: [],
};
const message = (daysAgo: number) => ({
  id: "m",
  body: "See you on Friday.",
  organisation: "Studio Uno",
  created_at: new Date(Date.now() - daysAgo * 24 * 3600 * 1000).toISOString(),
});

beforeEach(() => {
  world = newWorld();
  get.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
});
afterEach(cleanup);

const hrefs = () =>
  [...document.querySelectorAll("a")].map((a) => a.getAttribute("href"));

test("nothing new: it says so, with the way back to Today", async () => {
  renderApp(<Notices />);
  expect(await screen.findByText(t.none)).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1, name: t.title })).toBeTruthy();
  leadsTo(push, en.glass.back, "/today");
  // nobody's patient and no reminders here: no row that leads nowhere, only Today
  expect(hrefs()).toEqual(["/today"]);
});

test("it never says 'nothing new' while it is still asking", async () => {
  world.tier = "pro";
  world.answers["me/program"] = { ...PROGRAM, messages: [message(1)] };
  renderApp(<Notices />);
  expect(await screen.findByText("See you on Friday.")).toBeTruthy();
  expect(screen.queryByText(t.none)).toBeNull();
});

test("the clinic's message while it is news, with the way to answer it", async () => {
  world = patientWorld();
  world.answers["me/program"] = { ...PROGRAM, messages: [message(1)] };
  world.answers["me/messages"] = THREAD;
  renderApp(<Notices />);
  expect(await screen.findByText("See you on Friday.")).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "A message from Studio Uno" })
  ).toBeTruthy();
  await waitFor(() =>
    expect(
      screen
        .getByRole("link", { name: en.app.today.answer })
        .getAttribute("href")
    ).toBe("/messages")
  );
  // and, always, the way to the whole thread
  expect(
    screen.getByRole("link", { name: en.app.me.messages }).getAttribute("href")
  ).toBe("/messages");
  expect(screen.queryByText(t.none)).toBeNull();
});

test("a message a week old is in the thread, not news", async () => {
  world = patientWorld();
  world.answers["me/program"] = { ...PROGRAM, messages: [message(8)] };
  world.answers["me/messages"] = THREAD;
  renderApp(<Notices />);
  expect(await screen.findByText(t.none)).toBeTruthy();
  expect(screen.queryByText("See you on Friday.")).toBeNull();
  expect(
    await screen.findByRole("link", { name: en.app.me.messages })
  ).toBeTruthy();
});

test("messages switched off by the clinic are absent, not greyed", async () => {
  world = patientWorld();
  world.answers["me/program"] = { ...PROGRAM, messages: [message(1)] };
  world.answers["me/messages"] = { ...THREAD, enabled: false };
  renderApp(<Notices />);
  expect(await screen.findByText("See you on Friday.")).toBeTruthy();
  await waitFor(() => expect(get).toHaveBeenCalledWith("me/messages"));
  expect(screen.queryByRole("link", { name: en.app.today.answer })).toBeNull();
  expect(screen.queryByRole("link", { name: en.app.me.messages })).toBeNull();
});

test("the monthly round, when it is ready, leads to how it is going", async () => {
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  world.answers["me/progress"] = {
    areas: [],
    check: { due: true, minutes: 6 },
  };
  renderApp(<Notices />);
  const round = await screen.findByRole("link", { name: t.check });
  expect(round.getAttribute("href")).toBe("/progress");
  expect(screen.queryByText(t.none)).toBeNull();
});

test("where reminders are on, the way to their settings is there", async () => {
  world.features.engagement = true;
  world.answers["me/notification-prefs"] = {
    enabled: true,
    at: "10:00:00",
    days: [],
  };
  renderApp(<Notices />);
  const settings = await screen.findByRole("link", { name: t.settings });
  expect(settings.getAttribute("href")).toBe("/account/reminders");
  expect(screen.getByText(t.none)).toBeTruthy();
});

test("Free has no program: nothing is asked of one, and nothing of a clinic", async () => {
  renderApp(<Notices />);
  await screen.findByText(t.none);
  for (const path of ["me/progress", "me/clinic", "me/messages"])
    expect(get).not.toHaveBeenCalledWith(path);
});
