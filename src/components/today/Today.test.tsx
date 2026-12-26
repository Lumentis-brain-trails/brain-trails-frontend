import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
import { ABOUT_ALL, aboutToday } from "@/lib/about";
import { keepPlace, sessionOf } from "@/lib/sessionPlace";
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
const FREE = { tier: "free", patient: false, trial: true } as const;
/** The first day from `from` on which a Free person is told (or not) what `told` says. */
function dayWhen(told: (key: ReturnType<typeof aboutToday>) => boolean) {
  for (let n = 0; n < 60; n += 1) {
    const day = new Date(2026, 11, 24 + n, 10);
    if (told(aboutToday(FREE, day))) return day;
  }
  throw new Error("no such day");
}
/** A day on which whoever comes along says their own line. */
const OWN_LINE = dayWhen((key) => key === null);
/** What is said in the balloon, after the speaker's name. */
const said = () => document.querySelector(".g-balloon p")?.textContent ?? "";

beforeEach(() => {
  // only the calendar is held still: what is said depends on the day
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OWN_LINE);
  world = newWorld();
  here.headband = true;
  get.mockClear();
  replace.mockClear();
  resetPinnedWorkspace();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem("bt-welcomed", "1");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/**
 * What starts something on the screen: the day's session is one card that is the
 * button, and there is no large button beside it.
 */
const main = () => {
  expect(document.querySelectorAll(".g-button[data-kind=main]")).toHaveLength(
    0
  );
  return [
    ...document.querySelectorAll<HTMLAnchorElement>("a.g-session-go"),
  ].map((a) => a.getAttribute("href"));
};
const bell = () => screen.getByRole("link", { name: /^Notifications/ });
const link = (name: string) => screen.queryByRole("link", { name });

test("Free: today's three games as one card to press, the week in days; nothing of a program", async () => {
  renderApp(<Today />);
  expect(await screen.findByRole("link", { name: t.play })).toBeTruthy();
  expect(main()).toEqual(["/today/session"]);
  expect(screen.getByText(t.games)).toBeTruthy();
  expect(screen.queryByText(t.session)).toBeNull();
  expect(link(t.band.offer)).toBeNull();
  // the card says what it holds to whoever listens: the name is the button's
  const card = screen.getByRole("link", { name: t.play });
  expect(
    document.getElementById(card.getAttribute("aria-describedby")!)?.textContent
  ).toBe("Today's games, The crossing, The roundabout, The market stall");
  // the week in days, under it
  expect(screen.getByRole("list", { name: t.week })).toBeTruthy();
  // the bell is there and quiet: nothing is new
  expect(bell().getAttribute("href")).toBe("/notices");
  expect(bell().textContent).toBe(en.app.notices.title);
  expect(bell().querySelector(".g-dot")).toBeNull();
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

test("a session interrupted today is carried on from its next game, not started again", async () => {
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  const [first, second] = PROGRAM.today.slots;
  keepPlace(sessionOf(PROGRAM)!, [first.exercise]);
  renderApp(<Today />);
  const card = await screen.findByRole("link", { name: t.goOn });
  expect(card.textContent).toContain(t.resume);
  expect(screen.queryByRole("link", { name: t.start })).toBeNull();
  expect(screen.getByText(`${second.minutes} minutes`)).toBeTruthy();
});

test("a game whose level moved is said in one kind line, and nothing when none did", async () => {
  world.tier = "pro";
  const [first, second] = PROGRAM.today.slots;
  const day = (slots: unknown[]) => ({
    ...PROGRAM,
    today: { ...PROGRAM.today, slots },
  });
  world.answers["me/program"] = day([
    { ...first, moved: "up" },
    { ...second, moved: "down" },
  ]);
  renderApp(<Today />);
  const card = await screen.findByRole("link", { name: t.start });
  expect(card.textContent).toContain(
    "The crossing: a new level. The kitchen: a step back to find your pace."
  );
  cleanup();
  // the same level, and an older backend that does not say
  world.answers["me/program"] = day([{ ...first, moved: null }, second]);
  renderApp(<Today />);
  const plain = await screen.findByRole("link", { name: t.start });
  expect(plain.textContent).not.toMatch(/level|pace/);
});

test("the headband is a second and quieter choice at the card's foot, when it may be used", async () => {
  world.tier = "premium";
  world.answers["me/program"] = { ...PROGRAM, headband: null };
  renderApp(<Today />);
  const offer = await screen.findByRole("link", { name: t.band.offer });
  expect(offer.getAttribute("href")).toBe("/today/session?headband=1");
  expect(main()).toEqual(["/today/session"]);
  // a row at the card's foot, under a line: not a button of its own beside the card
  expect(offer.closest(".g-session-foot")).toBeTruthy();
  expect(document.querySelector(".g-button")).toBeNull();
  // about how much longer it takes is said before the tap, as the row's second line
  expect(
    document.getElementById(offer.getAttribute("aria-describedby")!)
      ?.textContent
  ).toBe(t.band.longer);
  // its mark and its arrow are drawn, and say nothing
  expect(
    offer.querySelectorAll("svg[aria-hidden], [aria-hidden] svg")
  ).toHaveLength(2);
  // in the same card as the session, and not inside its link: a link holds no other
  const card = offer.closest(".g-session")!;
  expect(card.querySelector("a.g-session-go")).toBeTruthy();
  expect(offer.closest("a.g-session-go")).toBeNull();
});

test("a card with nothing to say about the headband has no foot", async () => {
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.start });
  expect(document.querySelector(".g-session-foot")).toBeNull();
  expect(document.querySelector(".g-band")).toBeNull();
  expect(
    document.querySelector("a.g-session-go")!.hasAttribute("data-foot")
  ).toBe(false);
});

test("on a phone the page shares its spare room between its parts", async () => {
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.play });
  // the rule is the stylesheet's (`.g-spread`, `glass.test.tsx`): the page asks for it
  expect(screen.getByRole("main").classList.contains("g-spread")).toBe(true);
});

