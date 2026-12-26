import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import it from "../../../messages/it.json";
import { ApiRequestError } from "@/lib/api";
import { OUTBOX_KEY, SAVE_TIMEOUT_MS, heldEndings } from "@/lib/sessionOutbox";
import { TodaySession } from "./TodaySession";
import { leadsTo } from "@/test/leads";

const get = vi.fn();
const post = vi.fn();
/** Whether the page is being kept from a redirect to sign in, and how often it asked. */
const stay = { held: 0, asked: 0 };
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  stayOnLostSignIn: () => {
    stay.held += 1;
    stay.asked += 1;
    let released = false;
    return () => {
      if (!released) stay.held -= 1;
      released = true;
    };
  },
  api: {
    get: (p: string) => get(p),
    post: (p: string, body?: unknown, options?: unknown) =>
      post(p, body, options),
  },
}));

const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
}));

interface Ctx {
  config: unknown;
  stepId: string;
  phase: string;
  seed: number;
  pausable?: boolean;
  appearance?: string;
  leaveLabel?: string;
  emit: (draft: {
    label: string;
    kind: string;
    meta?: Record<string, unknown>;
  }) => void;
  onComplete: (result: {
    stepId: string;
    taskKind: string;
    summary: Record<string, unknown>;
  }) => void;
}
const seen: Partial<Ctx>[] = [];
/** The level the next round ends on, as the exercise's staircase would report it. */
let endLevel = 3;
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: {
    Renderer: (ctx: Ctx) => {
      if (seen.at(-1)?.stepId !== ctx.stepId) seen.push(ctx);
      const exercise = (ctx.config as { exercise: string }).exercise;
      const end = (summary: Record<string, unknown>) =>
        ctx.onComplete({
          stepId: ctx.stepId,
          taskKind: "exercise",
          summary: { exercise, ...summary },
        });
      return (
        <>
          <p>playing {ctx.stepId}</p>
          <button
            type="button"
            onClick={() =>
              ctx.emit({
                label: "stimulus",
                kind: "stimulus",
                meta: { trial_id: 1 },
              })
            }
          >
            a trial
          </button>
          <button
            type="button"
            onClick={() =>
              ctx.emit({ label: "round_result", kind: "stimulus", meta: {} })
            }
          >
            round over
          </button>
          <button
            type="button"
            onClick={() => end({ d_prime: 2.1, level: endLevel })}
          >
            end of round
          </button>
          <button
            type="button"
            onClick={() => end({ left: true, events: 4, dropped: 0 })}
          >
            leave the game
          </button>
          <button type="button" onClick={() => end({ unavailable: "failed" })}>
            cannot open
          </button>
        </>
      );
    },
  },
}));

const s = en.training.session;

const PLAN = {
  id: "cc0bc353",
  version: 1,
  title: "Program session",
  startMarker: "session_start",
  endMarker: "session_end",
  steps: [
    {
      id: "1-garden-gate",
      kind: "exercise",
      label: "The garden gate",
      phase: "1-garden-gate",
      config: { exercise: "garden-gate@0.2.0", round_s: 120, level: 2 },
      block: {
        block_id: "1-garden-gate",
        node_path: "root/1-garden-gate",
        iteration: null,
        condition: "warm_up",
      },
    },
    {
      id: "2-post-office",
      kind: "exercise",
      label: "The post office",
      phase: "2-post-office",
      config: { exercise: "post-office@0.2.0", round_s: 420, level: 4 },
      block: {
        block_id: "2-post-office",
        node_path: "root/2-post-office",
        iteration: null,
        condition: "core",
      },
    },
  ],
};
const STARTED = {
  id: "s1",
  capture: "none",
  recording_id: null,
  upload: null,
  seed: 42,
  resolved_plan: PLAN,
  // the tree is there too, and must never be resolved or posted back
  definition: { schema: 2, root: { type: "sequence", children: [] } },
  extra: false,
  today: {
    index: 0,
    minutes: 16,
    slots: [
      {
        exercise: "garden-gate",
        role: "warm_up",
        minutes: 2,
        available: true,
        version: "0.2.0",
        title: { en: "The garden gate", it: "Il cancello del giardino" },
        level: 2,
        level_source: "staircase",
      },
      {
        exercise: "post-office",
        role: "core",
        minutes: 7,
        available: true,
        version: "0.2.0",
        title: { en: "The post office", it: "L'ufficio postale" },
        level: 4,
        level_source: "target",
      },
      {
        exercise: "recipe",
        role: "core",
        minutes: 7,
        available: false,
        version: null,
        title: null,
        level: null,
        level_source: null,
      },
    ],
  },
};
/** The person's program as `GET /me/program` gives it: today is the session to start. */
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
  path: [],
  organisation: null,
  today: STARTED.today,
  messages: [],
};
const WEEK_DONE = { ...PROGRAM, today: null, week_complete: true };

const CARDS = [
  {
    slug: "garden-gate",
    version: "0.2.0",
    title: { en: "The garden gate" },
    summary: { en: "Keep the fox out." },
    paradigm: "go-no-go",
    domains: ["inhibition"],
    eeg_ready: true,
    sensory: {},
    base_url: "https://ex.test/garden-gate/0.2.0/",
    entry: "index.html",
  },
];

const refused = (status: number, code: string) =>
  new ApiRequestError(status, { code, message: code });
/** The answer of any call once the sign-in has run out. */
const signedOut = () => refused(401, "unauthorized");

/**
 * The API as the session sees it. `program` is what `GET /me/program` answers; `start`
 * and `finish` answers are taken in order, the last one repeating.
 */
function backend({
  program = PROGRAM,
  start = [STARTED],
  finish = [],
  tier = "free",
  cards = CARDS,
}: {
  program?: unknown;
  start?: unknown[];
  finish?: unknown[];
  tier?: "free" | "pro";
  cards?: unknown[];
} = {}) {
  const starts = [...start];
  const finishes = [...finish];
  const answer = (queue: unknown[], fallback: unknown) => {
    const next = queue.length > 1 ? queue.shift() : (queue[0] ?? fallback);
    if (next instanceof Error) throw next;
    return next;
  };
  post.mockImplementation(async (path: string) => {
    if (path === "me/program/today/start") return answer(starts, STARTED);
    if (path === "sessions/s1/events") return { n_events: 1, n_parts: 1 };
    if (path === "sessions/s1/finish")
      return answer(finishes, { id: "s1", status: "done" });
    throw new Error(`unexpected POST ${path}`);
  });
  get.mockImplementation(async (path: string) => {
    if (path === "me/program") {
      if (program instanceof Error) throw program;
      return program;
    }
    if (path === "exercises") return cards;
    if (path === "me/exercise-levels") return [];
    if (path === "me/entitlements")
      return {
        enabled: true,
        tier,
        grants: [],
        trial_available: tier === "free",
      };
    throw new Error(`unexpected GET ${path}`);
  });
}

/** When `GET /me/program` was asked, among all the calls. */
const programReads = () =>
  get.mock.calls.flatMap(([p], i) =>
    p === "me/program" ? [get.mock.invocationCallOrder[i]] : []
  );
