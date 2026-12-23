import { act, cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { OUTBOX_KEY } from "@/lib/sessionOutbox";
import HomePage from "./page";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, body?: unknown) => post(p, body),
  },
}));

const state: {
  workspace: { id: string; kind: string } | undefined;
  config: { isPending: boolean; data?: { features: Record<string, boolean> } };
} = { workspace: undefined, config: { isPending: true } };
vi.mock("@/lib/workspace", async (orig) => ({
  ...(await orig<typeof import("@/lib/workspace")>()),
  useCurrentWorkspace: () => state.workspace,
  useWorkspaceConfig: () => state.config,
}));
vi.mock("@/components/therapy/ClinicHome", () => ({
  ClinicHome: () => <p>clinic home</p>,
}));

function renderHome() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <HomePage />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue([]);
  post.mockReset().mockResolvedValue({});
  window.localStorage.removeItem(OUTBOX_KEY);
});
afterEach(() => cleanup());

test("a practice waits for its flags: no personal home, no recordings call", async () => {
  state.workspace = { id: "w1", kind: "practice" };
  state.config = { isPending: true };
  const view = renderHome();
  await act(() => new Promise((r) => setTimeout(r, 0)));
  expect(screen.queryByText(messages.home.start.title)).toBeNull();
  expect(screen.queryByText("clinic home")).toBeNull();
  // the app's flags are asked (`config`), the workspace's recordings are not
  expect(get).not.toHaveBeenCalledWith("recordings?workspace=w1");

  state.config = { isPending: false, data: { features: { therapy: true } } };
  view.rerender(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <HomePage />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  expect(await screen.findByText("clinic home")).toBeTruthy();
  expect(screen.queryByText(messages.home.start.title)).toBeNull();
  await act(() => new Promise((r) => setTimeout(r, 0)));
  // the app's flags are asked (`config`), the workspace's recordings are not
  expect(get).not.toHaveBeenCalledWith("recordings?workspace=w1");
});

test("a personal workspace opens on its own home without waiting for flags", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: true };
  renderHome();
  expect(await screen.findByText(messages.home.start.title)).toBeTruthy();
  await act(() => new Promise((r) => setTimeout(r, 0)));
  expect(get).toHaveBeenCalledWith("recordings?workspace=w0");
});

// --- the Free and Pro screens (plan V5 C3) ---------------------------------------------

const ON = { exercises: true, entitlements: true, programs: true };
const CARDS = [
  {
    slug: "garden-gate",
    version: "1.0.0",
    title: { en: "The garden gate" },
    summary: { en: "Open the gate to visitors, keep it shut for the fox." },
    paradigm: "go-no-go",
    domains: ["inhibition"],
    eeg_ready: true,
    sensory: {},
    base_url: "https://ex.test/garden-gate/1.0.0/",
    entry: "index.html",
  },
];
const PROGRAM = {
  enrolment_id: "e1",
  program: "calm-path",
  program_title: { en: "The calm path" },
  source: "default",
  starts_on: "2026-12-01",
  stage: "core",
  week: 2,
  weeks_total: 8,
  rhythm: { due: 3, done: 1, days: ["2026-12-08"] },
  week_complete: false,
  weeks_trained: 2,
  sessions_done: 4,
  last_session_on: "2026-12-08",
  next_booster_week: null,
  path: [
    { week: 1, stage: "core", starts_on: "2026-12-01", due: 3, done: 3 },
    { week: 2, stage: "core", starts_on: "2026-12-08", due: 3, done: 1 },
  ],
  organisation: null,
  today: {
    index: 1,
    minutes: 20,
    slots: [
      {
        exercise: "garden-gate",
        role: "warm_up",
        minutes: 5,
        available: true,
        version: "1.0.0",
        title: { en: "The garden gate" },
        level: 3,
        level_source: "staircase",
      },
      {
        exercise: "recipe",
        role: "core",
        minutes: 8,
        available: false,
        version: null,
        title: null,
        level: null,
        level_source: null,
      },
    ],
  },
  messages: [],
};

async function tierRequired() {
  const { ApiRequestError } = await import("@/lib/api");
  return new ApiRequestError(403, {
    code: "tier_required",
    message: "pro needed",
  });
}

function backend(
  tier: "free" | "pro" | "premium",
  program: unknown,
  features: Record<string, boolean> = ON,
  sessions: unknown = []
) {
  get.mockImplementation(async (path: string) => {
    if (path === "config") return { features };
    if (path === "me/entitlements")
      return {
        enabled: true,
        tier,
        grants: [],
        trial_available: tier === "free",
      };
    if (path === "me/program") {
      if (program instanceof Error) throw program;
      return program;
    }
    if (path === "exercises") return CARDS;
    if (path === "me/exercise-levels") return [];
    if (path.startsWith("sessions?mine=true")) {
      if (sessions instanceof Error) throw sessions;
      return sessions;
    }
    return [];
  });
}

