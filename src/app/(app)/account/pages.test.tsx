/** The pages under Me, and the two beside it, as a clinic's patient uses them. */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import {
  CLINIC,
  answer,
  newWorld,
  patientWorld,
  refusal,
  renderApp,
} from "@/test/person";
import { resetPinnedWorkspace } from "@/lib/workspace";
import { GlassRoot } from "@/components/glass";
import { Me } from "@/components/me/Me";
import MessagesPage from "../messages/page";
import ProgressPage from "../progress/page";
import WelcomePage from "../welcome/page";
import ClinicPage from "./clinic/page";
import CompanionPage from "./companion/page";
import LookPage from "./look/page";
import RemindersPage from "./reminders/page";

let world = newWorld();
const get = vi.fn((path: string) => answer(world, path));
const post = vi.fn(async (path: string, body?: unknown): Promise<unknown> => {
  void path;
  void body;
  return {};
});
const put = vi.fn(async (path: string, body?: unknown): Promise<unknown> => {
  void path;
  void body;
  return {};
});
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, b?: unknown) => post(p, b),
    put: (p: string, b?: unknown) => put(p, b),
  },
}));
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/account",
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  world = newWorld();
  get.mockClear();
  post.mockReset().mockResolvedValue({});
  put.mockReset().mockResolvedValue({});
  replace.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.scene;
  delete document.documentElement.dataset.theme;
});

const hrefs = () =>
  screen.getAllByRole("link").map((a) => a.getAttribute("href"));

test("Me: what an account does not have is absent", async () => {
  renderApp(<Me />);
  expect(await screen.findByText(en.app.me.plan.row)).toBeTruthy();
  expect(hrefs()).toEqual(
    expect.arrayContaining([
      "/account/companion",
      "/account/look",
      "/account/trails",
    ])
  );
  expect(
    screen.getByRole("link", { name: en.app.trails.row }).getAttribute("href")
  ).toBe("/account/trails");
  for (const absent of ["/account/clinic", "/messages", "/account/sessions"])
    expect(hrefs()).not.toContain(absent);
});

test("Me, for a patient: who follows me and the messages; no plan to buy", async () => {
  world = patientWorld();
  world.answers["me/messages"] = {
    enabled: true,
    organisation: "Studio Uno",
    reply_days: 2,
    waiting: false,
    messages: [],
  };
  renderApp(<Me />);
  await waitFor(() =>
    expect(hrefs()).toEqual(
      expect.arrayContaining(["/account/clinic", "/messages"])
    )
  );
  expect(screen.queryByText(en.app.me.plan.row)).toBeNull();
  // why the app speaks of trails is for a patient as for anybody
  expect(hrefs()).toContain("/account/trails");
});

test("who comes along is chosen among the five and kept", async () => {
  renderApp(<CompanionPage />);
  expect(await screen.findAllByRole("radio")).toHaveLength(5);
  fireEvent.click(screen.getByRole("radio", { name: /Rosa/ }));
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith("auth/me/companion", { companion: "rosa" })
  );
  // the short answer of that call never takes the place of what is known of the person
  await waitFor(() =>
    expect(
      (screen.getByRole("radio", { name: /Rosa/ }) as HTMLInputElement).checked
    ).toBe(true)
  );
});

test("the text size is kept in this browser", async () => {
  renderApp(<LookPage />);
  fireEvent.click(await screen.findByLabelText(en.glass.text.xlarge));
  expect(window.localStorage.getItem("bt-text-size")).toBe("xlarge");
});

test("the light is the moment of the day: by the hour, or one of the three held", async () => {
  // inside the room's own scope, as the shell mounts it: the choice shows at once
  renderApp(
    <GlassRoot>
      <LookPage />
    </GlassRoot>
  );
  const light = within(
    await screen.findByRole("group", { name: en.app.me.look.light })
  );
  const names = light
    .getAllByRole("radio")
    .map((r) => r.parentElement!.textContent);
  expect(names).toEqual(["By the hour", "Day", "Sunset", "Night"]);
  const chosen = (name: string) =>
    (light.getByRole("radio", { name }) as HTMLInputElement).checked;
  // nobody chose: the room follows the hour
  expect(chosen("By the hour")).toBe(true);
  fireEvent.click(light.getByRole("radio", { name: "Sunset" }));
  expect(chosen("Sunset")).toBe(true);
  expect(window.localStorage.getItem("bt-light")).toBe("sunset");
  // applied at once to the room the page is in
  expect(document.documentElement.dataset.scene).toBe("sunset");
  fireEvent.click(light.getByRole("radio", { name: "Night" }));
  expect(document.documentElement.dataset.scene).toBe("night");
  expect(document.documentElement.dataset.theme).toBe("dark");
  fireEvent.click(light.getByRole("radio", { name: "By the hour" }));
  expect(window.localStorage.getItem("bt-light")).toBeNull();
  expect(window.localStorage.getItem("bt-theme")).toBeNull();
});