const posts = (path: string) =>
  post.mock.calls.filter(([p]) => p === path).map(([, body]) => body);
const starts = () => posts("me/program/today/start");
const finishes = () =>
  posts("sessions/s1/finish") as {
    summary: Record<string, Record<string, unknown>>;
    aborted: boolean;
  }[];
/** Every event the session received, in the order it was sent. */
const events = () =>
  (
    posts("sessions/s1/events") as {
      events: { type: string; payload: Record<string, unknown> }[];
    }[]
  ).flatMap((b) => b.events);

function renderToday({
  locale = "en",
  strict = false,
  props = {},
}: {
  locale?: "en" | "it";
  strict?: boolean;
  props?: Partial<Parameters<typeof TodaySession>[0]>;
} = {}) {
  const client = new QueryClient({
    // the program's own retry rule stands; it only does not wait between tries here
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  const tree = (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "en" ? en : it}
    >
      <QueryClientProvider client={client}>
        <TodaySession backHref="/today" {...props} />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  return { client, ...render(strict ? <StrictMode>{tree}</StrictMode> : tree) };
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const tick = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
/** Tap a button once it is there. */
const tap = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
/** From the first screen into the first exercise. */
async function go(label = s.go) {
  fireEvent.click(await screen.findByRole("button", { name: label }));
  await screen.findByText(/^playing /);
}

/** The screen's one message, which must hold the focus when its screen appears. */
const heading = (name: string) => screen.findByRole("heading", { name });
const focused = () => document.activeElement;
/** What a screen reader was last told the app is doing. */
const announced = () => screen.getByRole("status").textContent;
/** The lines on screen with these words, the reader's own status node left out. */
const shown = (text: string) =>
  screen.queryAllByText(text).filter((el) => el.getAttribute("role") === null);
/** Whether the screen's message, once there, is what holds the focus. */
const holdsFocus = async (name: string) => {
  const title = await heading(name);
  // given by an effect, which on a busy machine runs a moment after the title is there
  await waitFor(() => expect(title).toBe(document.activeElement));
  return true;
};
/** The person stopped: said to be fine, and closed by them, never by itself. */
async function saidEnough() {
  expect(await heading(s.enoughTitle)).toBeTruthy();
  leadsTo(push, s.close, "/today");
  expect(replace).not.toHaveBeenCalled();
}
/** Play the two exercises of the plan to their end. */
async function playThrough() {
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.next);
  click("end of round");
}

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  replace.mockReset();
  seen.length = 0;
  endLevel = 3;
  stay.held = 0;
  stay.asked = 0;
  window.localStorage.clear();
  // the shell read `/auth/me` before any session: it is known whose this is
  window.localStorage.setItem("bt-account", "u1");
  backend();
});
afterEach(async () => {
  // a screen that goes hands its unsaved ending to the outbox, which tries at once:
  // with the API answering, so that no try is left hanging into the next test
  vi.useRealTimers();
  backend();
  cleanup();
  await tick();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

test("one tap starts the session; each exercise in order, a pause the person ends, the levels at finish, well done", async () => {
  const { client, container } = renderToday();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  // while the program is being read, nothing to press
  expect(screen.getByRole("status").textContent).toBe(s.starting);
  expect(await screen.findByRole("heading", { name: s.title })).toBeTruthy();
  // what will be played, by name, and about how long: the slot not published yet is
  // neither named nor counted
  expect(screen.getByText("The garden gate")).toBeTruthy();
  expect(screen.getByText("The post office")).toBeTruthy();
  expect(screen.queryByText(/recipe/)).toBeNull();
  expect(screen.getByText("About 9 minutes.")).toBeTruthy();
  expect(screen.queryByText(/level/i)).toBeNull();
  // opening the screen starts nothing: no session, nothing played, nothing on a timeline
  await tick();
  expect(post).not.toHaveBeenCalled();
  expect(seen).toHaveLength(0);

  click(s.go);
  expect(await screen.findByText("playing 1-garden-gate")).toBeTruthy();
  expect(starts()).toHaveLength(1);
  // the plan's step exactly as the server wrote it, its starting level included, on the
  // app's own ground and with the person's pause
  expect(seen[0].config).toBe(PLAN.steps[0].config);
  expect(seen[0]).toMatchObject({
    stepId: "1-garden-gate",
    phase: "1-garden-gate",
    pausable: true,
    appearance: "light",
  });
  expect(
    screen.getByRole("region", { name: "The garden gate" }).className
  ).toContain("bg-[#F4EEE3]");
  click("a trial");
  click("end of round");

  // the pause between two: it names what comes next and waits for the person
  expect(
    await screen.findByRole("heading", { name: s.pauseTitle })
  ).toBeTruthy();
  expect(
    screen.getByText("Next comes The post office. Carry on when you are ready.")
  ).toBeTruthy();
  expect(container.textContent).not.toMatch(/\d/);
  await act(() => new Promise<void>((r) => setTimeout(r, 60)));
  expect(screen.queryByText(/^playing/)).toBeNull();
  expect(seen).toHaveLength(1);

  endLevel = 5;
  click(s.next);
  expect(screen.getByText("playing 2-post-office")).toBeTruthy();
  expect(seen[1].config).toBe(PLAN.steps[1].config);
  // each step has its own seed, derived from the session's
  expect(seen[1].seed).not.toBe(seen[0].seed);
  click("end of round");

  expect(
    await screen.findByRole("heading", { name: s.doneTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.doneText)).toBeTruthy();
  // no score, no level, no number in the person's view
  expect(container.textContent).not.toMatch(/\d/);
  leadsTo(push, s.done, "/today");

  // finished, not aborted, with each step's summary and the level it ended on
  expect(finishes()).toEqual([
    {
      summary: {
        "1-garden-gate": {
          exercise: "garden-gate@0.2.0",
          d_prime: 2.1,
          level: 3,
        },
        "2-post-office": {
          exercise: "post-office@0.2.0",
          d_prime: 2.1,
          level: 5,
        },
      },
      aborted: false,
    },
  ]);
  // the timeline a run posts: the plan's markers and a block around each exercise
  expect(events().map((e) => e.type)).toEqual([
    "session_start",
    "block_start",
    "stimulus",
    "block_end",
    "block_start",
    "block_end",
    "session_end",
  ]);
  expect(events()[2].payload).toMatchObject({
    block_id: "1-garden-gate",
    step_id: "1-garden-gate",
    condition: "warm_up",
    protocol_id: "cc0bc353",
    t_session_estimated: true,
    trial_id: 1,
  });
  expect(events()[4].payload.block_id).toBe("2-post-office");
  // the plan is the server's: none is posted back, and nothing else is asked
  expect(new Set(post.mock.calls.map(([p]) => p))).toEqual(
    new Set([
      "me/program/today/start",
      "sessions/s1/events",
      "sessions/s1/finish",
    ])
  );
  // the home's circles and the levels are asked again: the program, read once for the
  // first screen, is read a second time, and nothing else ever is
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["me"] });
  expect(
    get.mock.calls.map(([p]) => p).filter((p) => p.startsWith("me/"))
  ).toEqual(["me/program", "me/program"]);
  expect(replace).not.toHaveBeenCalled();
});

test("looking and going back starts nothing and leaves nothing behind", async () => {
  const view = renderToday({ strict: true });
  await screen.findByRole("heading", { name: s.title });
  leadsTo(push, s.back, "/today");
  await tick();
  view.unmount();
  await tick();
  expect(post).not.toHaveBeenCalled();
});

test("while the session is being started the button waits: a second tap starts no second session", async () => {
  let answer: (started: unknown) => void = () => undefined;
  post.mockImplementation(async (path: string) => {
    if (path === "me/program/today/start")
      return new Promise((resolve) => (answer = resolve));
    return { n_events: 1, n_parts: 1 };
  });
  renderToday();
  const button = await screen.findByRole("button", { name: s.go });
  fireEvent.click(button);
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("status").textContent).toBe(s.starting);
  fireEvent.click(button);
  await act(async () => answer(STARTED));
  expect(await screen.findByText("playing 1-garden-gate")).toBeTruthy();
  expect(starts()).toHaveLength(1);
});

