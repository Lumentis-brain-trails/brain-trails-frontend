import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../../messages/en.json";
import "./index";
import { api } from "@/lib/api";
import type { ExerciseDetail } from "@/lib/exercises/host";
import { QUIET_S, controlCorner, mountsAsObject } from "./ExerciseTask";
import { envelope } from "@/lib/exercises/protocol";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { getTaskKind } from "@/lib/protocol/registry";
import type { TaskResult } from "@/lib/protocol/types";

const ORIGIN = "https://exercises.example";
const DETAIL: ExerciseDetail = {
  slug: "garden-gate",
  version: "1.0.0",
  state: "published",
  base_url: `${ORIGIN}/garden-gate/1.0.0/`,
  entry: "index.html",
  level: 3,
  manifest: {
    difficulty: { min: 1, max: 8 },
    trial_events: [{ type: "response" }],
    round: { min_s: 120, max_s: 240 },
  },
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function mount(
  detail: ExerciseDetail,
  config: Record<string, unknown> = {},
  context: {
    pausable?: boolean;
    appearance?: "light" | "dark";
    leaveLabel?: string;
    singleRound?: boolean;
  } = {}
) {
  vi.spyOn(api, "get").mockResolvedValue(detail);
  const put = vi.spyOn(api, "put").mockResolvedValue({});
  const emitted: MarkerDraft[] = [];
  const results: TaskResult[] = [];
  const { Renderer, configSchema } = getTaskKind("exercise");
  const parsed = configSchema.parse({
    exercise: "garden-gate@1.0.0",
    ...config,
  }) as never;
  const emit = (draft: MarkerDraft) => {
    emitted.push(draft);
  };
  const onComplete = (r: TaskResult) => results.push(r);
  const tree = (extra: typeof context) => (
    <NextIntlClientProvider locale="en" messages={messages}>
      <Renderer
        config={parsed}
        stepId="s1"
        phase="s1"
        seed={1}
        emit={emit}
        onComplete={onComplete}
        reducedMotion={false}
        {...extra}
      />
    </NextIntlClientProvider>
  );
  const view = render(tree(context));
  await act(async () => {});
  /** Render again with other context, as a parent whose props changed would. */
  const again = (extra: typeof context) => view.rerender(tree(extra));
  return { emitted, results, put, again };
}

/** A message as the browser delivers it from the sandboxed frame: opaque origin. */
function fromExercise(
  frame: HTMLIFrameElement,
  message: unknown,
  origin = "null",
  source: MessageEventSource | null = frame.contentWindow
) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: envelope(message),
        origin,
        source,
      })
    );
  });
}

test("the exercise runs sandboxed, on its own origin, and its level is kept", async () => {
  const { emitted, results, put } = await mount(DETAIL);
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  expect(frame.src).toBe(`${ORIGIN}/garden-gate/1.0.0/index.html`);
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");

  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(posted).toHaveBeenCalledWith(
    expect.objectContaining({
      message: expect.objectContaining({ type: "init", level: 3 }),
    }),
    // an opaque origin is reached only through "*"
    "*"
  );
  const now = performance.timeOrigin + performance.now();
  fromExercise(frame, {
    type: "event",
    event: { t_host_ms: now, type: "response", payload: { rt_ms: 410 } },
  });
  // the same message with a real origin (the frame is no longer the sandboxed
  // exercise), or from another window, is ignored
  const stray = {
    type: "event",
    event: { t_host_ms: now, type: "response", payload: {} },
  };
  fromExercise(frame, stray, "https://evil.example");
  fromExercise(frame, stray, ORIGIN);
  fromExercise(frame, stray, "null", window);
  expect(emitted.map((d) => d.label)).toEqual(["response"]);

  fromExercise(frame, {
    type: "end",
    summary: { d_prime: 2.1 },
    next_level: 4,
  });
  expect(put).toHaveBeenCalledWith("me/exercise-levels/garden-gate", {
    level: 4,
  });
  expect(results[0].summary).toMatchObject({
    exercise: "garden-gate@1.0.0",
    d_prime: 2.1,
    level: 4,
    events: 1,
  });
});

