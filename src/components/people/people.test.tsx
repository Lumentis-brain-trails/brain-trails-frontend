/** The admin's list of who signed up and one person's page, on the contract's answers. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "../../../messages/en.json";
import AdminPeoplePage from "@/app/(admin)/admin/people/page";
import { IntlEn } from "@/i18n/testing";
import { ApiRequestError } from "@/lib/api";
import { makePerson } from "@/lib/landscape.fixture";
import type { Person, PersonRow } from "@/lib/people";
import { PersonPage } from "./PersonPage";

const search = vi.fn(() => new URLSearchParams());
vi.mock("next/navigation", () => ({ useSearchParams: () => search() }));
vi.mock("@/components/compare/LandscapeSurface", () => ({
  LandscapeSurface: ({ trails }: { trails: unknown[] }) => (
    <p>{trails.length} trails drawn</p>
  ),
}));

const get = vi.fn();
const write = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (path: string) => get(path),
    post: (path: string) => write(path),
    put: (path: string) => write(path),
    patch: (path: string) => write(path),
    delete: (path: string) => write(path),
  },
}));

const t = messages.admin.people;
const land = makePerson({ sessions: 3, n: 40 });
const ago = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();

function person(more: Partial<Person> = {}): Person {
  return {
    user_id: "u1",
    email: "ada@example.com",
    name: "Ada Bianchi",
    status: "active",
    tier: "premium",
    clinic: null,
    member_since: "2026-10-01T10:00:00Z",
    last_active_at: ago(0),
    sessions_done: 6,
    sessions_28d: 4,
    active_days: [ago(1).slice(0, 10), ago(3).slice(0, 10)],
    rounds: 18,
    games_played: 3,
    recordings: 3,
    eeg_minutes: 31.6,
    landscape: { built_at: ago(1), n_recordings: 3, epoch: 1 },
    open: true,
    companion: "maria",
    program: {
      week: 3,
      weeks_total: 52,
      stage: "core",
      due_this_week: 3,
      done_this_week: 1,
      adherence: 0.75,
    },
    finished: [ago(9), ago(5)],
    ...more,
  };
}

const timeline = {
  subject_id: "u1",
  weeks: 8,
  since: ago(56),
  until: ago(0),
  share_results: "nothing",
  adherence: { due: 0, done: 0 },
  assignments: [],
  changes: [],
  measures: [],
  games: [
    {
      exercise: "cucina",
      level: 4,
      in_sessions: 6,
      alone: 2,
      last_played_at: ago(1),
    },
  ],
  rounds: [],
  sessions: land.sessions
    .map((s) => ({
      id: s.id,
      assignment_id: null,
      capture: "muse",
      measures: {},
      minutes: 14,
      notes: 2,
      opened: false,
      order: 1,
      recording_id: s.recording_id,
      started_at: s.started_at,
      status: "done",
      title: "Program session",
      verdict: "good",
    }))
    .reverse(),
};

let on = true;
let technical = false;
let rows: PersonRow[];
let one: Person;
let landscape: () => unknown;

function answer(path: string): unknown {
  const url = new URL(path, "http://x/");
  switch (url.pathname) {
    case "/config":
      return { features: { people_overview: on, technical_map: technical } };
    case "/admin/people": {
      const q = url.searchParams.get("q") ?? "";
      const people = rows.filter((p) => p.email.includes(q));
      return { total: q ? people.length : 40, people };
    }
    case "/admin/people/u1":
      return one;
    case "/admin/people/u1/timeline":
      return timeline;
    case "/admin/people/u1/landscape":
      return landscape();
    case "/admin/people/u1/landscape/period":
      return land.period();
  }
  throw new ApiRequestError(404, { code: "not_found", message: path });
}

beforeEach(() => {
  on = true;
  technical = false;
  one = person();
  rows = [
    person(),
    person({
      user_id: "u2",
      email: "bo@example.com",
      name: null,
      last_active_at: ago(20),
      active_days: [],
      sessions_done: 9,
      program: null,
      finished: [],
      landscape: null,
      clinic: "Studio Uno",
      open: false,
    }),
    person({
      user_id: "u3",
      email: "cleo@example.com",
      name: null,
      last_active_at: null,
      active_days: [],
      sessions_done: 0,
      rounds: 0,
      games_played: 0,
      recordings: 0,
      program: null,
      finished: [],
      landscape: null,
    }),
  ];
  landscape = () => land.landscape;
  search.mockReturnValue(new URLSearchParams());
  get.mockImplementation(async (path: string) => answer(path));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <IntlEn>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </IntlEn>
  );
}
const asked = () => get.mock.calls.map(([path]) => String(path));
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);

test("the list: who, their days in words, how far they are, and nobody's judgement", async () => {
  show(<AdminPeoplePage />);
  await screen.findByRole("link", { name: "Ada Bianchi" });
  const [ada, bo, cleo] = screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent);
  expect(ada).toContain("ada@example.com");
  expect(ada).toContain("Notebook 1 · page 3");
  expect(ada).toContain("week 3 of 52");
  expect(ada).toContain("32 min");
  expect(ada).toContain(t.hasMap);
  expect(bo).toContain("followed by Studio Uno");
  expect(bo).toContain(t.noProgram);
  expect(cleo).toContain("never");
  expect(
    screen.getByRole("img", { name: /^Active on 2 days of the last 28, the/ })
  ).toBeTruthy();
  expect(screen.getAllByRole("img", { name: t.days.none })).toHaveLength(2);
  // the backend holds more than the rows it sent: said, and the maps counted among them
  expect(screen.getByText("among the 3 most recently active")).toBeTruthy();
  expect(screen.getByText(/the 3 most recently active of 40/)).toBeTruthy();
});

test("rows that do not say how far somebody is: no column that would guess it", async () => {
  rows = rows.map((row) => ({
    ...row,
    program: undefined,
    finished: undefined,
    companion: undefined,
  }));
  show(<AdminPeoplePage />);
  await screen.findByRole("link", { name: "Ada Bianchi" });
  expect(screen.queryByText(t.head.point)).toBeNull();
  expect(screen.queryByText(t.noProgram)).toBeNull();
});

test("filters, order and search", async () => {
  show(<AdminPeoplePage />);
  await screen.findByRole("link", { name: "Ada Bianchi" });
  const press = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
  press(t.filter.quiet);
  expect(names()).toEqual(["bo@example.com"]);
  press(t.filter.notStarted);
  expect(names()).toEqual(["cleo@example.com"]);
  press(t.filter.all);
  fireEvent.change(screen.getByLabelText(t.order.label), {
    target: { value: "sessions" },
  });
  expect(names()).toEqual([
    "bo@example.com",
    "Ada Bianchi",
    "cleo@example.com",
  ]);
  fireEvent.change(screen.getByLabelText(t.search), {
    target: { value: "cleo" },
  });
  await waitFor(() => expect(names()).toEqual(["cleo@example.com"]));
  expect(asked()).toContain("admin/people?limit=500&q=cleo");
  // the figures above stay everybody's
  expect(screen.getByText("40")).toBeTruthy();
});

test("without the flag nothing is asked and the page says it is not open", async () => {
  on = false;
  show(<AdminPeoplePage />);
  expect(await screen.findByText(t.unavailable)).toBeTruthy();
  expect(asked()).toEqual(["config"]);
});

test("a person: how far they are and their games, read through the admin's door only", async () => {
  show(<PersonPage userId="u1" />);
  expect(
    await screen.findByRole("heading", { name: "Ada Bianchi" })
  ).toBeTruthy();
  expect(screen.getByText("Notebook 1 · page 3")).toBeTruthy();
  expect(screen.getByText("75% of the sessions due so far")).toBeTruthy();
  const game = (
    await screen.findByText(messages.therapy.families.cucina)
  ).closest("tr")!;
  expect(within(game).getByText("4")).toBeTruthy();
  expect(screen.getByRole("heading", { name: t.weeks.title })).toBeTruthy();
  expect(asked().filter((p) => p.startsWith("subjects/"))).toEqual([]);
  expect(write).not.toHaveBeenCalled();
});

test("their sessions, with no way into a recording or its notes", async () => {
  search.mockReturnValue(new URLSearchParams("tab=sessions"));
  show(<PersonPage userId="u1" />);
  const [first] = await screen.findAllByRole("button", { name: "none" });
  fireEvent.click(first);
  expect(screen.queryByRole("button", { name: /note/i })).toBeNull();
  expect(screen.queryByText(messages.clinic.sessions.notesHint)).toBeNull();
  expect(screen.queryByText(messages.clinic.sessions.new)).toBeNull();
});

test("their landscape with every trail, and the technical map without the signal", async () => {
  technical = true;
  search.mockReturnValue(new URLSearchParams("tab=map"));
  show(<PersonPage userId="u1" />);
  expect(await screen.findByText("3 trails drawn")).toBeTruthy();
  await screen.findByRole("img", { name: /Time spent around each place/ });
  const trail = await screen.findByLabelText(messages.technicalMap.trail.label);
  fireEvent.change(trail, {
    target: { value: land.sessions[0].recording_id },
  });
  expect(await screen.findByRole("slider")).toBeTruthy();
  expect(screen.queryByText(messages.technicalMap.trail.hint)).toBeNull();
  // the sessions come from the timeline, and no recording is opened
  expect(asked()).toContain("admin/people/u1/timeline?weeks=52");
  expect(asked().filter((p) => /^(subjects|recordings)\//.test(p))).toEqual([]);
});

test("no map yet, a map being made, a failure: three answers, three sentences", async () => {
  search.mockReturnValue(new URLSearchParams("tab=map"));
  const refuse = (status: number, code: string) => () => {
    throw new ApiRequestError(status, { code, message: code });
  };
  landscape = refuse(409, "not_ready");
  show(<PersonPage userId="u1" />);
  expect(await screen.findByText(t.mapWaiting)).toBeTruthy();
  cleanup();
  one = person({ recordings: 0, landscape: null }); // plays, no headband
  show(<PersonPage userId="u1" />);
  expect(await screen.findByText(messages.clinic.map.none)).toBeTruthy();
  cleanup();
  landscape = refuse(403, "kept_by_clinic");
  show(<PersonPage userId="u1" />);
  expect(await screen.findByText(t.kept.textNoName)).toBeTruthy();
  cleanup();
  landscape = refuse(500, "internal");
  show(<PersonPage userId="u1" />);
  expect(await screen.findByRole("alert")).toBeTruthy();
});

test("a clinic's patient: how much they use the app, and their results are the clinic's", async () => {
  one = person({ open: false, clinic: "Studio Uno" });
  show(<PersonPage userId="u1" />);
  expect(await screen.findByText(t.kept.title)).toBeTruthy();
  expect(screen.getByText(/followed by Studio Uno\. Their/)).toBeTruthy();
  expect(screen.getByText("Notebook 1 · page 3")).toBeTruthy();
  expect(screen.queryByRole("navigation")).toBeNull();
  // nothing the backend would refuse is asked
  expect(asked().filter((p) => p.startsWith("admin/people/u1/"))).toEqual([]);
});

test("somebody who has not started: said, and nothing is asked that is not there", async () => {
  one = person({
    sessions_done: 0,
    rounds: 0,
    recordings: 0,
    last_active_at: null,
    active_days: [],
    program: null,
    finished: [],
    landscape: null,
  });
  show(<PersonPage userId="u1" />);
  expect(await screen.findByText(t.nothingYet)).toBeTruthy();
  expect(asked().filter((p) => p.startsWith("admin/people/u1/"))).toEqual([]);
});