test("leaving an exercise from its pause ends the session with what was done, and leads home without a well done", async () => {
  renderToday();
  await go();
  click("end of round");
  await screen.findByRole("heading", { name: s.pauseTitle });
  click(s.next);
  click("leave the game");

  await saidEnough();
  expect(screen.queryByText(s.doneTitle)).toBeNull();
  // the exercise played to its end keeps its level; the one left reports none
  expect(finishes()).toEqual([
    {
      summary: {
        "1-garden-gate": {
          exercise: "garden-gate@0.2.0",
          d_prime: 2.1,
          level: 3,
        },
        "2-post-office": {
          exercise: "post-office@0.2.0",
          left: true,
          events: 4,
          dropped: 0,
        },
      },
      aborted: true,
    },
  ]);
  const sent = events();
  expect(sent.map((e) => e.type).slice(-3)).toEqual([
    "block_start",
    "block_end",
    "run_aborted",
  ]);
  expect(sent.at(-2)!.payload).toMatchObject({
    block_id: "2-post-office",
    ended_by: "user",
  });
  expect(sent.at(-1)!.payload).toMatchObject({
    step_id: "2-post-office",
    step_index: 1,
    reason: "user",
  });
  expect(sent.map((e) => e.type)).not.toContain("session_end");
});

test("stopping between two exercises is always fine: what was done is kept, then home", async () => {
  renderToday();
  await go();
  click("end of round");
  await screen.findByRole("heading", { name: s.pauseTitle });
  click(s.stop);

  await saidEnough();
  expect(screen.queryByText(s.doneTitle)).toBeNull();
  expect(finishes()).toEqual([
    {
      summary: {
        "1-garden-gate": {
          exercise: "garden-gate@0.2.0",
          d_prime: 2.1,
          level: 3,
        },
      },
      aborted: true,
    },
  ]);
  expect(events().at(-1)).toMatchObject({
    type: "run_aborted",
    payload: { next_step_id: "2-post-office", step_index: 1, reason: "user" },
  });
  expect(seen).toHaveLength(1);
});

test("walking away mid-exercise closes the session with its timeline", async () => {
  const view = renderToday();
  await go();
  click("a trial");
  view.unmount();
  await tick();
  expect(finishes()).toEqual([{ summary: {}, aborted: true }]);
  expect(events().map((e) => e.type)).toEqual([
    "session_start",
    "block_start",
    "stimulus",
    "block_end",
    "run_aborted",
  ]);
  expect(events().at(-2)!.payload.ended_by).toBe("user");
});

test("leaving while the session is still being started closes it once it exists", async () => {
  let answer: (started: unknown) => void = () => undefined;
  post.mockImplementation(async (path: string) => {
    if (path === "me/program/today/start")
      return new Promise((resolve) => (answer = resolve));
    return { id: "s1", status: "aborted" };
  });
  const view = renderToday();
  await tap(s.go);
  view.unmount();
  await act(async () => answer(STARTED));
  await tick();
  expect(finishes()).toEqual([{ summary: {}, aborted: true }]);
  expect(seen).toHaveLength(0);
});

test("a session that ended is not closed a second time when its screen goes", async () => {
  const view = renderToday();
  await go();
  click("end of round");
  await screen.findByRole("heading", { name: s.pauseTitle });
  click(s.next);
  click("end of round");
  await screen.findByRole("heading", { name: s.doneTitle });
  view.unmount();
  await tick();
  expect(finishes()).toHaveLength(1);
});

test("one more than the week asked for is said to be so, gently, at its start and at its end", async () => {
  backend({
    program: WEEK_DONE,
    start: [
      {
        ...STARTED,
        extra: true,
        resolved_plan: { ...PLAN, steps: [PLAN.steps[0]] },
      },
    ],
  });
  const { container } = renderToday();
  expect(
    await screen.findByRole("heading", { name: s.extraTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.extraText)).toBeTruthy();
  expect(container.textContent).not.toMatch(/\d/);
  await go();
  // a session of one exercise has no pause: its end is the session's
  click("end of round");
  expect(
    await screen.findByRole("heading", { name: s.doneTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.doneExtraText)).toBeTruthy();
  expect(finishes()[0].aborted).toBe(false);
});

test("in the dark appearance the session plays on black, in the reader's language", async () => {
  document.documentElement.dataset.theme = "dark";
  renderToday({
    locale: "it",
  });
  expect(
    await screen.findByRole("heading", { name: it.training.session.title })
  ).toBeTruthy();
  expect(screen.getByText("Il cancello del giardino")).toBeTruthy();
  expect(screen.getByText("Circa 9 minuti.")).toBeTruthy();
  await go(it.training.session.go);
  expect(seen[0].appearance).toBe("dark");
  expect(
    screen.getByRole("region", { name: "Il cancello del giardino" }).className
  ).toContain("bg-black");
  click("end of round");
  expect(
    await screen.findByText(
      "Poi viene L'ufficio postale. Continua quando vuoi."
    )
  ).toBeTruthy();
  click(it.training.session.stop);
  expect(await heading(it.training.session.enoughTitle)).toBeTruthy();
});

test("a hidden page and its return are on the timeline, and what the sink holds goes at once", async () => {
  renderToday();
  await heading(s.title);
  // before the run begins there is no timeline to write on, and nothing to send
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
  expect(post).not.toHaveBeenCalled();
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => false,
  });
  try {
    await go();
    click("a trial");
    // a tablet may end the page from here without another word: nothing waits for
    // the batch to fill
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(events().map((e) => e.type)).toEqual([
      "session_start",
      "block_start",
      "stimulus",
      "visibility_hidden",
    ]);
    // without Web Locks nothing can tell a dead page from a hidden one: no ending is
    // written for a session that may well go on
    expect(heldEndings()).toEqual([]);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    click("end of round");
    await heading(s.pauseTitle);
    expect(
      events()
        .map((e) => e.type)
        .slice(4)
    ).toEqual(["visibility_visible", "block_end"]);
    expect(finishes()).toEqual([]);
  } finally {
    Reflect.deleteProperty(document, "hidden");
  }
});