test("a fixed level is not stored for the person", async () => {
  const { put } = await mount(DETAIL, { level: 6 });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(posted.mock.calls[0][0]).toMatchObject({ message: { level: 6 } });
  fromExercise(frame, { type: "end", summary: {}, next_level: 7 });
  expect(put).not.toHaveBeenCalled();
});

test("without a public origin the block says so and lets the person go on", async () => {
  const { results } = await mount({ ...DETAIL, base_url: null });
  expect(
    screen.getByText("This exercise cannot be opened here yet.")
  ).toBeTruthy();
  act(() => screen.getByRole("button", { name: "Continue" }).click());
  expect(results[0].summary).toMatchObject({ unavailable: "unavailable" });
});

test("in a protocol run there is no pause control, and a hidden page pauses nothing", async () => {
  await mount(DETAIL);
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(
    posted.mock.calls.map(
      (c) => (c[0] as { message: { type: string } }).message.type
    )
  ).toEqual(["init"]);
});

test("the person pauses, carries on, and leaves without a level being kept", async () => {
  const { results, put } = await mount(DETAIL, {}, { pausable: true });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  const types = () =>
    posted.mock.calls.map(
      (c) => (c[0] as { message: { type: string } }).message.type
    );
  fromExercise(frame, { type: "ready", sdk: 1 });

  act(() => screen.getByRole("button", { name: "Pause" }).click());
  expect(types()).toEqual(["init", "pause"]);
  // the task is out of reach while paused, and the way on is the focused button
  expect(frame.hasAttribute("inert")).toBe(true);
  expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Carry on" })
  );
  expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();

  act(() => screen.getByRole("button", { name: "Carry on" }).click());
  expect(types()).toEqual(["init", "pause", "resume"]);
  expect(screen.queryByRole("dialog")).toBeNull();
  // the keys go back to the game
  expect(document.activeElement).toBe(frame);

  act(() => screen.getByRole("button", { name: "Pause" }).click());
  act(() => screen.getByRole("button", { name: "Leave the game" }).click());
  expect(results[0].summary).toMatchObject({
    exercise: "garden-gate@1.0.0",
    left: true,
  });
  expect(put).not.toHaveBeenCalled();
});

test("a hidden page pauses the exercise, even before it is ready", async () => {
  await mount(DETAIL, {}, { pausable: true });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  // nothing can be told to a frame that has not said it is ready
  expect(posted).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy();
  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(
    posted.mock.calls.map(
      (c) => (c[0] as { message: { type: string } }).message.type
    )
  ).toEqual(["init", "pause"]);
});

test("the host's deadline stands still while the person pauses, and goes on from where it was", async () => {
  vi.useFakeTimers();
  try {
    // a 180 s round and its 30 s of grace: the host waits 210 s from `round_start`
    const { results } = await mount(
      DETAIL,
      { round_s: 180 },
      { pausable: true }
    );
    const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
    fromExercise(frame, { type: "ready", sdk: 1 });
    fromExercise(frame, { type: "round_start", round: 1 });
    act(() => void vi.advanceTimersByTime(100_000));
    act(() => screen.getByRole("button", { name: "Pause" }).click());
    // far longer than the round and its grace: nothing gives up on a paused person
    act(() => void vi.advanceTimersByTime(60 * 60 * 1000));
    expect(results).toEqual([]);
    act(() => screen.getByRole("button", { name: "Carry on" }).click());
    // 110 s were left, neither the whole window again nor none
    act(() => void vi.advanceTimersByTime(109_000));
    expect(results).toEqual([]);
    act(() => void vi.advanceTimersByTime(2_000));
    expect(results[0].summary).toMatchObject({ timed_out: "round" });
  } finally {
    vi.useRealTimers();
  }
});