test("Free: the games' trail and what Pro adds; no history asked", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  backend("free", await tierRequired());
  renderHome();
  // the APK's trail: today's games with one button, the week's card, every stop
  expect(
    await screen.findByRole("list", {
      name: messages.training.trail.todayLabel,
    })
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: messages.training.trail.start })
  ).toBeTruthy();
  expect(screen.getByText(messages.training.trail.week.title)).toBeTruthy();
  expect(screen.getByRole("button", { name: /The garden gate/ })).toBeTruthy();
  expect(get).toHaveBeenCalledWith("me/exercise-rounds");
  expect(screen.getByText(messages.training.pro.title)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: messages.training.pro.trial })
  ).toBeTruthy();
  // no program, no history, no headband card
  expect(screen.queryByText(messages.training.program.today)).toBeNull();
  expect(screen.queryByText(messages.home.recent.title)).toBeNull();
  expect(screen.queryByText(messages.home.start.title)).toBeNull();
  expect(get).not.toHaveBeenCalledWith("recordings?workspace=w0");
  expect(screen.queryByText(messages.home.sessions.title)).toBeNull();
  expect(get).not.toHaveBeenCalledWith(
    "sessions?mine=true&limit=10&workspace=w0"
  );
});

test("Pro: the path with today's session, the week's rhythm, then their history", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  backend("pro", PROGRAM);
  renderHome();
  expect(await screen.findByText(messages.training.program.today)).toBeTruthy();
  // the time of what will be played: the slot not published yet is not counted
  expect(screen.getByText("About 5 minutes.")).toBeTruthy();
  // one tap starts today's session (plan V5 M1): the card's one main button
  expect(
    screen
      .getByRole("link", { name: messages.training.program.start })
      .getAttribute("href")
  ).toBe("/today");
  expect(
    screen
      .getAllByRole("link")
      .filter((a) => a.getAttribute("href")?.startsWith("/exercises/"))
  ).toEqual([]);
  // a slot not published yet is said, not offered
  expect(screen.getByText(messages.training.program.notYet)).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "1 of 3 sessions this week" })
  ).toBeTruthy();
  expect(screen.getByText("2 weeks trained")).toBeTruthy();
  // no number of a level in the person's view
  expect(screen.queryByText(/level/i)).toBeNull();
  expect(await screen.findByText(messages.home.sessions.title)).toBeTruthy();
  // history is the sessions; recordings are Premium's and never asked for
  expect(get).toHaveBeenCalledWith("sessions?mine=true&limit=10&workspace=w0");
  expect(get).not.toHaveBeenCalledWith("recordings?workspace=w0");
  // the headband's card is Premium's, and so is every way to it (2026-12-09)
  expect(screen.queryByText(messages.home.start.title)).toBeNull();
  expect(screen.queryByText(messages.home.recent.title)).toBeNull();
  expect(screen.queryByText(messages.training.pro.title)).toBeNull();
  expect(
    screen
      .getByRole("link", { name: messages.home.sessions.emptyAction })
      .getAttribute("href")
  ).toBe("/exercises");
  expect(headbandLinks()).toEqual([]);
});

/** Every link on the page that leads to a Premium section. */
function headbandLinks(): string[] {
  return screen
    .queryAllByRole("link")
    .map((a) => a.getAttribute("href") ?? "")
    .filter((href) =>
      ["/protocols", "/media", "/recordings", "/landscape", "/library"].some(
        (p) => href === p || href.startsWith(`${p}/`)
      )
    );
}

const SESSION = {
  id: "s1",
  status: "done",
  capture: "none",
  title: "Today's session",
  recording_id: null,
  subject_id: "u1",
  protocol_id: null,
  protocol_version: null,
  seed: 1,
  n_events: 40,
  summary: {},
  started_at: "2026-12-08T10:00:00Z",
  ended_at: "2026-12-08T10:20:00Z",
  params: {
    program: { program: "calm-path", week: 2, index: 1, extra: false },
  },
  block_scores: [
    {
      kind: "exercise",
      exercise: "garden-gate@1.0.0",
      domains: ["inhibition"],
      measure: { name: "d_prime", higher_is_better: true, value: 1.84 },
      level_start: 3,
      level_end: 4,
    },
    {
      kind: "exercise",
      exercise: "recipe@1.0.0",
      domains: ["memory"],
      measure: { name: "span", higher_is_better: true, value: null },
      level_start: 2,
      level_end: 2,
    },
  ],
};

test("Pro's history: each session's date, week, exercises, measure and level", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  backend("pro", PROGRAM, ON, [
    SESSION,
    // a session still running is not history yet
    { ...SESSION, id: "s2", status: "running", title: "Running" },
  ]);
  renderHome();
  expect(await screen.findByText(messages.home.sessions.title)).toBeTruthy();
  const history = (await screen.findByText(/Week 2/)).closest("li")!;
  expect(history.textContent).toContain("Dec 8, 2026 · Week 2");
  // the catalogue's name, then the measure and where the level went
  await vi.waitFor(() =>
    expect(history.textContent).toContain("The garden gate")
  );
  expect(history.textContent).toContain("Accuracy 1.8 · a level up");
  // an exercise no longer in the catalogue falls back to its slug; no value, no score
  expect(history.textContent).toContain("recipe");
  expect(history.textContent).toContain("same level");
  expect(history.textContent).not.toContain("Score");
  expect(screen.queryByText("Running")).toBeNull();
  expect(headbandLinks()).toEqual([]);
});

