/**
 * What plan V6 adds around the games of a session: the questions at home, the headband
 * put on, its rests and its one round, the headband lost, the monthly check. The session
 * itself (start, finish, nothing lost) is in `TodaySession.test.tsx`.
 */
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
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { ApiRequestError } from "@/lib/api";
import { TodaySession } from "./TodaySession";
import { leadsTo } from "@/test/leads";

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, body?: unknown) => post(p, body),
    put: (p: string, body?: unknown) => put(p, body),
  },
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
}));

/** The headband as the session sees it. */
const band = {
  connected: true,
  supported: true,
  anchor: true,
  samples: true,
  stopped: 0,
  quality: "good",
};
vi.mock("@/lib/headband", () => ({
  useHeadband: () => ({
    muse: {
      status: band.connected ? "connected" : "idle",
      quality: Object.fromEntries(
        ["TP9", "AF7", "AF8", "TP10"].map((c) => [c, { level: band.quality }])
      ),
      allGood: true,
      failure: null,
      connect: vi.fn(),
    },
    connected: band.connected,
    supported: band.supported,
    simulator: null,
    record: async () =>
      band.anchor ? { now: () => 0, estimated: false } : null,
    stop: () => {
      band.stopped += 1;
      return band.samples ? { capture: { sampleCount: 10 } } : null;
    },
  }),
}));
/** What the session wrote on its timeline, in order. */
const log: unknown[][] = [];
/** The moment's own rule is tested where it lives; here, whether he comes when asked. */
const frank = { comes: false };
vi.mock("@/components/moment/useMoment", async () => {
  const { useState } = await import("react");
  return {
    useMomentAllowed: () => true,
    useMoment: ({ emit }: { emit: (d: { label: string }) => void }) => {
      const [here, setHere] = useState(false);
      return {
        restStarted: () => log.push(["rest"]),
        restEnded: () => log.push(["rest over"]),
        roundStarted: (round?: { measurement?: boolean }) =>
          log.push(["round", round?.measurement === true]),
        roundEnded: ({ next }: { next: boolean }) => {
          log.push(["round over", next]);
          if (!frank.comes || !next) return false;
          emit({ label: "moment_offered" });
          setHere(true);
          return true;
        },
        moment: here
          ? {
              number: 1,
              threshold: 1,
              onAnswer: () => undefined,
              onDone: () => setHere(false),
            }
          : null,
      };
    },
  };
});
/** The trail to the flag is tested where it lives; here, when it is offered and what follows. */
const hike = {
  offer: null as null | Record<string, unknown>,
  asked: [] as boolean[],
};
vi.mock("@/components/hike/useHikeOffer", () => ({
  useHikeOffer: (headband: boolean) => {
    hike.asked.push(headband);
    return headband ? hike.offer : null;
  },
}));
vi.mock("@/components/hike/HikeMoment", () => ({
  HikeMoment: ({
    sessionId,
    connected,
    emit,
    onDone,
  }: {
    sessionId: string;
    connected: boolean;
    emit: (d: { label: string }) => void;
    onDone: (how: string) => void;
  }) => (
    <button
      type="button"
      onClick={() => {
        emit({ label: "hike_offered" });
        log.push(["hike", sessionId, connected]);
        onDone("duration");
      }}
    >
      end of the trail
    </button>
  ),
}));
vi.mock("@/lib/protocol/runLog", () => ({
  createRunLog: () => ({
    closed: false,
    begin: vi.fn(),
    startStep: (i: number) => log.push(["start", i]),
    endStep: (i: number, meta: unknown) => log.push(["end", i, meta]),
    between: (draft: { label: string }) => log.push(["between", draft.label]),
    emit: vi.fn(),
    end: vi.fn(),
    abort: vi.fn(),
    visibility: vi.fn(),
  }),
}));
vi.mock("@/lib/muse/captureFiles", () => ({
  buildCaptureFiles: async () => ({ csv: new Blob(["eeg"]) }),
}));
const upload = vi.fn();
vi.mock("@/lib/protocol/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/protocol/session")>()),
  uploadCapture: (...args: unknown[]) => upload(...args),
}));