test("a page closed mid-session sends its ending, levels included, in one request that may outlive it", async () => {
  renderToday();
  await go();
  click("a trial");
  click("end of round");
  await heading(s.pauseTitle);
  click(s.next);
  click("a trial");
  post.mockClear();
  window.dispatchEvent(new Event("pagehide"));

  // one finish, aborted, with the level of the exercise played to its end and the
  // events no batch had delivered inside it
  expect(post).toHaveBeenCalledTimes(1);
  const [path, body, options] = post.mock.calls[0] as [
    string,
    {
      summary: Record<string, unknown>;
      aborted: boolean;
      events: { type: string; payload: Record<string, unknown> }[];
    },
    unknown,
  ];
  expect(path).toBe("sessions/s1/finish");
  expect(options).toEqual({ keepalive: true, lostSignIn: "throw" });
  expect(body.aborted).toBe(true);
  expect(body.summary).toEqual({
    "1-garden-gate": { exercise: "garden-gate@0.2.0", d_prime: 2.1, level: 3 },
  });
  expect(body.events.map((e) => e.type)).toEqual([
    "block_start",
    "stimulus",
    "block_end",
    "run_aborted",
  ]);
  expect(body.events.at(-2)!.payload).toMatchObject({
    block_id: "2-post-office",
    ended_by: "user",
  });
  // and it is kept on the device, should that request never arrive
  await tick();
  expect(heldEndings()).toEqual([]); // answered here: let go
});

test("a page closed mid-session whose last request never arrives is delivered at the next opening", async () => {
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  // the page dies as it sends: its last request goes nowhere
  post.mockRejectedValue(new TypeError("Failed to fetch"));
  window.dispatchEvent(new Event("pagehide"));
  await tick();
  expect(heldEndings()).toMatchObject([
    {
      sessionId: "s1",
      aborted: true,
      summary: { "1-garden-gate": { level: 3 } },
    },
  ]);
  // the browser comes back later: a new page, the same device
  view.unmount();
  await tick();
  expect(window.localStorage.getItem(OUTBOX_KEY)).toContain('"s1"');
  post.mockClear();
  get.mockClear();
  backend();
  renderToday();
  await heading(s.title);
  // delivered before the program was read, then let go
  expect(finishes()).toEqual([
    {
      summary: {
        "1-garden-gate": {
          exercise: "garden-gate@0.2.0",
          d_prime: 2.1,
          level: 3,
        },
      },
      aborted: true,
    },
  ]);
  const order = [
    ...post.mock.invocationCallOrder.map((n) => [n, "post"] as const),
    ...programReads().map((n) => [n, "get"] as const),
  ].sort(([x], [y]) => x - y);
  expect(order.at(-1)![1]).toBe("get");
  expect(order[0][1]).toBe("post");
  expect(heldEndings()).toEqual([]);
});

test("where the browser can tell a dead page from a hidden one, a hidden session keeps its ending for the next opening", async () => {
  // the part of Web Locks the outbox uses: one holder per name
  const held = new Set<string>();
  vi.stubGlobal("navigator", {
    ...navigator,
    locks: {
      request: async (
        name: string,
        a: unknown,
        b?: (lock: object | null) => Promise<unknown>
      ) => {
        const callback = (typeof a === "function" ? a : b) as (
          lock: object | null
        ) => Promise<unknown>;
        if (held.has(name)) return callback(null);
        held.add(name);
        try {
          return await callback({ name });
        } finally {
          held.delete(name);
        }
      },
    },
  });
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => true,
  });
  try {
    renderToday();
    await go();
    click("end of round");
    await heading(s.pauseTitle);
    expect(held).toEqual(new Set(["bt-session-s1"]));
    document.dispatchEvent(new Event("visibilitychange"));
    // put away, perhaps for good: the ending as it stands, marked as a live page's
    expect(heldEndings()).toMatchObject([
      {
        sessionId: "s1",
        aborted: true,
        live: true,
        summary: { "1-garden-gate": { level: 3 } },
      },
    ]);
    expect(finishes()).toEqual([]);
    // the person is back: the session goes on, and nothing is waiting to end it
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(heldEndings()).toEqual([]);
    click(s.next);
    click("end of round");
    await heading(s.doneTitle);
    expect(finishes()).toHaveLength(1);
    expect(finishes()[0].aborted).toBe(false);
    // saved: the page lets go of the session
    await waitFor(() => expect(held.size).toBe(0));
  } finally {
    Reflect.deleteProperty(document, "hidden");
  }
});

