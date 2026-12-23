import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import {
  CLINIC,
  PROGRAM,
  answer,
  newWorld,
  patientWorld,
  renderApp,
} from "@/test/person";
import { resetPinnedWorkspace } from "@/lib/workspace";
import { Today } from "./Today";

let world = newWorld();
const get = vi.fn((path: string) => answer(world, path));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p), post: vi.fn(async () => ({})) },
}));
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/today",
  useRouter: () => ({ replace, push: vi.fn() }),
}));

/** Whether this device can reach a headband. */
const here = vi.hoisted(() => ({ headband: true }));
vi.mock("@/lib/headband", () => ({ useHeadbandHere: () => here.headband }));

const t = en.app.today;
beforeEach(() => {
  world = newWorld();
  here.headband = true;
  get.mockClear();
  replace.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem("bt-welcomed", "1");
});
afterEach(cleanup);

/** The screen's main buttons: today there is one thing to do. */
const main = () =>
  [
    ...document.querySelectorAll<HTMLAnchorElement>(
      "a.g-button[data-kind=main]"
    ),
  ].map((a) => a.getAttribute("href"));
const link = (name: string) => screen.queryByRole("link", { name });

test("Free: today's three games, one button, the week in days; nothing of a program", async () => {
  renderApp(<Today />);
  expect(await screen.findByRole("link", { name: t.play })).toBeTruthy();
  expect(main()).toEqual(["/today/session"]);
  expect(screen.getByText(t.games)).toBeTruthy();
  expect(screen.queryByText(t.session)).toBeNull();
  expect(link(t.band.offer)).toBeNull();
  expect(link(t.messages)).toBeNull();
  // nobody's patient: none of the clinic's calls is made
  for (const path of ["me/clinic", "me/messages", "me/assignments"])
    expect(get).not.toHaveBeenCalledWith(path);
});

test("with a program: its session is the one goal, never beside the trail's games", async () => {
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  renderApp(<Today />);
  expect(await screen.findByRole("link", { name: t.start })).toBeTruthy();
  expect(main()).toEqual(["/today/session"]);
  expect(screen.queryByText(t.games)).toBeNull();
  expect(screen.getByText("9 minutes")).toBeTruthy();
  expect(screen.getByText("1 of 3 sessions")).toBeTruthy();
  // the headband is Premium's here, and nothing is said about it
  expect(document.body.textContent).not.toMatch(/headband|premium/i);
});

test("the headband is a second and quieter choice, when it may be used", async () => {
  world.tier = "premium";
  world.answers["me/program"] = { ...PROGRAM, headband: null };
  renderApp(<Today />);
  const offer = await screen.findByRole("link", { name: t.band.offer });
  expect(offer.getAttribute("href")).toBe("/today/session?headband=1");
  expect(offer.dataset.kind).toBe("quiet");
  expect(main()).toEqual(["/today/session"]);
  // about how much longer it takes is said before the tap
  expect(screen.getByText(t.band.longer)).toBeTruthy();
});

test("on a device that cannot reach a headband there is no choice, and one line says why", async () => {
  here.headband = false;
  world.answers["me/program"] = { ...PROGRAM, headband: null };
  renderApp(<Today />);
  expect(await screen.findByText(t.band.elsewhere)).toBeTruthy();
  expect(link(t.band.offer)).toBeNull();
  expect(main()).toEqual(["/today/session"]);
});

test.each([
  ["profile_required", "/account/data"],
  ["acceptance_required", "/account/clinic"],
] as const)("%s says what the person can do", async (bar, href) => {
  world.answers["me/program"] = { ...PROGRAM, headband: bar };
  renderApp(<Today />);
  const fix = await screen.findByRole("link", { name: t.band[`${bar}_fix`] });
  expect(fix.getAttribute("href")).toBe(href);
});