/** One answer of a trial, as the game reports it while a round is played. */
function trial(frame: HTMLIFrameElement) {
  fromExercise(frame, {
    type: "event",
    event: {
      t_host_ms: performance.timeOrigin + performance.now(),
      type: "response",
      payload: { correct: true },
    },
  });
}

test("a round still being played is not closed at its length: the deadline counts the game's silence", async () => {
  vi.useFakeTimers();
  try {
    // 180 s and 30 s of grace: before, the host gave up 210 s after `round_start`
    const { results } = await mount(DETAIL, { round_s: 180 });
    const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
    fromExercise(frame, { type: "ready", sdk: 1 });
    fromExercise(frame, { type: "round_start", round: 1 });
    // somebody slow: an answer every 20 s, for ten minutes
    for (let s = 0; s < 600; s += 20) {
      act(() => void vi.advanceTimersByTime(20_000));
      trial(frame);
    }
    expect(results).toEqual([]);
    // then nothing: the host gives up `QUIET_S` after the last word, not before
    act(() => void vi.advanceTimersByTime(QUIET_S * 1000 - 1000));
    expect(results).toEqual([]);
    act(() => void vi.advanceTimersByTime(2_000));
    expect(results).toHaveLength(1);
    expect(results[0].summary).toMatchObject({ timed_out: "round" });
  } finally {
    vi.useRealTimers();
  }
});

test("a round gone silent is closed at its old deadline or QUIET_S after its last word, whichever is later", async () => {
  vi.useFakeTimers();
  try {
    // silent early: the last word at 50 s leaves the old deadline (210 s) standing
    const early = await mount(DETAIL, { round_s: 180 });
    let frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
    fromExercise(frame, { type: "ready", sdk: 1 });
    fromExercise(frame, { type: "round_start", round: 1 });
    act(() => void vi.advanceTimersByTime(50_000));
    trial(frame);
    act(() => void vi.advanceTimersByTime(159_000));
    expect(early.results).toEqual([]);
    act(() => void vi.advanceTimersByTime(2_000));
    expect(early.results[0].summary).toMatchObject({ timed_out: "round" });
    cleanup();

    // silent late: the last word at 150 s moves it to 150 + QUIET_S = 270 s
    const late = await mount(DETAIL, { round_s: 180 });
    frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
    fromExercise(frame, { type: "ready", sdk: 1 });
    fromExercise(frame, { type: "round_start", round: 1 });
    act(() => void vi.advanceTimersByTime(150_000));
    trial(frame);
    act(() => void vi.advanceTimersByTime(119_000));
    expect(late.results).toEqual([]);
    act(() => void vi.advanceTimersByTime(2_000));
    expect(late.results[0].summary).toMatchObject({ timed_out: "round" });
  } finally {
    vi.useRealTimers();
  }
});

test("a pause does not count against the game's silence either", async () => {
  vi.useFakeTimers();
  try {
    const { results } = await mount(
      DETAIL,
      { round_s: 180 },
      { pausable: true }
    );
    const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
    fromExercise(frame, { type: "ready", sdk: 1 });
    fromExercise(frame, { type: "round_start", round: 1 });
    // 10 s before the old deadline the game speaks: QUIET_S from there
    act(() => void vi.advanceTimersByTime(200_000));
    trial(frame);
    act(() => void vi.advanceTimersByTime(50_000));
    act(() => screen.getByRole("button", { name: "Pause" }).click());
    act(() => void vi.advanceTimersByTime(60 * 60 * 1000));
    expect(results).toEqual([]);
    act(() => screen.getByRole("button", { name: "Carry on" }).click());
    // 70 s of the silence were left
    act(() => void vi.advanceTimersByTime(69_000));
    expect(results).toEqual([]);
    act(() => void vi.advanceTimersByTime(2_000));
    expect(results[0].summary).toMatchObject({ timed_out: "round" });
  } finally {
    vi.useRealTimers();
  }
});