interface Ctx {
  stepId: string;
  singleRound?: boolean;
  onComplete: (result: {
    stepId: string;
    taskKind: string;
    summary: Record<string, unknown>;
  }) => void;
}
const { seen, block } = vi.hoisted(() => {
  const seen: { stepId: string; singleRound?: boolean }[] = [];
  const block = (kind: string, summary: Record<string, unknown>) =>
    function Block(ctx: Ctx) {
      if (seen.at(-1)?.stepId !== ctx.stepId) seen.push(ctx);
      return (
        <button
          type="button"
          onClick={() =>
            ctx.onComplete({ stepId: ctx.stepId, taskKind: kind, summary })
          }
        >
          end of {kind}
        </button>
      );
    };
  return { seen, block };
});
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: { Renderer: block("exercise", { level: 3 }) },
}));
vi.mock("@/components/protocol/kinds/BaselineTask", () => ({
  baselineTaskKind: { Renderer: block("baseline", {}) },
}));

const s = en.training.session;
const step = (id: string, slug: string, condition: string) => ({
  id,
  kind: "exercise",
  label: slug,
  phase: id,
  config: { exercise: `${slug}@0.4.0`, round_s: 120, level: 2 },
  block: { block_id: id, node_path: id, iteration: null, condition },
});
const rest = (id: string, eyes: "open" | "closed") => ({
  id,
  kind: "baseline",
  label: "rest",
  phase: id,
  config: { duration_s: 60, eyes },
  block: { block_id: id, node_path: id, iteration: null, condition: "rest" },
});
const plan = (steps: unknown[]) => ({
  id: "p",
  version: 1,
  title: "s",
  startMarker: "a",
  endMarker: "b",
  steps,
});
const CHECK = plan([
  step("1", "attraversamento", "measurement"),
  step("2", "cucina", "measurement"),
]);
const BANDED = {
  id: "s1",
  capture: "upload",
  recording_id: "r1",
  seed: 1,
  upload: { original: {}, extras: {}, ble: {}, max_ble_mb: 5 },
  resolved_plan: plan([
    rest("r-open", "open"),
    rest("r-closed", "closed"),
    step("1", "attraversamento", "measurement"),
    step("2", "cucina", "core"),
  ]),
};
const PROGRAM = {
  stage: "core",
  rhythm: { due: 3, done: 1, days: [] },
  week_complete: false,
  trained_today: false,
  headband: null,
  messages: [],
  today: {
    index: 0,
    minutes: 6,
    slots: [
      {
        exercise: "attraversamento",
        role: "core",
        minutes: 6,
        available: true,
        version: "0.4.0",
        title: { en: "The crossing" },
      },
    ],
  },
};
const item = (key: string, home: boolean, answers: string[]) => ({
  key,
  kind: "single",
  label: null,
  emoji: null,
  custom: false,
  home,
  hidden: false,
  archived: false,
  options: answers.map((answer) => ({
    key: answer,
    emoji: "",
    label: null,
    custom: false,
    archived: false,
  })),
  low_label: null,
  high_label: null,
  minimum: null,
  maximum: null,
  step: null,
});
const ITEMS = [
  item("emotions", true, ["calm", "happy"]),
  item("last_2h", false, ["coffee"]),
];
const words = en.context.items;

let start: unknown = BANDED;
let features: Record<string, boolean> = {};
beforeEach(() => {
  Object.assign(band, {
    connected: true,
    supported: true,
    anchor: true,
    samples: true,
    stopped: 0,
    quality: "good",
  });
  log.length = 0;
  frank.comes = false;
  seen.length = 0;
  start = BANDED;
  features = {};
  hike.offer = null;
  hike.asked = [];
  window.localStorage.clear();
  put.mockReset().mockResolvedValue({});
  upload.mockReset().mockResolvedValue({ original: "k" });
  post.mockReset().mockImplementation(async (path: string) => {
    if (path.endsWith("/start")) {
      if (start instanceof Error) throw start;
      return start;
    }
    return {};
  });
  get.mockReset().mockImplementation(async (path: string) => {
    if (path === "config") return { features };
    if (path === "me/program") return PROGRAM;
    if (path === "context-variables") return { items: ITEMS };
    return [];
  });
});
afterEach(() => cleanup());

const tree = (props: Partial<Parameters<typeof TodaySession>[0]>) => (
  <NextIntlClientProvider locale="en" messages={en}>
    <QueryClientProvider client={client}>
      <TodaySession backHref="/today" {...props} />
    </QueryClientProvider>
  </NextIntlClientProvider>
);
let client = new QueryClient();
function open(props: Partial<Parameters<typeof TodaySession>[0]> = {}) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(tree(props));
}
const tap = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
const heading = (name: string) => screen.findByRole("heading", { name });
const body = (path: string) =>
  post.mock.calls.filter(([p]) => p === path).map(([, b]) => b);