test("on a device that cannot reach a headband there is no choice, and one line says why", async () => {
  here.headband = false;
  world.answers["me/program"] = { ...PROGRAM, headband: null };
  renderApp(<Today />);
  const why = await screen.findByText(t.band.elsewhere);
  // the same row at the card's foot, with its mark, and nothing to press
  expect(why.closest(".g-session-foot")).toBeTruthy();
  expect(why.closest(".g-band")!.querySelector(".g-band-mark")).toBeTruthy();
  expect(why.closest("a")).toBeNull();
  expect(link(t.band.offer)).toBeNull();
  expect(main()).toEqual(["/today/session"]);
});

test.each([
  ["profile_required", "/account/data"],
  ["acceptance_required", "/account/clinic"],
] as const)("%s says what the person can do", async (bar, href) => {
  world.answers["me/program"] = { ...PROGRAM, headband: bar };
  renderApp(<Today />);
  // the whole row is the way to it: the sentence, then what to do in bold
  const fix = await screen.findByRole("link", {
    name: `${t.band[bar]} ${t.band[`${bar}_fix`]}`,
  });
  expect(fix.getAttribute("href")).toBe(href);
  expect(fix.closest(".g-session-foot")).toBeTruthy();
  expect(fix.querySelector("b")?.textContent).toBe(t.band[`${bar}_fix`]);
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

test("once today or the week is done, one more session may have the headband too", async () => {
  for (const over of [
    { trained_today: true },
    { today: null, week_complete: true },
  ]) {
    world.answers["me/program"] = { ...PROGRAM, ...over, headband: null };
    const view = renderApp(<Today />);
    const offer = await screen.findByRole("link", { name: t.band.offer });
    expect(offer.getAttribute("href")).toBe("/today/session?headband=1");
    expect(link(t.more)?.getAttribute("href")).toBe("/today/session");
    view.unmount();
  }
  // whoever may not use it is told nothing about it
  world.answers["me/program"] = { ...PROGRAM, trained_today: true };
  renderApp(<Today />);
  await screen.findByText(t.done.title);
  expect(document.querySelector(".g-band")).toBeNull();
});

test("a patient: the session first, what the clinic assigned under it, the carer's message behind the bell", async () => {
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
  // one line under the session: its name, whose it is, how long; nothing to start yet
  const row = await screen.findByRole("button", {
    name: "Morning recording, From Studio Uno · 5 minutes",
  });
  expect(
    start.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(
    screen.queryByRole("link", { name: en.app.assigned.start })
  ).toBeNull();
  expect(screen.queryByText(en.app.assigned.needs)).toBeNull();
  // with something under it, the session's card leaves the games' names out
  expect(start.querySelector("[aria-hidden].g-small")).toBeNull();
  // the rest is one press away, with the button that starts it
  fireEvent.click(row);
  const sheet = screen.getByRole("dialog", { name: "Morning recording" });
  expect(within(sheet).getByText(en.app.assigned.needs)).toBeTruthy();
  const assigned = within(sheet).getByRole("link", {
    name: en.app.assigned.start,
  });
  expect(assigned.getAttribute("href")).toBe("/today/run/a1");
  fireEvent.click(within(sheet).getByRole("button", { name: en.glass.close }));
  expect(screen.queryByRole("dialog")).toBeNull();
  // the message is news, and is behind the bell: Today says there is something
  expect(screen.queryByText("See you on Friday.")).toBeNull();
  expect(link(t.answer)).toBeNull();
  await waitFor(() =>
    expect(bell().textContent).toBe(
      `${en.app.notices.title}, ${en.app.notices.news}`
    )
  );
  expect(bell().querySelector(".g-dot")).toBeTruthy();
});

test("an assignment's sheet says all of it: what it is, the carer's note, by when, how many times", async () => {
  world = patientWorld();
  world.features.assignments = true;
  world.answers["me/program"] = PROGRAM;
  world.answers["me/assignments"] = [
    {
      id: "a1",
      title: "Morning recording",
      summary: "Two minutes with the eyes closed.",
      slug: null,
      visibility: "private",
      organisation: "Studio Uno",
      note: "Before coffee.",
      est_duration_s: 300,
      due_at: "2026-12-01T12:00:00Z",
      runs_allowed: 3,
      runs_done: 1,
    },
    {
      id: "a2",
      title: "Evening recording",
      summary: "",
      slug: null,
      visibility: "private",
      organisation: "Studio Uno",
      note: null,
      est_duration_s: 60,
      due_at: null,
      runs_allowed: null,
      runs_done: 0,
    },
  ];
  renderApp(<Today />);
  // a row each, on one panel
  const rows = await screen.findAllByRole("button", { name: /recording/ });
  expect(rows).toHaveLength(2);
  expect(rows[0].parentElement).toBe(rows[1].parentElement);
  expect(rows[1].textContent).toContain("From Studio Uno · 1 minute");
  fireEvent.click(rows[0]);
  const sheet = screen.getByRole("dialog", { name: "Morning recording" });
  for (const said of [
    "From Studio Uno · 5 minutes",
    "Two minutes with the eyes closed.",
    "Before coffee.",
    en.app.assigned.late,
    en.app.assigned.needs,
  ])
    expect(within(sheet).getByText(said)).toBeTruthy();
  expect(within(sheet).getByText(/^By .*2026 · 2 times left$/)).toBeTruthy();
});

test("the week is one line and its dots, and the page stands closer on a phone", async () => {
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  renderApp(<Today />);
  const week = (await screen.findByText("1 of 3 sessions")).closest(
    ".g-panel"
  )!;
  expect(week.className).toContain("py-3");
  expect(screen.getByRole("main").classList.contains("g-fit")).toBe(true);
  // nothing of the clinic's under it: the card names its games
  expect(
    screen
      .getByRole("link", { name: t.start })
      .querySelector("[aria-hidden].g-small")
  ).toBeTruthy();
});

test("the monthly round, when it is ready, is behind the bell too", async () => {
  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  world.answers["me/progress"] = {
    areas: [],
    check: { due: true, minutes: 6 },
  };
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.start });
  await waitFor(() => expect(bell().querySelector(".g-dot")).toBeTruthy());
  // Today itself offers nothing of it: one thing to do
  expect(main()).toEqual(["/today/session"]);
  expect(document.body.textContent).not.toContain(en.app.progress.check.title);
});

test("the head of the day: the date and the greeting, then whoever comes along beside what they say", async () => {
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.play });
  const title = screen.getByRole("heading", { level: 1 });
  expect(title.textContent).toBe(t.hello.morning);
  const head = title.closest(".g-today-head")!;
  expect(head.textContent).toContain(
    new Intl.DateTimeFormat("en", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(OWN_LINE)
  );
  expect(head.contains(bell())).toBe(true);
  // a balloon and the whole figure, not a face on a disc and not a panel
  const saying = document.querySelector(".g-saying")!;
  expect(saying.querySelector(".g-balloon")).toBeTruthy();
  expect(saying.querySelector(".g-saying-figure svg")).toBeTruthy();
  expect(saying.querySelector(".g-panel")).toBeNull();
  expect(document.querySelector(".g-speech-face")).toBeNull();
  // in this order: the head, who speaks, the day
  const order = [
    head,
    saying,
    screen.getByRole("link", { name: t.play }),
    screen.getByRole("list", { name: t.week }),
  ];
  for (let i = 1; i < order.length; i += 1)
    expect(
      order[i - 1].compareDocumentPosition(order[i]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
});

test("on the days for it the balloon tells something about the app, the same all day", async () => {
  const day = dayWhen((key) => key === "trailsWalked");
  for (const hour of [8, 20]) {
    vi.setSystemTime(
      new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour)
    );
    const view = renderApp(<Today />);
    await screen.findByRole("link", { name: t.play });
    expect(said()).toContain(en.app.about.trailsWalked);
    // a long sentence is said a size smaller, so the balloon stays beside the figure
    expect(document.querySelector(".g-balloon p")!.className).toContain(
      "g-small"
    );
    view.unmount();
  }
  // and on the other days their own line, in the usual size
  vi.setSystemTime(OWN_LINE);
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.play });
  for (const sentence of Object.values(en.app.about))
    expect(said()).not.toContain(sentence);
  expect(document.querySelector(".g-balloon p")!.className).toContain("g-body");
});