test("whoever chose Evening before there were four choices finds Night chosen", async () => {
  window.localStorage.setItem("bt-theme", "dark");
  renderApp(<LookPage />);
  const night = (await screen.findByRole("radio", {
    name: "Night",
  })) as HTMLInputElement;
  expect(night.checked).toBe(true);
});

const c = en.app.clinic;

test("who follows me: the carers and the whole list of what they see", async () => {
  world = patientWorld();
  renderApp(<ClinicPage />);
  expect(await screen.findByText("Anna Riva")).toBeTruthy();
  // somebody without a name written in is a person all the same
  expect(screen.getByText(c.someone)).toBeTruthy();
  for (const line of Object.values(en.app.sees))
    expect(screen.getByText(line)).toBeTruthy();
});

test("stopping the headband says what happens first, and is undone the same way", async () => {
  world = patientWorld();
  const view = renderApp(<ClinicPage />);
  fireEvent.click(await screen.findByRole("button", { name: c.headband.stop }));
  let sheet = within(screen.getByRole("dialog"));
  expect(
    sheet.getByText(/The ones already made stay with Studio Uno/)
  ).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(sheet.getByRole("button", { name: c.keep }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(post).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: c.headband.stop }));
  sheet = within(screen.getByRole("dialog"));
  fireEvent.click(sheet.getByRole("button", { name: c.headband.stop }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("me/clinic/headband", { stopped: true })
  );
  view.unmount();

  world.answers["me/clinic"] = {
    ...CLINIC,
    headband_stopped_at: "2026-12-20T10:00:00Z",
  };
  renderApp(<ClinicPage />);
  expect(
    await screen.findByRole("button", { name: c.headband.start })
  ).toBeTruthy();
});

test("leaving is confirmed, then the app opens again as one's own", async () => {
  world = patientWorld();
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  renderApp(<ClinicPage />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Leave Studio Uno" })
  );
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: c.leave.confirm,
    })
  );
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/today"));
  expect(post).toHaveBeenCalledWith("me/clinic/leave", undefined);
});

test("a changed list is agreed to with the version that was shown", async () => {
  world = patientWorld();
  world.answers["me/clinic"] = { ...CLINIC, needs_acceptance: true };
  renderApp(<ClinicPage />);
  fireEvent.click(
    await screen.findByRole("button", { name: en.app.accept.agree })
  );
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("me/clinic/accept", { version: "v2" })
  );
});

const THREAD = {
  enabled: true,
  organisation: "Studio Uno",
  reply_days: 3,
  waiting: false,
  messages: [
    {
      id: "2",
      side: "patient",
      author: null,
      body: "Thank you",
      created_at: "2026-12-10T10:00:00Z",
    },
    {
      id: "1",
      side: "carer",
      author: "Anna Riva",
      body: "Well met",
      created_at: "2026-12-09T10:00:00Z",
    },
  ],
};

test("messages: both sides in order, the line for emergencies always there, the days of the answer", async () => {
  world = patientWorld();
  world.answers["me/messages"] = THREAD;
  renderApp(<MessagesPage />);
  const urgent = await screen.findByRole("note");
  expect(urgent.textContent).toContain("112");
  expect(within(urgent).queryByRole("button")).toBeNull();
  await screen.findByRole("heading", { name: en.app.messages.thread });
  const text = document.body.textContent!;
  expect(text.indexOf("Well met")).toBeLessThan(text.indexOf("Thank you"));
  expect(screen.getByText(/usually answers within 3 days/)).toBeTruthy();

  const send = screen.getByRole("button", { name: en.app.messages.send });
  expect((send as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(en.app.messages.write), {
    target: { value: "  See you Friday  " },
  });
  fireEvent.click(send);
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("me/messages", { body: "See you Friday" })
  );
});