const finish = () => body("sessions/s1/finish")[0] as Record<string, unknown>;
/** The sentence from the trail on screen, by its key; null when there is none. */
const note = () =>
  document
    .querySelector("[data-trail-note]")
    ?.getAttribute("data-trail-note") ?? null;
const why = () => screen.queryByRole("link", { name: en.app.trails.note.more });

test("at home only the questions marked for it are asked, and they are kept with the session", async () => {
  features = { context_questionnaire: true };
  start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
  open();
  await tap(s.go);
  expect(await heading(en.app.questions.title)).toBeTruthy();
  expect(note()).toBeNull();
  expect(screen.getByText(words.emotions.label)).toBeTruthy();
  expect(screen.queryByText(words.last_2h.label)).toBeNull();
  expect(post).not.toHaveBeenCalled();
  await tap(en.app.questions.go);
  await screen.findByText("end of exercise");
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith("sessions/s1/context", expect.anything())
  );
});

test("before anything has started, back is the session's first screen", async () => {
  features = { context_questionnaire: true };
  open({ headband: true });
  await tap(s.go);
  await heading(en.app.questions.title);
  await tap(en.glass.back);
  await tap(s.go);
  await tap(en.app.questions.skip);
  await heading(en.app.band.contactTitle);
  expect(screen.getByRole("link", { name: en.glass.nav.home })).toBeTruthy();
  await tap(en.glass.back);
  expect(await screen.findByRole("button", { name: s.go })).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
});

test("a rest the person stops ends the session there, and is not asked again", async () => {
  open({ headband: true });
  await tap(s.go);
  await tap(en.app.band.start);
  await heading(s.rest.open.title);
  // nothing was done yet: the first rest has a way back, and no "enough for today"
  expect(screen.getByRole("button", { name: en.glass.back })).toBeTruthy();
  await tap(s.restGo);
  await tap(s.restStop);
  await tap(s.stop);
  await waitFor(() => expect(finish()).toMatchObject({ aborted: true }));
  expect(screen.queryByText(s.rest.again.title)).toBeNull();
  expect(log.filter(([what]) => what === "end")).toEqual([
    ["end", 0, { ended_by: "user" }],
  ]);
});

test("the questions can be skipped, and the session starts all the same", async () => {
  features = { context_questionnaire: true };
  start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
  open();
  await tap(s.go);
  await tap(en.app.questions.skip);
  expect(await screen.findByText("end of exercise")).toBeTruthy();
});

test("with the headband: put on, two rests, one round without a second, then the games; the recording goes up", async () => {
  open({ headband: true });
  await tap(s.go);
  expect(await heading(en.app.band.contactTitle)).toBeTruthy();
  // the sentence from the trail belongs to the pauses: not to the headband's moments
  // nor to the rests
  expect(note()).toBeNull();
  await tap(en.app.band.start);
  // a rest is told before it begins, and the person begins it
  expect(await heading(s.rest.open.title)).toBeTruthy();
  expect(note()).toBeNull();
  expect(body("me/program/today/start")).toEqual([{ headband: true }]);
  expect(seen).toEqual([]);
  await tap(s.restGo);
  expect(note()).toBeNull();
  await tap("end of baseline");
  expect(await heading(s.rest.closed.title)).toBeTruthy();
  expect(note()).toBeNull();
  await tap(s.restGo);
  await tap("end of baseline");
  // after the rests, before the first game: the pause has its sentence too
  await heading(s.pauseTitle);
  expect(note()).not.toBeNull();
  expect(note()).not.toBe("h");
  await tap(s.next);
  expect(note()).toBeNull();
  await tap("end of exercise");
  // between two games: one sentence, never the closing one, and no way out of a
  // session that is still running
  await heading(s.pauseTitle);
  expect(note()).not.toBeNull();
  expect(note()).not.toBe("h");
  expect(why()).toBeNull();
  await tap(s.next);
  await tap("end of exercise");
  expect(await heading(s.doneTitle)).toBeTruthy();
  // the end, saved: the closing sentence, and the way to "Why trails"
  expect(note()).toBe("h");
  expect(why()?.getAttribute("href")).toBe("/account/trails");
  expect(seen.map((c) => [c.stepId, c.singleRound])).toEqual([
    ["r-open", false],
    ["r-closed", false],
    ["1", true],
    ["2", false],
  ]);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(finish()).toMatchObject({
    aborted: false,
    capture: { original: "k" },
  });
  expect(finish().headband_lost ?? false).toBe(false);
  expect(screen.queryByText(s.bandLostTitle)).toBeNull();
});