test("before the round the wait is a length of time: the teaching is not held open by messages", async () => {
  vi.useFakeTimers();
  try {
    // 600 s of teaching, the round's 180 s and its grace: 810 s without a `round_start`
    const { results } = await mount(DETAIL, { round_s: 180 });
    const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
    fromExercise(frame, { type: "ready", sdk: 1 });
    act(() => void vi.advanceTimersByTime(800_000));
    trial(frame);
    expect(results).toEqual([]);
    act(() => void vi.advanceTimersByTime(11_000));
    expect(results[0].summary).toMatchObject({ timed_out: "teaching" });
  } finally {
    vi.useRealTimers();
  }
});

test("a change of appearance while the game runs leaves the channel alone", async () => {
  const { emitted, again } = await mount(
    DETAIL,
    {},
    { pausable: true, appearance: "light" }
  );
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  const types = () =>
    posted.mock.calls.map(
      (c) => (c[0] as { message: { type: string } }).message.type
    );
  fromExercise(frame, { type: "ready", sdk: 1 });
  // the system turns dark: the frame was told once and will not say `ready` again
  again({ pausable: true, appearance: "dark" });
  const now = performance.timeOrigin + performance.now();
  fromExercise(frame, {
    type: "event",
    event: { t_host_ms: now, type: "response", payload: { rt_ms: 300 } },
  });
  expect(emitted.map((d) => d.label)).toEqual(["response"]);
  act(() => screen.getByRole("button", { name: "Pause" }).click());
  act(() => screen.getByRole("button", { name: "Carry on" }).click());
  expect(types()).toEqual(["init", "pause", "resume"]);
});

test("an exercise cannot write the host's own summary keys", async () => {
  const { results } = await mount(DETAIL, {}, { pausable: true });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  fromExercise(frame, { type: "ready", sdk: 1 });
  fromExercise(frame, {
    type: "end",
    summary: {
      d_prime: 1.5,
      left: true,
      exercise: "other@9.9.9",
      timed_out: "round",
      level: 99,
      events: 500,
    },
    next_level: 4,
  });
  expect(results[0].summary).toEqual({
    d_prime: 1.5,
    exercise: "garden-gate@1.0.0",
    level: 4,
    events: 0,
    dropped: 0,
  });
});

test("after the person leaves, a late end keeps no level", async () => {
  const { results, put } = await mount(DETAIL, {}, { pausable: true });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  fromExercise(frame, { type: "ready", sdk: 1 });
  act(() => screen.getByRole("button", { name: "Pause" }).click());
  act(() => screen.getByRole("button", { name: "Leave the game" }).click());
  fromExercise(frame, { type: "end", summary: {}, next_level: 7 });
  expect(put).not.toHaveBeenCalled();
  expect(results).toHaveLength(1);
  expect(results[0].summary).toMatchObject({ left: true });
});

test("a host that ends more than the game names the way out itself", async () => {
  const { results } = await mount(
    DETAIL,
    {},
    { pausable: true, leaveLabel: "Stop for today" }
  );
  act(() => screen.getByRole("button", { name: "Pause" }).click());
  expect(screen.queryByRole("button", { name: "Leave the game" })).toBeNull();
  act(() => screen.getByRole("button", { name: "Stop for today" }).click());
  expect(results[0].summary).toMatchObject({ left: true });
});

test("a page already hidden when the game mounts starts paused", async () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await mount(DETAIL, {}, { pausable: true });
  expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy();
});