test("messages: a long thread opens on its newest, the earlier ones a tap away", async () => {
  world = patientWorld();
  world.answers["me/messages"] = {
    ...THREAD,
    messages: [6, 5, 4, 3, 2, 1].map((n) => ({
      ...THREAD.messages[0],
      id: String(n),
      body: `Letter ${n}`,
    })),
  };
  renderApp(<MessagesPage />);
  expect(await screen.findByText("Letter 6")).toBeTruthy();
  expect(screen.getByText("Letter 3")).toBeTruthy();
  expect(screen.queryByText("Letter 2")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: en.app.messages.earlier })
  );
  expect(screen.getAllByText(/^Letter/).map((e) => e.textContent)).toEqual(
    [1, 2, 3, 4, 5, 6].map((n) => `Letter ${n}`)
  );
});

test("messages switched off: no box to write in", async () => {
  world = patientWorld();
  world.answers["me/messages"] = { ...THREAD, enabled: false, messages: [] };
  renderApp(<MessagesPage />);
  expect(await screen.findByText(en.app.messages.off)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});

const area = (exercise: string, state: string) => ({
  domain: exercise,
  exercise,
  state,
  rounds: 12,
  needed: 8,
  last_on: "2026-12-10",
});

test("how it is going: three states in words, not one number, no direction", async () => {
  world.tier = "pro";
  world.answers["me/progress"] = {
    areas: [
      area("attraversamento", "learning"),
      area("cucina", "steady"),
      area("pranzo", "moving"),
    ],
    check: { due: false, last_on: null, minutes: 8 },
  };
  renderApp(<ProgressPage />);
  for (const state of Object.values(en.app.progress.state))
    expect(await screen.findByText(state)).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/\d/);
  expect(screen.queryByText(en.app.progress.check.title)).toBeNull();
  // compact: the areas are rows of one list on one panel, each with its game's coin,
  // so all of them are in sight; nobody stands in the header
  const list = screen.getByRole("list");
  const sheet = list.parentElement!;
  expect(sheet.classList.contains("g-panel")).toBe(true);
  const rows = within(list).getAllByRole("listitem");
  expect(rows.map((row) => row.querySelector("b")?.textContent)).toEqual([
    en.glass.area.attraversamento,
    en.glass.area.cucina,
    en.glass.area.pranzo,
  ]);
  for (const row of rows) expect(row.querySelector("svg")).toBeTruthy();
  // a small coin and a narrow edge: the sentence beside it keeps to one line on a phone
  expect(rows[0].querySelector("svg")!.getAttribute("width")).toBe("40");
  expect(sheet.classList.contains("g-pad")).toBe(false);
  expect(document.querySelectorAll(".g-panel")).toHaveLength(1);
  expect(document.querySelector(".g-header-figure")).toBeNull();
});

const PICTURE = {
  month: {
    today: "2026-12-24",
    days: ["2026-12-02", "2026-12-20", "2026-12-22"],
  },
  games: [
    { exercise: "attraversamento", best_level: 4, levels: 5, rounds: 9 },
    {
      exercise: "cucina",
      best_level: 2,
      levels: 5,
      rounds: 12,
      stronger_for_age: true,
    },
    // never played: no ladder; and a `false` that must never be read as anything
    {
      exercise: "pranzo",
      best_level: null,
      levels: 5,
      rounds: 0,
      stronger_for_age: false,
    },
  ],
};