/** A session with the headband, from its start to the end of its last game. */
async function bandedToLastGame() {
  open({ headband: true });
  await tap(s.go);
  await tap(en.app.band.start);
  await tap(s.restGo);
  await tap("end of baseline");
  await tap(s.restGo);
  await tap("end of baseline");
  await tap(s.next);
  await tap("end of exercise");
  await tap(s.next);
  await tap("end of exercise");
}

test("where the trail to the flag is offered it comes after the last game, and the session then ends as always", async () => {
  hike.offer = {
    person: "u1",
    baseUrl: "https://live.example",
    map: {},
    target: {},
  };
  await bandedToLastGame();
  // the plan is done and nothing is saved yet: the walk stands before the session's end
  expect(
    await screen.findByRole("button", { name: "end of the trail" })
  ).toBeTruthy();
  expect(post.mock.calls.some(([path]) => path === "sessions/s1/finish")).toBe(
    false
  );
  expect(upload).not.toHaveBeenCalled();
  await tap("end of the trail");
  // it wrote between the steps, on this session, with the headband still on
  expect(log).toContainEqual(["between", "hike_offered"]);
  expect(log).toContainEqual(["hike", "s1", true]);
  expect(await heading(s.doneTitle)).toBeTruthy();
  expect(upload).toHaveBeenCalledTimes(1);
  expect(finish()).toMatchObject({
    aborted: false,
    capture: { original: "k" },
  });
});

test("a session without the headband never asks whether the trail is offered", async () => {
  hike.offer = {
    person: "u1",
    baseUrl: "https://live.example",
    map: {},
    target: {},
  };
  start = { ...BANDED, capture: "none", upload: null };
  open();
  await tap(s.go);
  await waitFor(() => expect(body("me/program/today/start")).toHaveLength(1));
  expect(hike.asked.length).toBeGreaterThan(0);
  expect(hike.asked.every((headband) => headband === false)).toBe(true);
});

test("a headband lost on the way takes nothing away: said once, the rests left out, headband_lost at the end", async () => {
  const view = open({ headband: true });
  await tap(s.go);
  await tap(en.app.band.start);
  await tap(s.restGo);
  band.connected = false;
  band.samples = false;
  view.rerender(tree({ headband: true }));
  await tap("end of baseline");
  // the second rest cannot be recorded: the games come at once
  expect(await heading(s.pauseTitle)).toBeTruthy();
  expect(screen.getByText(s.bandLostTitle)).toBeTruthy();
  await tap(s.next);
  await tap("end of exercise");
  await tap(s.next);
  await tap("end of exercise");
  expect(await heading(s.doneTitle)).toBeTruthy();
  expect(upload).not.toHaveBeenCalled();
  expect(finish()).toMatchObject({ aborted: false, headband_lost: true });
  expect(finish().summary).toMatchObject({
    "r-closed": { skipped: "headband_lost" },
    "2": { level: 3 },
  });
});

test("no signal ever came: the rests are left out from the start, and the games begin", async () => {
  band.anchor = false;
  open({ headband: true });
  await tap(s.go);
  await tap(en.app.band.start);
  expect(await heading(s.pauseTitle)).toBeTruthy();
  await tap(s.next);
  await tap("end of exercise");
  await tap(s.next);
  await tap("end of exercise");
  expect(await heading(s.doneTitle)).toBeTruthy();
  expect(seen.map((c) => c.stepId)).toEqual(["1", "2"]);
  expect(finish().summary).toMatchObject({
    "r-open": { skipped: "headband_lost" },
    "r-closed": { skipped: "headband_lost" },
  });
});

test("going back in the browser between two games changes nothing: the buttons are the way out", async () => {
  window.history.pushState(null, "", "/today/session");
  start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
  open();
  await tap(s.go);
  await tap("end of exercise");
  await heading(s.pauseTitle);
  await act(async () => {
    window.history.back();
    await new Promise((done) => setTimeout(done, 30));
  });
  expect(window.location.pathname).toBe("/today/session");
  expect(await heading(s.pauseTitle)).toBeTruthy();
  expect(body("sessions/s1/finish")).toHaveLength(0);
});

test("without the headband after all: the same session, asked for without it", async () => {
  start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
  open({ headband: true });
  await tap(s.go);
  await tap(en.app.band.without);
  expect(await screen.findByText("end of exercise")).toBeTruthy();
  expect(body("me/program/today/start")).toEqual([{ headband: false }]);
});

test("a browser that cannot reach a headband offers the session without it", async () => {
  band.supported = false;
  band.connected = false;
  open({ headband: true });
  await tap(s.go);
  expect(await heading(en.app.band.unsupportedTitle)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: en.app.band.without })
  ).toBeTruthy();
});