test("Tab stays between the pause's two buttons", async () => {
  await mount(DETAIL, {}, { pausable: true });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  fromExercise(frame, { type: "ready", sdk: 1 });
  act(() => screen.getByRole("button", { name: "Pause" }).click());
  const carryOn = screen.getByRole("button", { name: "Carry on" });
  const leave = screen.getByRole("button", { name: "Leave the game" });
  expect(document.activeElement).toBe(carryOn);
  fireEvent.keyDown(carryOn, { key: "Tab" });
  expect(document.activeElement).toBe(leave);
  fireEvent.keyDown(leave, { key: "Tab" });
  expect(document.activeElement).toBe(carryOn);
  fireEvent.keyDown(carryOn, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(leave);
  // the dialog says what it is about
  const dialog = screen.getByRole("dialog", { name: "Paused" });
  expect(
    document.getElementById(dialog.getAttribute("aria-describedby")!)
      ?.textContent
  ).toBe("Take the time you need.");
});

test("in a protocol run the frame does not take the keyboard at mount", async () => {
  await mount(DETAIL);
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  // the runner's own keys (Escape) keep reaching the page
  expect(document.activeElement).not.toBe(frame);
});

test("the pause control stands in the corner the exercise keeps for Frank", () => {
  // bottom right (the garden gate), top right (the recipe), none declared
  expect(controlCorner({ x: 0.78, y: 0.72, w: 0.2, h: 0.26 })).toEqual({
    right: "max(12px, 2%)",
    bottom: "max(12px, 2%)",
  });
  expect(controlCorner({ x: 0.8, y: 0.02, w: 0.18, h: 0.24 })).toEqual({
    right: "max(12px, 2%)",
    top: "max(12px, 2%)",
  });
  expect(controlCorner({ x: 0.02, y: 0.02, w: 0.2, h: 0.2 })).toEqual({
    left: "max(12px, 2%)",
    top: "max(12px, 2%)",
  });
  expect(controlCorner(null)).toEqual({
    right: "max(12px, 0%)",
    top: "max(12px, 0%)",
  });
});

test("an object instead of the sandboxed frame only in a local build that asks for it", () => {
  expect(mountsAsObject("object", undefined)).toBe(true);
  expect(mountsAsObject("object", "local")).toBe(true);
  // never on a deployed environment, whatever its settings say
  expect(mountsAsObject("object", "dev")).toBe(false);
  expect(mountsAsObject("object", "beta")).toBe(false);
  expect(mountsAsObject("object", "prod")).toBe(false);
  expect(mountsAsObject(undefined, undefined)).toBe(false);
  expect(mountsAsObject("iframe", "local")).toBe(false);
});

test("a threshold game gets the person's rounds at init and each new round is kept", async () => {
  const kept = [
    {
      slug: "garden-gate",
      id: "r-1",
      level: 2,
      stars: 3,
      at: "2026-12-14T09:00:00.000Z",
      cond: "larga",
      ms: 512,
      right: 18,
      total: 24,
      trials: [800, 560],
      oks: "10",
    },
  ];
  const detail = {
    ...DETAIL,
    manifest: {
      ...DETAIL.manifest,
      trial_events: [{ type: "round_result" }],
    },
  };
  vi.spyOn(api, "get").mockImplementation(async (path: string) =>
    path.startsWith("me/exercise-rounds") ? kept : detail
  );
  const post = vi.spyOn(api, "post").mockResolvedValue({});
  vi.spyOn(api, "put").mockResolvedValue({});
  const { Renderer, configSchema } = getTaskKind("exercise");
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Renderer
        config={configSchema.parse({ exercise: "garden-gate@1.0.0" }) as never}
        stepId="s1"
        phase="s1"
        seed={1}
        emit={() => undefined}
        onComplete={() => undefined}
        reducedMotion={false}
        nextLabel="Next: The lunch for twelve"
      />
    </NextIntlClientProvider>
  );
  await act(async () => {});
  expect(api.get).toHaveBeenCalledWith("me/exercise-rounds?slug=garden-gate");
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(posted).toHaveBeenCalledWith(
    expect.objectContaining({
      message: expect.objectContaining({
        type: "init",
        next: "Next: The lunch for twelve",
        history: [
          expect.objectContaining({ id: "r-1", trials: "800,560", oks: "10" }),
        ],
      }),
    }),
    "*"
  );
  const now = performance.timeOrigin + performance.now();
  fromExercise(frame, {
    type: "event",
    event: {
      t_host_ms: now,
      type: "round_result",
      payload: {
        round: 1,
        id: "r-2",
        level: 2,
        stars: 4,
        cond: "larga",
        ms: 480,
        right: 20,
        total: 24,
        at: "2026-12-15T09:00:00.000Z",
        trials: "800,560,392",
        oks: "111",
        threshold: 466.5,
      },
    },
  });
  // with the marker's own threshold: the value the clinic reads for this round
  expect(post).toHaveBeenCalledWith("me/exercise-rounds/garden-gate", {
    threshold: 466.5,
    id: "r-2",
    level: 2,
    stars: 4,
    cond: "larga",
    ms: 480,
    right: 20,
    total: 24,
    at: "2026-12-15T09:00:00.000Z",
    trials: [800, 560, 392],
    oks: "111",
  });
});