test("a day that asks for nothing is said kindly, with an exercise to play freely", async () => {
  // between boosters: no session of the day, and the week is not one to add to
  backend({ program: { ...PROGRAM, today: null, stage: "between" } });
  renderToday();
  expect(
    await screen.findByRole("heading", { name: s.noSessionTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.noSessionText)).toBeTruthy();
  expect(
    (
      await screen.findByRole("link", { name: "Play The garden gate" })
    ).getAttribute("href")
  ).toBe("/exercises/garden-gate?v=0.2.0");
  leadsTo(push, s.home, "/today");
  expect(screen.queryByRole("alert")).toBeNull();
  // nothing was started to find that out
  expect(post).not.toHaveBeenCalled();
});

test("exercises not published yet are said kindly; a client plays freely in their own shell", async () => {
  backend({
    program: {
      ...PROGRAM,
      today: {
        ...PROGRAM.today,
        slots: PROGRAM.today.slots.filter((slot) => !slot.available),
      },
    },
  });
  renderToday();
  expect(
    await screen.findByRole("heading", { name: s.notReadyTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.notReadyText)).toBeTruthy();
  expect(
    (
      await screen.findByRole("link", { name: "Play The garden gate" })
    ).getAttribute("href")
  ).toBe("/exercises/garden-gate?v=0.2.0");
  expect(post).not.toHaveBeenCalled();
});

test("the server's own no to the start is said the same way", async () => {
  for (const [code, title] of [
    ["no_session_today", s.noSessionTitle],
    ["nothing_to_play", s.notReadyTitle],
  ]) {
    backend({ start: [refused(409, code)] });
    const view = renderToday();
    await tap(s.go);
    expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
    expect(
      await screen.findByRole("link", { name: "Play The garden gate" })
    ).toBeTruthy();
    expect(finishes()).toHaveLength(0);
    view.unmount();
    post.mockClear();
  }
});

test("with no exercise to play here the way home is the one button", async () => {
  backend({
    program: { ...PROGRAM, today: null },
    cards: [{ ...CARDS[0], base_url: null }],
  });
  renderToday();
  await screen.findByRole("heading", { name: s.noSessionTitle });
  await screen.findByRole("button", { name: s.home });
  leadsTo(push, s.home, "/today");
  expect(screen.queryByRole("link", { name: /^Play/ })).toBeNull();
});

test("Free is told what Pro adds, and may still play an exercise", async () => {
  backend({ program: refused(403, "tier_required") });
  renderToday();
  expect(
    await screen.findByRole("heading", { name: s.tierTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.tierText)).toBeTruthy();
  expect(await screen.findByText(en.training.pro.title)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: en.training.pro.trial })
  ).toBeTruthy();
  expect(
    await screen.findByRole("link", { name: "Play The garden gate" })
  ).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
});

test("once Pro is theirs, on that very screen, today's session is there", async () => {
  backend({ program: refused(403, "tier_required") });
  const { client } = renderToday();
  await screen.findByRole("heading", { name: s.tierTitle });
  // the trial was taken: everything is asked again, and the program now answers
  backend({ tier: "pro" });
  await act(() => client.invalidateQueries());
  expect(await screen.findByRole("heading", { name: s.title })).toBeTruthy();
  expect(screen.getByRole("button", { name: s.go })).toBeTruthy();
});

test("a start refused for the tier, by someone who is Pro by now, is one tap from starting", async () => {
  backend({ tier: "pro", start: [refused(403, "tier_required"), STARTED] });
  renderToday();
  await tap(s.go);
  expect(await screen.findByText(s.proNow)).toBeTruthy();
  expect(screen.queryByText(s.tierTitle)).toBeNull();
  click(s.start);
  expect(await screen.findByText("playing 1-garden-gate")).toBeTruthy();
  expect(starts()).toHaveLength(2);
});

test("a program the carer has not finished setting up is said, with the way home", async () => {
  backend({ program: refused(404, "no_program") });
  const view = renderToday();
  expect(
    await screen.findByRole("heading", { name: s.waitingTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.waitingText)).toBeTruthy();
  leadsTo(push, s.home, "/today");
  view.unmount();

  // the clinic has not attested the person's consent yet: only the start knows
  backend({ start: [refused(409, "consent_not_attested")] });
  renderToday();
  await tap(s.go);
  expect(
    await screen.findByRole("heading", { name: s.waitingTitle })
  ).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("no connection when the page opens: said, with a retry that reads the program", async () => {
  backend({ program: new TypeError("Failed to fetch") });
  renderToday();
  expect(
    await screen.findByRole("heading", { name: s.failedTitle })
  ).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe(en.errors.network);
  leadsTo(push, s.home, "/today");
  backend();
  click(s.retry);
  expect(await screen.findByRole("heading", { name: s.title })).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
});

test("no connection at the tap: said, with a retry that starts the session", async () => {
  backend({ start: [new TypeError("Failed to fetch"), STARTED] });
  renderToday();
  await tap(s.go);
  expect(
    await screen.findByRole("heading", { name: s.failedTitle })
  ).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe(en.errors.network);
  click(s.retry);
  expect(await screen.findByText("playing 1-garden-gate")).toBeTruthy();
  expect(starts()).toHaveLength(2);
});

test("a session whose plan cannot be run here is closed, and offers no retry that could never succeed", async () => {
  backend({
    start: [
      {
        ...STARTED,
        resolved_plan: {
          ...PLAN,
          steps: [{ ...PLAN.steps[0], kind: "video" }],
        },
      },
    ],
  });
  renderToday();
  await tap(s.go);
  expect(await heading(s.failedTitle)).toBeTruthy();
  expect(screen.getByText(s.unplayableText)).toBeTruthy();
  // asking again would open another session just like it: only the way home, and an
  // exercise to play freely
  expect(screen.queryByRole("button", { name: s.retry })).toBeNull();
  expect(
    await screen.findByRole("link", { name: "Play The garden gate" })
  ).toBeTruthy();
  leadsTo(push, s.home, "/today");
  await waitFor(() =>
    expect(finishes()).toEqual([{ summary: {}, aborted: true }])
  );
  expect(starts()).toHaveLength(1);
  expect(seen).toHaveLength(0);
  expect(heldEndings()).toEqual([]);
});

test("whatever goes wrong after the start's answer, the screen does not stay on starting", async () => {
  // an answer this app cannot even read
  backend({
    start: [
      { id: "s1", capture: "none", resolved_plan: { ...PLAN, steps: 7 } },
    ],
  });
  renderToday();
  await tap(s.go);
  expect(await heading(s.failedTitle)).toBeTruthy();
  expect(screen.queryByRole("button", { name: s.go })).toBeNull();
  // the session it opened is closed rather than left running
  await waitFor(() =>
    expect(finishes()).toEqual([{ summary: {}, aborted: true }])
  );
});

test("a save that fails says so, keeps what was done and can be tried again", async () => {
  backend({
    finish: [new TypeError("Failed to fetch"), { id: "s1", status: "done" }],
  });
  renderToday();
  await go();
  click("end of round");
  await screen.findByRole("heading", { name: s.pauseTitle });
  click(s.next);
  click("end of round");

  expect(
    await screen.findByRole("heading", { name: s.unsavedTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.unsavedText)).toBeTruthy();
  expect(screen.queryByText(s.doneTitle)).toBeNull();
  const sentBefore = events().length;
  click(s.retry);
  expect(
    await screen.findByRole("heading", { name: s.doneTitle })
  ).toBeTruthy();
  // the same finish again, and no event a second time
  expect(finishes()).toHaveLength(2);
  expect(finishes()[1]).toEqual(finishes()[0]);
  expect(finishes()[1].aborted).toBe(false);
  expect(events()).toHaveLength(sentBefore);
});

test("a session in which no exercise could be opened is not one done", async () => {
  renderToday();
  await go();
  click("cannot open");
  await screen.findByRole("heading", { name: s.pauseTitle });
  click(s.next);
  click("cannot open");
  expect(
    await screen.findByRole("heading", { name: s.unplayedTitle })
  ).toBeTruthy();
  expect(screen.queryByText(s.doneTitle)).toBeNull();
  expect(finishes()[0].aborted).toBe(true);
  leadsTo(push, s.home, "/today");
});

// --- a session is never lost without a word (review of 2026-12-10) ---------------------

const BOTH_LEVELS = {
  summary: {
    "1-garden-gate": { exercise: "garden-gate@0.2.0", d_prime: 2.1, level: 3 },
    "2-post-office": { exercise: "post-office@0.2.0", d_prime: 2.1, level: 3 },
  },
  aborted: false,
};
/** Each event once, as the server would keep them: by its place in the run. */
const seqs = () => events().map((e) => (e as unknown as { seq: number }).seq);

test("not saved yet, then back home: the finished session is kept on the device and delivered at the next opening", async () => {
  backend({ finish: [new TypeError("Failed to fetch")] });
  const view = renderToday();
  await playThrough();
  await heading(s.unsavedTitle);
  // on this device, with both levels, before the person chooses anything
  expect(heldEndings()).toMatchObject([{ sessionId: "s1", ...BOTH_LEVELS }]);
  leadsTo(push, s.home, "/today");
  // "Back home": this screen goes, and the ending is tried once more on the way out
  const before = finishes().length;
  view.unmount();
  await tick();
  expect(finishes().length).toBe(before + 1);
  expect(heldEndings()).toMatchObject([{ sessionId: "s1", ...BOTH_LEVELS }]);

  // the connection is back; the person opens the app again (a new page, as after a
  // reload): delivered before the program is read, then let go
  backend();
  post.mockClear();
  get.mockClear();
  renderToday();
  await heading(s.title);
  expect(finishes()).toEqual([BOTH_LEVELS]);
  expect(post.mock.invocationCallOrder.at(-1)!).toBeLessThan(programReads()[0]);
  expect(heldEndings()).toEqual([]);
  expect(window.localStorage.getItem(OUTBOX_KEY)).toBeNull();
  // its events had all been delivered the first time: finish went alone
  expect(posts("sessions/s1/events")).toEqual([]);
});

test("a batch of events that fails is not lost and does not stop the session", async () => {
  let failing = true;
  const delivered: { type: string; seq: number }[] = [];
  post.mockImplementation(
    async (path: string, body: { events: { type: string; seq: number }[] }) => {
      if (path === "me/program/today/start") return STARTED;
      if (path === "sessions/s1/events") {
        if (failing) throw new TypeError("Failed to fetch");
        delivered.push(...body.events);
        return { n_events: delivered.length, n_parts: 1 };
      }
      return { id: "s1", status: "done" };
    }
  );
  renderToday();
  await go();
  // enough markers for a batch to go while the round is still being played
  for (let i = 0; i < 60; i++) click("a trial");
  await tick();
  expect(posts("sessions/s1/events").length).toBeGreaterThan(0);
  expect(delivered).toEqual([]);
  // the game goes on, and so does the session
  click("end of round");
  expect(await heading(s.pauseTitle)).toBeTruthy();
  failing = false;
  click(s.next);
  click("end of round");
  await heading(s.doneTitle);
  // every marker reached the server once, in order, the failed batch's included
  expect(delivered.map((e) => e.seq)).toEqual(
    Array.from({ length: delivered.length }, (_, i) => i)
  );
  expect(delivered.map((e) => e.type).filter((t) => t !== "stimulus")).toEqual([
    "session_start",
    "block_start",
    "block_end",
    "block_start",
    "block_end",
    "session_end",
  ]);
  expect(delivered.filter((e) => e.type === "stimulus")).toHaveLength(60);
  expect(finishes()).toEqual([BOTH_LEVELS]);
});

test("a batch that failed is not tried again with every marker", async () => {
  const real = post.getMockImplementation()!;
  post.mockImplementation(async (path: string, body: unknown) => {
    if (path === "sessions/s1/events") throw new TypeError("Failed to fetch");
    return real(path, body);
  });
  const now = vi.spyOn(performance, "now");
  try {
    now.mockReturnValue(1000);
    renderToday();
    await go();
    for (let i = 0; i < 60; i++) click("a trial");
    await tick();
    // one batch went and failed; the markers after it did not each ask again
    expect(posts("sessions/s1/events")).toHaveLength(1);
    for (let i = 0; i < 20; i++) click("a trial");
    await tick();
    expect(posts("sessions/s1/events")).toHaveLength(1);
    // a while later the next marker tries once more
    now.mockReturnValue(1000 + 10_001);
    click("a trial");
    await tick();
    expect(posts("sessions/s1/events")).toHaveLength(2);
  } finally {
    now.mockRestore();
  }
});

test("walking away between two exercises closes the session with what was done", async () => {
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  await tick();
  view.unmount();
  await tick();
  expect(finishes()).toEqual([
    {
      summary: {
        "1-garden-gate": {
          exercise: "garden-gate@0.2.0",
          d_prime: 2.1,
          level: 3,
        },
      },
      aborted: true,
    },
  ]);
  expect(events().at(-1)).toMatchObject({
    type: "run_aborted",
    payload: { next_step_id: "2-post-office", step_index: 1 },
  });
  // each event once
  expect(seqs()).toEqual(seqs().map((_, i) => i));
  expect(heldEndings()).toEqual([]);
});

test("walking away while a batch is in flight waits for it: nothing is sent over it, nothing twice", async () => {
  let land: () => void = () => undefined;
  const real = post.getMockImplementation()!;
  post.mockImplementation((path: string, body: unknown) =>
    path === "sessions/s1/events" && posts(path).length === 1
      ? new Promise((resolve) => {
          land = () => resolve({ n_events: 3, n_parts: 1 });
        })
      : real(path, body)
  );
  const view = renderToday();
  await go();
  click("end of round"); // the step's batch goes, and stays in flight
  await heading(s.pauseTitle);
  expect(posts("sessions/s1/events")).toHaveLength(1);
  view.unmount();
  await tick();
  // held on the device at once, and no second request beside the one in flight
  expect(heldEndings()).toMatchObject([{ sessionId: "s1", aborted: true }]);
  expect(posts("sessions/s1/events")).toHaveLength(1);
  expect(finishes()).toEqual([]);
  await act(async () => land());
  await waitFor(() => expect(finishes()).toHaveLength(1));
  // only what the batch had not carried is sent after it
  expect(events().map((e) => e.type)).toEqual([
    "session_start",
    "block_start",
    "block_end",
    "run_aborted",
  ]);
  expect(seqs()).toEqual([0, 1, 2, 3]);
  await waitFor(() => expect(heldEndings()).toEqual([]));
});

test("stopping whose save fails says so, and trying again leads home", async () => {
  backend({
    finish: [new TypeError("Failed to fetch"), { id: "s1", status: "aborted" }],
  });
  renderToday();
  await go();
  click("leave the game");
  expect(await heading(s.unsavedTitle)).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
  expect(heldEndings()).toMatchObject([{ sessionId: "s1", aborted: true }]);
  click(s.retry);
  await saidEnough();
  expect(finishes()).toHaveLength(2);
  expect(finishes()[1]).toMatchObject({ aborted: true });
  expect(heldEndings()).toEqual([]);
  expect(screen.queryByText(s.doneTitle)).toBeNull();
});

test("a whole session under React's strict mode: one start, one finish, every event once", async () => {
  renderToday({ strict: true });
  await playThrough();
  await heading(s.doneTitle);
  expect(starts()).toHaveLength(1);
  expect(finishes()).toEqual([BOTH_LEVELS]);
  expect(events().map((e) => e.type)).toEqual([
    "session_start",
    "block_start",
    "block_end",
    "block_start",
    "block_end",
    "session_end",
  ]);
  expect(seqs()).toEqual([0, 1, 2, 3, 4, 5]);
  expect(seen.map((ctx) => ctx.stepId)).toEqual([
    "1-garden-gate",
    "2-post-office",
  ]);
  expect(heldEndings()).toEqual([]);
});

test("every screen gives its one message the focus: a reader hears it, a held key presses nothing", async () => {
  backend({
    finish: [new TypeError("Failed to fetch"), { id: "s1", status: "done" }],
  });
  renderToday();
  expect(await holdsFocus(s.title)).toBe(true);
  await go();
  click("end of round");
  expect(await holdsFocus(s.pauseTitle)).toBe(true);
  click(s.next);
  click("end of round");
  expect(await holdsFocus(s.unsavedTitle)).toBe(true);
  click(s.retry);
  expect(await holdsFocus(s.doneTitle)).toBe(true);
  // never a button: Space or Enter still held from the game moves nothing on
  expect(focused()?.tagName).toBe("H1");
});

test("the screens that say no give their message the focus too", async () => {
  backend({ program: { ...PROGRAM, today: null } });
  let view = renderToday();
  expect(await holdsFocus(s.noSessionTitle)).toBe(true);
  view.unmount();

  backend({ program: refused(403, "tier_required") });
  view = renderToday();
  expect(await holdsFocus(s.tierTitle)).toBe(true);
  view.unmount();

  backend({ program: refused(404, "no_program") });
  view = renderToday();
  expect(await holdsFocus(s.waitingTitle)).toBe(true);
  view.unmount();

  backend({ start: [new TypeError("Failed to fetch")] });
  view = renderToday();
  await tap(s.go);
  expect(await holdsFocus(s.failedTitle)).toBe(true);
  view.unmount();

  backend();
  renderToday();
  await go();
  click("cannot open");
  await heading(s.pauseTitle);
  click(s.next);
  click("cannot open");
  expect(await holdsFocus(s.unplayedTitle)).toBe(true);
});

test("the sign-in running out mid-session takes nothing away: said, kept, and saved after signing in", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/today", search: "", assign });
  // from now on every write is refused: the cookie has run out
  const real = post.getMockImplementation()!;
  let out = false;
  post.mockImplementation(async (path: string, body: unknown) => {
    if (out && path.startsWith("sessions/")) throw signedOut();
    return real(path, body);
  });
  const view = renderToday();
  await go();
  out = true;
  click("a trial");
  click("end of round");
  // the game went on: the next exercise is offered as ever
  await heading(s.pauseTitle);
  click(s.next);
  click("end of round");

  expect(await heading(s.unsavedTitle)).toBeTruthy();
  expect(screen.getByText(s.unsavedSignedOut)).toBeTruthy();
  // trying again would only be refused again: the one button is to sign in, and it
  // comes back to the home, where what is held is delivered
  expect(screen.queryByRole("button", { name: s.retry })).toBeNull();
  expect(
    screen.getByRole("link", { name: s.signIn }).getAttribute("href")
  ).toBe("/login?from=%2Ftoday");
  // no write of the session ever asked for the full-page redirect to sign in
  const writes = post.mock.calls.filter(([path]) =>
    (path as string).startsWith("sessions/")
  );
  expect(writes.length).toBeGreaterThan(1);
  for (const [, , options] of writes)
    expect(options).toMatchObject({ lostSignIn: "throw" });
  expect(assign).not.toHaveBeenCalled();
  // and the page is still kept from it, for any other call it may make: the next
  // exercise's files, a query asked again
  expect(stay).toEqual({ held: 1, asked: 1 });
  // held with both levels and every event, since none could be delivered
  const [held] = heldEndings();
  expect(held).toMatchObject({ sessionId: "s1", ...BOTH_LEVELS });
  expect(held.events.map((e) => e.type)).toEqual([
    "session_start",
    "block_start",
    "stimulus",
    "block_end",
    "block_start",
    "block_end",
    "session_end",
  ]);

  // signed in again, the home (or this page) opens: delivered, then let go
  view.unmount();
  await tick();
  expect(heldEndings()).toHaveLength(1);
  out = false;
  post.mockClear();
  renderToday();
  await heading(s.title);
  expect(finishes()).toEqual([BOTH_LEVELS]);
  expect(events().map((e) => e.type)).toEqual(held.events.map((e) => e.type));
  expect(heldEndings()).toEqual([]);
});

test("a save that gets no answer does not wait for ever: not saved yet, and held", async () => {
  renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.next);
  const real = post.getMockImplementation()!;
  post.mockImplementation((path: string, body: unknown) =>
    path === "sessions/s1/finish"
      ? new Promise(() => undefined)
      : real(path, body)
  );
  vi.useFakeTimers();
  click("end of round");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS - 1000);
  });
  expect(shown(s.saving)).toHaveLength(1);
  expect(announced()).toBe(s.saving);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1001);
  });
  expect(screen.getByRole("heading", { name: s.unsavedTitle })).toBeTruthy();
  expect(announced()).toBe("");
  expect(heldEndings()).toMatchObject([{ sessionId: "s1", ...BOTH_LEVELS }]);
  // the request it gave up on was told to stop
  const [, , options] = post.mock.calls.find(
    ([path]) => path === "sessions/s1/finish"
  )!;
  expect((options as { signal: AbortSignal }).signal.aborted).toBe(true);
});