test("the picture: the month's days as stamps, a ladder per area, and the one sentence only where it is true", async () => {
  world.tier = "pro";
  world.answers["me/progress"] = {
    areas: [
      area("attraversamento", "steady"),
      area("cucina", "learning"),
      area("pranzo", "moving"),
    ],
    check: { due: false, last_on: null, minutes: 8 },
    picture: PICTURE,
  };
  renderApp(<ProgressPage />);
  // the month, in words and as a stamp per day: three played, today ringed
  expect(await screen.findByText("3 days played this month")).toBeTruthy();
  const stamps = [...document.querySelectorAll(".g-stamp")];
  expect(stamps).toHaveLength(31);
  const state = (name: string) =>
    stamps.filter((s) => s.getAttribute("data-state") === name).length;
  expect(state("played")).toBe(3);
  expect(state("today")).toBe(1);
  // a day not played and a day to come are the same outline: 27 of them, no other kind
  expect(state("empty")).toBe(27);
  expect(document.querySelector(".g-stamps")!.getAttribute("aria-hidden")).toBe(
    "true"
  );
  // on the same sheet as the areas, under one line
  const sheet = document
    .querySelector(".g-month")!
    .closest<HTMLElement>(".g-panel")!;
  const rows = within(sheet).getAllByRole("listitem");
  expect(rows).toHaveLength(3);
  expect(document.querySelectorAll(".g-panel")).toHaveLength(1);
  // a ladder beside the area's name, said in words; never more steps than were reached
  expect(
    within(rows[0]).getByRole("img", { name: "Highest level 4 of 5" })
  ).toBeTruthy();
  expect(rows[0].querySelectorAll(".g-ladder rect[data-reached]")).toHaveLength(
    4
  );
  expect(
    within(rows[1]).getByRole("img", { name: "Highest level 2 of 5" })
  ).toBeTruthy();
  // before the first round there is no ladder, and nothing in its place
  expect(within(rows[2]).queryByRole("img", { name: /Highest/ })).toBeNull();
  // the sentence about people of the same age: where `true`, and nowhere else
  expect(screen.getAllByText(en.app.progress.stronger)).toHaveLength(1);
  expect(within(rows[1]).getByText(en.app.progress.stronger)).toBeTruthy();
  expect(rows[2].querySelector(".g-stronger")).toBeNull();
  // the three sentences stay as they are
  for (const said of Object.values(en.app.progress.state))
    expect(screen.getByText(said)).toBeTruthy();
  // the header has its title alone: the room under it is the picture's
  expect(screen.queryByText(en.app.progress.intro)).toBeNull();
});

test("a month with no day yet is a fresh page, and a month that cannot be read is not drawn", async () => {
  world.tier = "pro";
  world.answers["me/progress"] = {
    areas: [area("cucina", "steady")],
    check: { due: false, last_on: null, minutes: 8 },
    picture: { month: { today: "2026-12-01", days: [] }, games: [] },
  };
  const view = renderApp(<ProgressPage />);
  expect(await screen.findByText(en.app.progress.month.none)).toBeTruthy();
  expect(document.querySelectorAll(".g-stamp[data-state=today]")).toHaveLength(
    1
  );
  view.unmount();

  world.answers["me/progress"] = {
    areas: [area("cucina", "steady")],
    check: { due: false, last_on: null, minutes: 8 },
    picture: { month: { today: "", days: ["2026-12-03"] }, games: [] },
  };
  renderApp(<ProgressPage />);
  expect(await screen.findByText(en.app.progress.state.steady)).toBeTruthy();
  expect(document.querySelector(".g-month")).toBeNull();
  expect(document.querySelector(".g-rule")).toBeNull();
});

test("a backend that sends no picture leaves the page its words alone", async () => {
  world.tier = "pro";
  world.answers["me/progress"] = {
    areas: [area("cucina", "steady")],
    check: { due: false, last_on: null, minutes: 8 },
  };
  renderApp(<ProgressPage />);
  expect(await screen.findByText(en.app.progress.state.steady)).toBeTruthy();
  expect(document.querySelector(".g-month")).toBeNull();
  expect(document.querySelector(".g-ladder")).toBeNull();
  expect(document.querySelector(".g-stronger")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the monthly check is offered when it is due, and as easy to skip", async () => {
  world.tier = "pro";
  world.answers["me/progress"] = {
    areas: [],
    check: { due: true, last_on: null, minutes: 8 },
  };
  post.mockResolvedValue({ due: false, last_on: null, minutes: 8 });
  renderApp(<ProgressPage />);
  const start = await screen.findByRole("link", {
    name: en.app.progress.check.start,
  });
  expect(start.getAttribute("href")).toBe("/progress/check");
  // side by side in one row: leaving is not the smaller button under the other
  const skipping = screen.getByRole("button", {
    name: en.app.progress.check.skip,
  });
  expect(skipping.parentElement).toBe(start.parentElement);
  expect(start.parentElement!.className).toContain("grid-cols-2");
  expect(start.parentElement!.children).toHaveLength(2);
  // with the round above the areas the page still stands on a phone: it asks for the
  // closer spacing (`.g-fit`, a phone's width only)
  expect(screen.getByRole("main").classList.contains("g-fit")).toBe(true);
  fireEvent.click(skipping);
  await waitFor(() =>
    expect(screen.queryByText(en.app.progress.check.title)).toBeNull()
  );
  expect(post).toHaveBeenCalledWith("me/progress/check/skip", undefined);
});

test("Free has no such page: its address leads to Today", async () => {
  world.answers["me/progress"] = refusal(403, "tier_required");
  renderApp(<ProgressPage />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
});

const w = en.app.welcome;

test("the first opening: the group, why trails, how to start, who comes along; then Today", async () => {
  renderApp(<WelcomePage />);
  await waitFor(() => expect(get).toHaveBeenCalledWith("me/entitlements"));
  fireEvent.click(await screen.findByRole("button", { name: w.begin }));
  // the six cards, read one at a time: the last one's button goes on
  const trails = en.app.trails;
  expect(
    await screen.findByRole("heading", { name: trails.cards.walked.title })
  ).toBeTruthy();
  for (let card = 1; card < 6; card += 1)
    fireEvent.click(screen.getByRole("button", { name: trails.next }));
  expect(
    screen.getByRole("heading", { name: trails.cards.honest.title })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: w.go }));
  // both ways are there, and Free is one tap
  expect(await screen.findByRole("button", { name: w.tryPro })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: w.free }));
  expect(replace).not.toHaveBeenCalled();
  // last of all, who comes along
  fireEvent.click(
    await screen.findByRole("button", { name: "Go on with Frank" })
  );
  expect(replace).toHaveBeenCalledWith("/today");
  expect(window.localStorage.getItem("bt-welcomed")).toBe("1");
  expect(post).not.toHaveBeenCalled();
});