test("Pro's history says so when the sessions cannot be loaded", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  backend("pro", PROGRAM, ON, new Error("boom"));
  renderHome();
  expect(
    await screen.findByText(messages.home.sessions.loadFailed)
  ).toBeTruthy();
});

test("Premium keeps the headband's card beside the path", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  backend("premium", { ...PROGRAM, today: null, week_complete: true });
  renderHome();
  expect(
    await screen.findByText(messages.training.program.weekDone)
  ).toBeTruthy();
  // more is never refused, only not asked for: one more session, a quieter button
  expect(
    screen
      .getByRole("link", { name: messages.training.program.extra })
      .getAttribute("href")
  ).toBe("/today");
  expect(
    screen
      .getByRole("link", { name: messages.training.program.playMore })
      .getAttribute("href")
  ).toBe("/exercises");
  expect(screen.getByText(messages.home.start.title)).toBeTruthy();
  expect(screen.getByText(messages.home.recent.title)).toBeTruthy();
  expect(headbandLinks()).toContain("/protocols");
});

test("with the entitlements flag off the home is as before, and asks no tier", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  backend("free", await tierRequired(), {
    exercises: true,
    programs: true,
  });
  renderHome();
  expect(await screen.findByText(messages.home.start.title)).toBeTruthy();
  await act(() => new Promise((r) => setTimeout(r, 0)));
  expect(get).toHaveBeenCalledWith("recordings?workspace=w0");
  expect(get).not.toHaveBeenCalledWith("me/entitlements");
  expect(get).not.toHaveBeenCalledWith("me/program");
  expect(screen.queryByText(messages.training.suggestion.eyebrow)).toBeNull();
});

test("after a session today the path says today is done, and only offers the next", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  // the backend already names the week's next session as "today"
  backend("pro", { ...PROGRAM, last_session_on: today });
  renderHome();
  expect(
    await screen.findByText(messages.training.program.doneToday)
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: messages.training.program.extra })
      .getAttribute("href")
  ).toBe("/today");
  // not asked again: no main button, and the next session is not laid out
  expect(
    screen.queryByRole("link", { name: messages.training.program.start })
  ).toBeNull();
  expect(screen.queryByText("The garden gate")).toBeNull();
  expect(
    screen.getByRole("img", { name: "1 of 3 sessions this week" })
  ).toBeTruthy();
});

test("a week that asks for nothing offers no session, and no slot published offers no start", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  // between boosters: nothing due, so nothing to start, not even one more
  backend("pro", {
    ...PROGRAM,
    stage: "between",
    today: null,
    week_complete: false,
    rhythm: { due: 0, done: 0, days: [] },
  });
  const view = renderHome();
  expect(
    await screen.findByRole("link", {
      name: messages.training.program.playMore,
    })
  ).toBeTruthy();
  expect(
    screen.queryByRole("link", { name: messages.training.program.extra })
  ).toBeNull();
  expect(
    screen.queryByRole("link", { name: messages.training.program.start })
  ).toBeNull();
  view.unmount();

  backend("pro", {
    ...PROGRAM,
    today: {
      ...PROGRAM.today,
      slots: PROGRAM.today.slots.filter((slot) => !slot.available),
    },
  });
  renderHome();
  expect(await screen.findByText("About 20 minutes.")).toBeTruthy();
  expect(
    screen.queryByRole("link", { name: messages.training.program.start })
  ).toBeNull();
});

test("a session's ending still held on this device is delivered before the home reads the program", async () => {
  state.workspace = { id: "w0", kind: "personal" };
  state.config = { isPending: false, data: { features: {} } };
  // a finished session whose save never got through (no connection, a sign-in that
  // ran out, the page closed): the home is where the person comes back to
  window.localStorage.setItem(
    OUTBOX_KEY,
    JSON.stringify([
      {
        sessionId: "s1",
        summary: { "1-garden-gate": { level: 3 } },
        aborted: false,
        progress: { finishSent: true },
        events: [],
        heldAt: Date.now(),
      },
    ])
  );
  backend("pro", PROGRAM);
  renderHome();
  expect(await screen.findByText(messages.training.program.today)).toBeTruthy();
  expect(post.mock.calls).toEqual([
    [
      "sessions/s1/finish",
      { summary: { "1-garden-gate": { level: 3 } }, aborted: false },
    ],
  ]);
  // the program was read after it, so it already counts the session
  const read = get.mock.calls.findIndex(([path]) => path === "me/program");
  expect(post.mock.invocationCallOrder[0]).toBeLessThan(
    get.mock.invocationCallOrder[read]
  );
  expect(window.localStorage.getItem(OUTBOX_KEY)).toBeNull();
});