test("an answer that arrives after the screen is gone leads nowhere", async () => {
  let answer: () => void = () => undefined;
  const real = post.getMockImplementation()!;
  post.mockImplementation((path: string, body: unknown) =>
    path === "sessions/s1/finish"
      ? new Promise((resolve) => {
          answer = () => resolve({ id: "s1", status: "aborted" });
        })
      : real(path, body)
  );
  const view = renderToday();
  await go();
  click("leave the game");
  await waitFor(() => expect(finishes()).toHaveLength(1));
  view.unmount();
  await act(async () => answer());
  await tick();
  expect(replace).not.toHaveBeenCalled();
  // the save that was under way delivered it: the outbox sent nothing over it
  expect(finishes()).toHaveLength(1);
  expect(heldEndings()).toEqual([]);
});

test("the app says it is at work, to the eye and to a screen reader", async () => {
  let answer: (started: unknown) => void = () => undefined;
  const real = post.getMockImplementation()!;
  post.mockImplementation((path: string, body: unknown) =>
    path === "me/program/today/start"
      ? new Promise((resolve) => (answer = resolve))
      : real(path, body)
  );
  renderToday();
  // reading the program: a line for the eye, the same words for a reader
  expect(shown(s.starting)).toHaveLength(1);
  expect(announced()).toBe(s.starting);
  await heading(s.title);
  expect(announced()).toBe("");
  expect(shown(s.starting)).toHaveLength(0);
  // the tap: the button waits where it is, and a line says why
  await tap(s.go);
  expect(shown(s.starting)).toHaveLength(1);
  expect(
    (screen.getByRole("button", { name: s.go }) as HTMLButtonElement).disabled
  ).toBe(true);
  expect(announced()).toBe(s.starting);
  await act(async () => answer(STARTED));
  await screen.findByText("playing 1-garden-gate");
  expect(announced()).toBe("");
});