test("today done, the week done, the day before: said, with games to play if one likes", async () => {
  for (const [over, title] of [
    [{ trained_today: true }, t.done.title],
    [{ today: null, week_complete: true }, t.week_done.title],
    [
      { today: null, stage: "upcoming", starts_on: "2027-01-04" },
      t.upcoming.title,
    ],
    [{ today: null, stage: "between" }, t.rest.title],
  ] as const) {
    world.answers["me/program"] = { ...PROGRAM, ...over };
    const view = renderApp(<Today />);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(main()).toEqual([]);
    expect(link(t.anyGame)?.getAttribute("href")).toBe("/exercises");
    view.unmount();
  }
});

test("a patient: the session first, what the clinic assigned under it, the carer's message", async () => {
  world = patientWorld();
  world.features.assignments = true;
  world.answers["me/program"] = {
    ...PROGRAM,
    messages: [
      {
        id: "m",
        body: "See you on Friday.",
        organisation: "Studio Uno",
        created_at: new Date().toISOString(),
      },
    ],
  };
  world.answers["me/messages"] = {
    enabled: true,
    organisation: "Studio Uno",
    reply_days: 3,
    waiting: false,
    messages: [],
  };
  world.answers["me/assignments"] = [
    {
      id: "a1",
      title: "Morning recording",
      summary: "",
      slug: null,
      visibility: "private",
      organisation: "Studio Uno",
      note: null,
      est_duration_s: 300,
      due_at: null,
      target_runs: 1,
      runs_done: 0,
    },
  ];
  renderApp(<Today />);
  const start = await screen.findByRole("link", { name: t.start });
  const assigned = await screen.findByRole("link", {
    name: en.app.assigned.start,
  });
  expect(assigned.getAttribute("href")).toBe("/today/run/a1");
  expect(assigned.dataset.kind).toBe("quiet");
  expect(
    start.compareDocumentPosition(assigned) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(screen.getByText("See you on Friday.")).toBeTruthy();
  expect(link(t.answer)?.getAttribute("href")).toBe("/messages");
  expect(link(t.messages)?.getAttribute("href")).toBe("/messages");
});

test("messages switched off by the clinic are absent, not greyed", async () => {
  world = patientWorld();
  world.answers["me/messages"] = {
    enabled: false,
    organisation: "Studio Uno",
    reply_days: 3,
    waiting: false,
    messages: [],
  };
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.start });
  expect(link(t.messages)).toBeNull();
});

test("a new list of what the clinic sees is asked first, and can wait: the games never do", async () => {
  world = patientWorld();
  world.answers["me/clinic"] = { ...CLINIC, needs_acceptance: true };
  const view = renderApp(<Today />);
  expect(
    await screen.findByRole("heading", { name: "What Studio Uno sees" })
  ).toBeTruthy();
  const list = within(screen.getByRole("list"));
  expect(list.getAllByRole("listitem")).toHaveLength(5);
  screen.getByRole("button", { name: en.app.accept.later }).click();
  expect(await screen.findByRole("link", { name: t.start })).toBeTruthy();
  view.unmount();
  // put off for this visit
  renderApp(<Today />);
  expect(await screen.findByRole("link", { name: t.start })).toBeTruthy();
});

test("a list with something this app has no words for cannot be agreed to", async () => {
  world = patientWorld();
  world.answers["me/clinic"] = {
    ...CLINIC,
    needs_acceptance: true,
    sees: ["games", "something_new"],
  };
  renderApp(<Today />);
  expect(await screen.findByText(en.app.accept.oldTitle)).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: en.app.accept.agree })
  ).toBeNull();
});

test("whoever never played meets the group first", async () => {
  window.localStorage.removeItem("bt-welcomed");
  renderApp(<Today />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/welcome"));
  expect(link(t.play)).toBeNull();
});

test("a clinic still preparing the path: said, and the games are there", async () => {
  world.tier = "pro";
  renderApp(<Today />);
  expect(await screen.findByText(t.waiting)).toBeTruthy();
  expect(await screen.findByRole("link", { name: t.play })).toBeTruthy();
});