test("nobody is told about a plan they are on, and a clinic's patient about no plan", async () => {
  // the day a Free person hears what Pro adds
  vi.setSystemTime(dayWhen((key) => key === "proPath"));
  const free = renderApp(<Today />);
  await screen.findByRole("link", { name: t.play });
  expect(said()).toContain(en.app.about.proPath);
  free.unmount();

  world.tier = "pro";
  world.answers["me/program"] = PROGRAM;
  const pro = renderApp(<Today />);
  await screen.findByRole("link", { name: t.start });
  expect(said()).not.toContain(en.app.about.proPath);
  expect(said()).not.toContain(en.app.about.proWords);
  expect(said()).not.toContain(en.app.about.proTrial);
  pro.unmount();

  world = patientWorld();
  renderApp(<Today />);
  await screen.findByRole("link", { name: t.start });
  const general = ABOUT_ALL.map((key) => en.app.about[key]);
  expect(general.some((sentence) => said().includes(sentence))).toBe(true);
});

test("a day that is done keeps the character's own words: nothing about the app over a well done", async () => {
  vi.setSystemTime(dayWhen((key) => key !== null));
  world.tier = "pro";
  world.answers["me/program"] = { ...PROGRAM, trained_today: true };
  renderApp(<Today />);
  expect(await screen.findByText(t.done.title)).toBeTruthy();
  for (const sentence of Object.values(en.app.about))
    expect(said()).not.toContain(sentence);
});