test.each([
  [422, "profile_required", s.band.profile, "/account/data"],
  [409, "acceptance_required", s.band.acceptance, "/account/clinic"],
] as const)(
  "a start refused with %s %s says what to do, and leaves the session within reach",
  async (status, code, words, href) => {
    start = new ApiRequestError(status, { code, message: code });
    open({ headband: true });
    await tap(s.go);
    await tap(en.app.band.start);
    expect(await heading(words.title)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: words.fix }).getAttribute("href")
    ).toBe(href);
    start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
    await tap(s.band.without);
    expect(await screen.findByText("end of exercise")).toBeTruthy();
  }
);

test("the monthly check: its own words, every round one round, no program asked", async () => {
  start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
  open({ mode: "check", backHref: "/progress" });
  expect(await heading(s.checkTitle)).toBeTruthy();
  await tap(s.go);
  await tap("end of exercise");
  await tap(s.next);
  await tap("end of exercise");
  expect(await heading(s.doneTitle)).toBeTruthy();
  expect(screen.getByText(s.doneCheckText)).toBeTruthy();
  expect(seen.map((c) => c.singleRound)).toEqual([true, true]);
  expect(body("me/progress/check/start")).toHaveLength(1);
  expect(get).not.toHaveBeenCalledWith("me/program");
  leadsTo(push, s.done, "/progress");
});

test("while a game is on screen there is the game and nothing else", async () => {
  start = { ...BANDED, capture: "none", upload: null, resolved_plan: CHECK };
  const { container } = open();
  await tap(s.go);
  await screen.findByText("end of exercise");
  expect(container.querySelectorAll("[role=region]")).toHaveLength(1);
  expect(container.querySelector("[data-figure]")).toBeNull();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  expect(screen.queryByRole("heading")).toBeNull();
});

test("a rest recorded while the headband did not touch is done once more, and only once", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const view = open({ headband: true });
    await tap(s.go);
    await tap(en.app.band.start);
    await tap(s.restGo);
    band.quality = "flat";
    view.rerender(tree({ headband: true }));
    await vi.advanceTimersByTimeAsync(35_000);
    await tap("end of baseline");
    expect(await heading(s.rest.again.title)).toBeTruthy();
    expect(screen.getByText(s.rest.again.open)).toBeTruthy();
    // what to see to is on the picture, in words too
    expect(
      screen.getByRole("img", { name: /left ear: to adjust/ })
    ).toBeTruthy();
    await tap(s.restGo);
    await vi.advanceTimersByTimeAsync(35_000);
    await tap("end of baseline");
    // still not touching: the session goes on all the same
    expect(await heading(s.rest.closed.title)).toBeTruthy();
    expect(log.filter(([what]) => what === "start")).toEqual([
      ["start", 0],
      ["start", 0],
    ]);
    expect(log.filter(([what]) => what === "end")).toEqual([
      ["end", 0, { repeated: true }],
      ["end", 0, {}],
    ]);
  } finally {
    vi.useRealTimers();
  }
});

test("Frank comes between two games: after the round is closed, and the next game waits for him", async () => {
  start = {
    ...BANDED,
    resolved_plan: plan([
      rest("r-open", "open"),
      step("1", "attraversamento", "measurement"),
      step("2", "cucina", "core"),
      step("3", "montaggio", "core"),
    ]),
  };
  open({ headband: true });
  await tap(s.go);
  await tap(en.app.band.start);
  await tap(s.restGo);
  await tap("end of baseline");
  await tap(s.next);
  await tap("end of exercise");
  await tap(s.next);
  frank.comes = true;
  await tap("end of exercise");
  expect(await heading(en.moment.ask.title)).toBeTruthy();
  expect(log.slice(-3)).toEqual([
    ["end", 2, {}],
    ["round over", true],
    ["between", "moment_offered"],
  ]);
  // "keep playing" is the next game, with no other screen
  await tap(en.moment.ask.no);
  expect(await screen.findByText("end of exercise")).toBeTruthy();
  expect(seen.at(-1)?.stepId).toBe("3");
  expect(log.filter(([what]) => what === "round")).toEqual([
    ["round", true],
    ["round", false],
    ["round", false],
  ]);
  expect(log.filter(([what]) => String(what).startsWith("rest"))).toEqual([
    ["rest"],
    ["rest over"],
  ]);
  // after the last game there is nothing to pause before
  await tap("end of exercise");
  await heading(s.doneTitle);
  expect(screen.queryByText(en.moment.ask.title)).toBeNull();
});