test("a fixed level hands the game no history and keeps none of its rounds", async () => {
  const get = vi.spyOn(api, "get").mockResolvedValue(DETAIL);
  const post = vi.spyOn(api, "post").mockResolvedValue({});
  const { Renderer, configSchema } = getTaskKind("exercise");
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Renderer
        config={
          configSchema.parse({
            exercise: "garden-gate@1.0.0",
            level: 2,
          }) as never
        }
        stepId="s1"
        phase="s1"
        seed={1}
        emit={() => undefined}
        onComplete={() => undefined}
        reducedMotion={false}
      />
    </NextIntlClientProvider>
  );
  await act(async () => {});
  expect(get).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
});

test("a program's training game is handed the person's rounds though its level is set", async () => {
  const get = vi
    .spyOn(api, "get")
    .mockImplementation(async (path: string) =>
      path.startsWith("me/exercise-rounds") ? [] : DETAIL
    );
  const { Renderer, configSchema } = getTaskKind("exercise");
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Renderer
        config={
          configSchema.parse({
            exercise: "garden-gate@1.0.0",
            level: 2,
          }) as never
        }
        stepId="s1"
        phase="s1"
        seed={1}
        emit={() => undefined}
        onComplete={() => undefined}
        reducedMotion={false}
        warm
      />
    </NextIntlClientProvider>
  );
  await act(async () => {});
  // the game starts near where they last got to, not from the easiest value
  expect(get).toHaveBeenCalledWith("me/exercise-rounds?slug=garden-gate");
});

test("a measurement round is one: it ends at its first result, before the game offers another", async () => {
  const { results, put } = await mount(
    {
      ...DETAIL,
      manifest: {
        ...DETAIL.manifest,
        trial_events: [{ type: "round_result" }],
      },
    },
    { level: 2 },
    { singleRound: true }
  );
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  fromExercise(frame, { type: "ready", sdk: 1 });
  vi.useFakeTimers();
  try {
    fromExercise(frame, {
      type: "event",
      event: {
        t_host_ms: performance.timeOrigin + performance.now(),
        type: "round_result",
        payload: { round: 1, id: "r-1", level: 2, stars: 4 },
      },
    });
    // the game has a moment to show how the round went
    expect(results).toHaveLength(0);
    act(() => void vi.advanceTimersByTime(5000));
  } finally {
    vi.useRealTimers();
  }
  expect(results).toHaveLength(1);
  expect(results[0].summary).toMatchObject({ rounds: 1, level: 2 });
  expect(posted).toHaveBeenLastCalledWith(
    expect.objectContaining({ message: { type: "abort" } }),
    "*"
  );
  // a fixed level is never the person's own
  expect(put).not.toHaveBeenCalled();
});

test("going back in the browser holds the game, and never leaves it", async () => {
  window.history.pushState(null, "", "/exercises/garden-gate");
  const { results } = await mount(DETAIL, {}, { pausable: true });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  fromExercise(frame, { type: "ready", sdk: 1 });
  const back = () =>
    act(async () => {
      window.history.back();
      await new Promise((done) => setTimeout(done, 30));
    });
  await back();
  expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy();
  expect(window.location.pathname).toBe("/exercises/garden-gate");
  // again while it is held: the pause stays, its two buttons are the way on
  await back();
  expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy();
  expect(window.location.pathname).toBe("/exercises/garden-gate");
  expect(results).toEqual([]);
});