test("the status a reader listens to is on the page, empty, before anything is said in it", () => {
  const html = renderToString(
    <NextIntlClientProvider locale="en" messages={en}>
      <QueryClientProvider client={new QueryClient()}>
        <TodaySession backHref="/today" />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  expect(html).toContain('<p role="status" class="sr-only"></p>');
});

test("asking again after a failed read shows it is trying", async () => {
  backend({ program: new TypeError("Failed to fetch") });
  renderToday();
  await heading(s.failedTitle);
  let answer: (program: unknown) => void = () => undefined;
  get.mockImplementation((path: string) =>
    path === "me/program"
      ? new Promise((resolve) => (answer = resolve))
      : Promise.resolve([])
  );
  click(s.retry);
  await waitFor(() => expect(shown(s.starting)).toHaveLength(1));
  expect(screen.queryByRole("button", { name: s.retry })).toBeNull();
  expect(announced()).toBe(s.starting);
  await act(async () => answer(PROGRAM));
  expect(await heading(s.title)).toBeTruthy();
});

test("one more on a day already trained has its own words, at its start and at its end", async () => {
  // the server's own verdict on the day
  backend({ program: { ...PROGRAM, trained_today: true } });
  renderToday();
  expect(await heading(s.extraTitle)).toBeTruthy();
  expect(screen.getByText(s.anotherText)).toBeTruthy();
  expect(screen.queryByRole("heading", { name: s.title })).toBeNull();
  // what it holds is still said: the week's next session
  expect(screen.getByText("The garden gate")).toBeTruthy();
  expect(screen.getByText("About 9 minutes.")).toBeTruthy();
  await playThrough();
  expect(await heading(s.doneTitle)).toBeTruthy();
  expect(screen.getByText(s.doneAnotherText)).toBeTruthy();
  expect(screen.queryByText(s.doneText)).toBeNull();
  expect(finishes()[0].aborted).toBe(false);
});

test("from a backend that does not say, a session finished on this browser's day counts as today's", async () => {
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  backend({ program: { ...PROGRAM, last_session_on: today } });
  const view = renderToday();
  expect(await screen.findByText(s.anotherText)).toBeTruthy();
  view.unmount();
  // and the server's word wins over this browser's calendar
  backend({
    program: { ...PROGRAM, last_session_on: today, trained_today: false },
  });
  renderToday();
  expect(await heading(s.title)).toBeTruthy();
  expect(screen.queryByText(s.anotherText)).toBeNull();
});

test("in a session, the way out of the game's pause is called what it does", async () => {
  renderToday();
  await go();
  expect(seen[0].leaveLabel).toBe(s.stop);
});

test("while a session is played the page is kept from the redirect to sign in, and let go once it is saved", async () => {
  renderToday();
  await heading(s.title);
  // looking is not playing: nothing is held before the tap
  expect(stay).toEqual({ held: 0, asked: 0 });
  await go();
  expect(stay).toEqual({ held: 1, asked: 1 });
  click("end of round");
  await heading(s.pauseTitle);
  expect(stay.held).toBe(1);
  click(s.next);
  click("end of round");
  await heading(s.doneTitle);
  expect(stay).toEqual({ held: 0, asked: 1 });
});

test("a page that goes mid-session lets go of it too", async () => {
  const view = renderToday();
  await go();
  expect(stay.held).toBe(1);
  view.unmount();
  await tick();
  expect(stay.held).toBe(0);
});

/** The session's first game, then out of it: today's session was interrupted. */
async function interrupted() {
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.stop);
  await saidEnough();
  expect(screen.getByText(s.enoughLater)).toBeTruthy();
  view.unmount();
  await tick();
  post.mockClear();
  seen.length = 0;
}
const RESUMED =
  "What you already did is kept: you carry on from here. About 7 minutes to go.";