test("all of the welcome can be skipped at once, and each step has a way back", async () => {
  renderApp(<WelcomePage />);
  await waitFor(() => expect(get).toHaveBeenCalledWith("me/entitlements"));
  fireEvent.click(await screen.findByRole("button", { name: w.begin }));
  fireEvent.click(await screen.findByRole("button", { name: en.glass.back }));
  fireEvent.click(await screen.findByRole("button", { name: w.skipAll }));
  expect(replace).toHaveBeenCalledWith("/today");
  expect(window.localStorage.getItem("bt-welcomed")).toBe("1");
});

test("with no trial to take, the welcome offers none; the cards can be skipped", async () => {
  world.trial = false;
  renderApp(<WelcomePage />);
  await waitFor(() => expect(get).toHaveBeenCalledWith("me/entitlements"));
  fireEvent.click(await screen.findByRole("button", { name: w.begin }));
  fireEvent.click(await screen.findByRole("button", { name: w.skip }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Go on with Frank" })
  );
  expect(screen.queryByRole("button", { name: w.tryPro })).toBeNull();
  expect(replace).toHaveBeenCalledWith("/today");
});

test("a clinic's patient is offered no trial, even where the plan has one", async () => {
  world = patientWorld();
  world.trial = true;
  renderApp(<WelcomePage />);
  await waitFor(() => expect(get).toHaveBeenCalledWith("me/entitlements"));
  fireEvent.click(await screen.findByRole("button", { name: w.begin }));
  fireEvent.click(await screen.findByRole("button", { name: w.skip }));
  expect(
    await screen.findByRole("button", { name: "Go on with Frank" })
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: w.tryPro })).toBeNull();
});

const PREFS = {
  enabled: true,
  days: [1, 3],
  at: "09:00:00",
  timezone: "Europe/Rome",
  email: true,
  push: false,
  quiet_start: "21:00:00",
  quiet_end: "08:00:00",
  unsubscribed: [],
  kinds: ["frank_reminder", "a_kind_without_words"],
};

test("reminders: the time in large, half an hour at a time, shown before the answer", async () => {
  world.answers["me/notification-prefs"] = PREFS;
  world.answers["me/push"] = {
    enabled: false,
    public_key: null,
    subscriptions: 0,
  };
  // the first answer comes last: what it says is old by then
  const answers: ((v: unknown) => void)[] = [];
  put.mockImplementation(() => new Promise((done) => answers.push(done)));
  renderApp(<RemindersPage />);
  const r = en.app.me.reminders;
  expect(await screen.findByText("09:00")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: r.later }));
  expect(await screen.findByText("09:30")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: r.later }));
  expect(await screen.findByText("10:00")).toBeTruthy();
  await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
  expect(put.mock.calls.map(([, b]) => (b as { at: string }).at)).toEqual([
    "09:30",
    "10:00",
  ]);
  await act(async () => {
    answers[1]({ ...PREFS, at: "10:00:00" });
    answers[0]({ ...PREFS, at: "09:30:00" });
  });
  expect(screen.getByText("10:00")).toBeTruthy();
  // a kind this page has no words for is not a switch
  expect(screen.getAllByRole("switch")).toHaveLength(2);
});
