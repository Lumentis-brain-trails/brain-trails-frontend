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
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import it from "../../../messages/it.json";
import { ApiRequestError } from "@/lib/api";
import { TodaySession } from "./TodaySession";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, body?: unknown) => post(p, body),
  },
}));

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
}));

interface Ctx {
  config: unknown;
  stepId: string;
  phase: string;
  seed: number;
  pausable?: boolean;
  appearance?: string;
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
        <TodaySession backHref="/home" base="/exercises" {...props} />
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

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  replace.mockReset();
  seen.length = 0;
  endLevel = 3;
  backend();
});
afterEach(() => {
  cleanup();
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
  expect(screen.getByRole("link", { name: s.done }).getAttribute("href")).toBe(
    "/home"
  );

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
  expect(get.mock.calls.map(([p]) => p)).toEqual(["me/program", "me/program"]);
  expect(replace).not.toHaveBeenCalled();
});

test("looking and going back starts nothing and leaves nothing behind", async () => {
  const view = renderToday({ strict: true });
  await screen.findByRole("heading", { name: s.title });
  expect(screen.getByRole("link", { name: s.back }).getAttribute("href")).toBe(
    "/home"
  );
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

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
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

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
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
    props: { backHref: "/my", base: "/my/exercises" },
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
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/my"));
});

test("a hidden page and its return are on the timeline; a page closed mid-run sends what it holds", async () => {
  const beacon = vi.fn(() => true);
  Object.defineProperty(navigator, "sendBeacon", {
    value: beacon,
    configurable: true,
  });
  renderToday();
  await screen.findByRole("heading", { name: s.title });
  // before the run begins there is no timeline to write on, and nothing to send
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
  expect(beacon).not.toHaveBeenCalled();
  await go();
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
  expect(beacon).toHaveBeenCalledTimes(1);
  const [url, blob] = beacon.mock.calls[0] as unknown as [string, Blob];
  expect(url).toBe("/api/backend/sessions/s1/events");
  const sent = JSON.parse(await blob.text()) as { events: { type: string }[] };
  expect(sent.events.map((e) => e.type)).toEqual([
    "session_start",
    "block_start",
    "visibility_visible",
  ]);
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
  expect(screen.getByRole("link", { name: s.home }).getAttribute("href")).toBe(
    "/home"
  );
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
  renderToday({ props: { backHref: "/my", base: "/my/exercises" } });
  expect(
    await screen.findByRole("heading", { name: s.notReadyTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.notReadyText)).toBeTruthy();
  expect(
    (
      await screen.findByRole("link", { name: "Play The garden gate" })
    ).getAttribute("href")
  ).toBe("/my/exercises/garden-gate?v=0.2.0");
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
  const home = await screen.findByRole("link", { name: s.home });
  expect(home.getAttribute("href")).toBe("/home");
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
  const view = renderToday({ props: { backHref: "/my" } });
  expect(
    await screen.findByRole("heading", { name: s.waitingTitle })
  ).toBeTruthy();
  expect(screen.getByText(s.waitingText)).toBeTruthy();
  expect(screen.getByRole("link", { name: s.home }).getAttribute("href")).toBe(
    "/my"
  );
  view.unmount();

  // the clinic has not attested the person's consent yet: only the start knows
  backend({ start: [refused(409, "consent_not_attested")] });
  renderToday({ props: { backHref: "/my" } });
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
  expect(screen.getByRole("link", { name: s.home }).getAttribute("href")).toBe(
    "/home"
  );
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

test("a session whose plan cannot be run here is closed, not left open", async () => {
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
  expect(
    await screen.findByRole("heading", { name: s.failedTitle })
  ).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe(en.errors.unknown);
  expect(finishes()).toEqual([{ summary: {}, aborted: true }]);
  expect(seen).toHaveLength(0);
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
  expect(screen.getByRole("link", { name: s.home }).getAttribute("href")).toBe(
    "/home"
  );
});