test("a failed program does not ask again for ever: the bell asks for nothing itself", async () => {
  world.tier = "pro";
  world.answers["me/program"] = new Error("down");
  renderApp(<Today />);
  expect(await screen.findByText(t.failed)).toBeTruthy();
  expect(bell().querySelector(".g-dot")).toBeNull();
  const asked = () =>
    get.mock.calls.filter(([path]) => path === "me/program").length;
  const before = asked();
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(asked()).toBe(before);
  expect(screen.getByText(t.failed)).toBeTruthy();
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
  // the card of a day with no path, whole, as in the phone app
  const card = await screen.findByRole("link", { name: t.play });
  expect(card.querySelector("[aria-hidden].g-small")).not.toBeNull();
});

test("whoever may have a landscape finds the way to it beside the week, before it is drawn too", async () => {
  world.tier = "premium";
  world.features = { ...world.features, island: true };
  world.answers["me/program"] = { ...PROGRAM, organisation: null };
  // no map yet: the page itself says when the island comes up
  world.answers["landscape/status"] = { epoch: null, island: true };
  renderApp(<Today />);
  const way = await screen.findByRole("link", { name: en.island.title });
  expect(way.getAttribute("href")).toBe("/island");
  // the week keeps its words for whoever listens, and its dots for whoever looks
  expect(screen.getByRole("group", { name: new RegExp(`^${t.week}, `) })).toBe(
    way.previousElementSibling
  );
});

test("with no landscape to have, the week is alone on its line", async () => {
  world.tier = "pro";
  world.features = { ...world.features, island: true };
  world.answers["me/program"] = { ...PROGRAM, organisation: null };
  world.answers["landscape/status"] = { epoch: null, island: false };
  renderApp(<Today />);
  expect(await screen.findByText(t.week)).toBeTruthy();
  await waitFor(() => expect(get).toHaveBeenCalledWith("landscape/status"));
  expect(screen.queryByRole("link", { name: en.island.title })).toBeNull();
});

test("the list of what the clinic sees keeps one order, whatever the backend's", async () => {
  world = patientWorld();
  const seen = async (sees: string[]) => {
    world.answers["me/clinic"] = { ...CLINIC, needs_acceptance: true, sees };
    const view = renderApp(<Today />);
    const list = await screen.findByRole("list");
    const lines = within(list)
      .getAllByRole("listitem")
      .map((line) => line.textContent);
    view.unmount();
    return lines;
  };
  const one = await seen(["messages", "eeg", "games"]);
  expect(one).toHaveLength(3);
  expect(await seen(["games", "messages", "eeg"])).toEqual(one);
});