const played = () => seen.map((ctx) => ctx.stepId);

test("an interrupted session goes on from the game it had reached, and finishing the rest finishes the day", async () => {
  await interrupted();
  renderToday();
  // said on the first screen: what was done is kept, and how much is left
  expect(await screen.findByText(RESUMED)).toBeTruthy();
  expect(screen.queryByText("About 9 minutes.")).toBeNull();
  await go();
  expect(played()).toEqual(["2-post-office"]);
  click("end of round");
  await heading(s.doneTitle);
  expect(finishes()).toEqual([
    {
      summary: {
        "1-garden-gate": { skipped: "played_earlier" },
        "2-post-office": {
          exercise: "post-office@0.2.0",
          d_prime: 2.1,
          level: 3,
        },
      },
      aborted: false,
    },
  ]);
  // nothing on the timeline for what was not played again
  expect(
    events()
      .filter((e) => e.type === "block_start")
      .map((e) => e.payload.block_id)
  ).toEqual(["2-post-office"]);
});

test("a game left half way is played again from its start; one whose round was over is not", async () => {
  const half = renderToday();
  await go();
  click("a trial");
  click("leave the game");
  await saidEnough();
  // nothing was played to its end: there is no place to come back to
  expect(screen.queryByText(s.enoughLater)).toBeNull();
  half.unmount();
  await tick();

  const over = renderToday();
  await go();
  expect(played().at(-1)).toBe("1-garden-gate");
  click("round over");
  click("leave the game");
  await saidEnough();
  over.unmount();
  await tick();

  renderToday();
  await screen.findByText(RESUMED);
  await go();
  expect(played().at(-1)).toBe("2-post-office");
});

test("the page gone in the middle of a game: the next session starts from that game", async () => {
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.next);
  view.unmount();
  await tick();
  expect(finishes()).toMatchObject([{ aborted: true }]);
  seen.length = 0;
  renderToday();
  await screen.findByText(RESUMED);
  await go();
  expect(played()).toEqual(["2-post-office"]);
});

test("leaving after the last game's round leaves nothing undone: the day is finished", async () => {
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.next);
  click("round over");
  click("leave the game");
  await heading(s.doneTitle);
  expect(finishes()).toMatchObject([{ aborted: false }]);
  expect(events().at(-1)!.type).toBe("session_end");
  view.unmount();
  await tick();
  // and the session after it is whole
  renderToday();
  expect(await screen.findByText("About 9 minutes.")).toBeTruthy();
});

test("the page gone after the last game's round finishes the day too", async () => {
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.next);
  click("round over");
  view.unmount();
  await tick();
  expect(finishes()).toMatchObject([{ aborted: false }]);
  expect(events().at(-1)!.type).toBe("session_end");
});

test("an interrupted session does not outlive its day, nor a session finished elsewhere", async () => {
  await interrupted();
  backend({ program: { ...PROGRAM, sessions_done: 5 } });
  const other = renderToday();
  expect(await screen.findByText("About 9 minutes.")).toBeTruthy();
  other.unmount();

  backend();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + 24 * 3600 * 1000);
  renderToday();
  expect(await screen.findByText("About 9 minutes.")).toBeTruthy();
  await go();
  expect(played()).toEqual(["1-garden-gate"]);
});

test("one more session, interrupted, says where it goes on from before it does", async () => {
  const more = { program: WEEK_DONE, start: [{ ...STARTED, extra: true }] };
  backend(more);
  const view = renderToday();
  await go();
  click("end of round");
  await heading(s.pauseTitle);
  click(s.stop);
  await saidEnough();
  view.unmount();
  await tick();
  seen.length = 0;
  backend(more);
  renderToday();
  await tap(s.go);
  await heading(s.pauseTitle);
  expect(seen).toHaveLength(0);
  click(s.next);
  await screen.findByText("playing 2-post-office");
});
