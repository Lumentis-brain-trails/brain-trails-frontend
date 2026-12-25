import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiRequestError } from "@/lib/api";
import { keepAccount } from "./whose";
import {
  type HeldEnding,
  OUTBOX_KEY,
  SAVE_TIMEOUT_MS,
  clearOutbox,
  deadline,
  deliverOutbox,
  heldEndings,
  holdEnding,
  holdSessionLock,
  isFinal,
  releaseEnding,
  sendAsPageGoes,
  settleBefore,
  useOutboxDelivery,
  within,
} from "./sessionOutbox";

const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    post: (path: string, body?: unknown, options?: unknown) =>
      post(path, body, options),
  },
}));

const event = (seq: number) => ({
  t: seq,
  type: "stimulus",
  seq,
  payload: { kind: "stimulus", trial_id: seq },
});
const ending = (
  over: Partial<Omit<HeldEnding, "heldAt">> = {}
): Omit<HeldEnding, "heldAt"> => ({
  sessionId: "s1",
  summary: { "1-garden-gate": { level: 3 } },
  aborted: false,
  progress: {},
  events: [event(1), event(2)],
  ...over,
});
const refused = (status: number, code: string) =>
  new ApiRequestError(status, { code, message: code });
const paths = () => post.mock.calls.map(([path]) => path as string);

beforeEach(() => {
  window.localStorage.clear();
  keepAccount({ account: "ada", open: false });
  post.mockReset().mockResolvedValue({});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("an ending is kept under one key, replaced for the same session, let go by id", () => {
  expect(heldEndings()).toEqual([]);
  holdEnding(ending());
  holdEnding(ending({ sessionId: "s2", aborted: true }));
  holdEnding(ending({ events: [] }));
  const held = heldEndings();
  expect(held.map((e) => [e.sessionId, e.aborted, e.events.length])).toEqual([
    ["s2", true, 2],
    ["s1", false, 0],
  ]);
  // only what the app sends the server anyway, and nothing else on the device
  expect(Object.keys(window.localStorage).sort()).toEqual([
    "bt-account",
    OUTBOX_KEY,
  ]);
  expect(Object.keys(held[1]).sort()).toEqual([
    "aborted",
    "account",
    "events",
    "heldAt",
    "progress",
    "sessionId",
    "summary",
  ]);
  releaseEnding("s2");
  releaseEnding("unknown");
  expect(heldEndings().map((e) => e.sessionId)).toEqual(["s1"]);
  releaseEnding("s1");
  expect(window.localStorage.getItem(OUTBOX_KEY)).toBeNull();
});

test("holding an ending again keeps the day it was first held", () => {
  vi.useFakeTimers({ now: 1_000_000 });
  holdEnding(ending());
  vi.setSystemTime(1_000_000 + 60_000);
  holdEnding(ending({ progress: { finishSent: true }, events: [] }));
  expect(heldEndings()[0]).toMatchObject({
    heldAt: 1_000_000,
    progress: { finishSent: true },
  });
});

test("what is unreadable, malformed or a day old is not an ending", () => {
  window.localStorage.setItem(OUTBOX_KEY, "{not json");
  expect(heldEndings()).toEqual([]);
  window.localStorage.setItem(OUTBOX_KEY, JSON.stringify({ sessionId: "s1" }));
  expect(heldEndings()).toEqual([]);
  const good = { ...ending(), account: "ada", heldAt: Date.now() };
  window.localStorage.setItem(
    OUTBOX_KEY,
    JSON.stringify([
      null,
      "x",
      { ...good, sessionId: "" },
      { ...good, summary: null },
      { ...good, aborted: "no" },
      { ...good, progress: null },
      { ...good, events: {} },
      { ...good, heldAt: "now" },
      { ...good, sessionId: "old", heldAt: Date.now() - 25 * 3600 * 1000 },
      good,
    ])
  );
  expect(heldEndings().map((e) => e.sessionId)).toEqual(["s1"]);
  clearOutbox();
  expect(heldEndings()).toEqual([]);
});

test("a device with no room keeps the summaries, which hold the levels", () => {
  const setItem = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementationOnce(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
  holdEnding(ending());
  expect(heldEndings()[0]).toMatchObject({
    sessionId: "s1",
    summary: { "1-garden-gate": { level: 3 } },
    events: [],
  });
  // and with no room at all, holding it fails quietly
  setItem.mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  expect(() => holdEnding(ending({ sessionId: "s2" }))).not.toThrow();
  setItem.mockRestore();
});

test("a device that refuses storage holds nothing, and nothing breaks", async () => {
  vi.stubGlobal("localStorage", undefined);
  const real = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("denied", "SecurityError");
    },
  });
  try {
    expect(() => holdEnding(ending())).not.toThrow();
    expect(heldEndings()).toEqual([]);
    expect(() => clearOutbox()).not.toThrow();
    expect(() => releaseEnding("s1")).not.toThrow();
    await expect(deliverOutbox()).resolves.toBe(0);
  } finally {
    if (real) Object.defineProperty(window, "localStorage", real);
  }
});

test("delivery sends the events, then finish, without a redirect on a lost sign-in, and lets the ending go", async () => {
  holdEnding(ending());
  await expect(deliverOutbox()).resolves.toBe(1);
  expect(paths()).toEqual(["sessions/s1/events", "sessions/s1/finish"]);
  expect(post.mock.calls[0][1]).toEqual({ events: [event(1), event(2)] });
  expect(post.mock.calls[1][1]).toEqual({
    summary: { "1-garden-gate": { level: 3 } },
    aborted: false,
  });
  for (const [, , options] of post.mock.calls) {
    expect(options).toMatchObject({ lostSignIn: "throw" });
    expect((options as { signal: AbortSignal }).signal.aborted).toBe(false);
  }
  expect(heldEndings()).toEqual([]);
  // nothing held: nothing asked
  post.mockClear();
  await expect(deliverOutbox()).resolves.toBe(0);
  expect(post).not.toHaveBeenCalled();
});

test("an ending stays held when there was no answer, the sign-in ran out or the server failed", async () => {
  for (const failure of [
    new TypeError("Failed to fetch"),
    refused(401, "unauthorized"),
    refused(408, "timeout"),
    refused(429, "rate_limited"),
    refused(503, "unavailable"),
  ]) {
    window.localStorage.clear();
    holdEnding(ending());
    post.mockReset().mockRejectedValue(failure);
    await expect(deliverOutbox()).resolves.toBe(0);
    expect(heldEndings().map((e) => e.sessionId)).toEqual(["s1"]);
    expect(isFinal(failure)).toBe(false);
  }
});

test("an answer that can never become a saved session lets the ending go", async () => {
  for (const failure of [
    refused(404, "not_found"),
    refused(403, "forbidden"),
    refused(422, "validation_error"),
  ]) {
    holdEnding(ending());
    post.mockReset().mockRejectedValue(failure);
    await expect(deliverOutbox()).resolves.toBe(0);
    expect(heldEndings()).toEqual([]);
    expect(isFinal(failure)).toBe(true);
  }
});

test("a session the server already closed counts as delivered", async () => {
  holdEnding(ending());
  // its events meet a closed session; finish then answers with the session as it is
  post.mockImplementation(async (path: string) => {
    if (path.endsWith("/events")) throw refused(409, "session_closed");
    return { id: "s1", status: "aborted" };
  });
  await expect(deliverOutbox()).resolves.toBe(1);
  expect(heldEndings()).toEqual([]);
});

test("once its events are in, a later try sends finish alone", async () => {
  holdEnding(ending());
  post.mockImplementation(async (path: string) => {
    if (path.endsWith("/finish")) throw new TypeError("Failed to fetch");
    return {};
  });
  await expect(deliverOutbox()).resolves.toBe(0);
  expect(heldEndings()[0]).toMatchObject({
    progress: { finishSent: true },
    events: [],
  });
  post.mockReset().mockResolvedValue({});
  await expect(deliverOutbox()).resolves.toBe(1);
  expect(paths()).toEqual(["sessions/s1/finish"]);
});

test("every held ending is tried, and one that fails does not hold the others back", async () => {
  holdEnding(ending());
  holdEnding(ending({ sessionId: "s2", aborted: true }));
  post.mockImplementation(async (path: string) => {
    if (path.startsWith("sessions/s1/")) throw new TypeError("Failed to fetch");
    return {};
  });
  await expect(deliverOutbox()).resolves.toBe(1);
  expect(heldEndings().map((e) => e.sessionId)).toEqual(["s1"]);
});

test("callers that arrive while a pass runs share it; an ending handed over meanwhile is taken too", async () => {
  let answer: () => void = () => undefined;
  holdEnding(ending({ events: [] }));
  post.mockImplementationOnce(() => new Promise<void>((r) => (answer = r)));
  const first = deliverOutbox();
  const second = deliverOutbox();
  expect(second).toBe(first);
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  holdEnding(ending({ sessionId: "s2", events: [] }));
  answer();
  await expect(first).resolves.toBe(2);
  expect(paths()).toEqual(["sessions/s1/finish", "sessions/s2/finish"]);
  // a new pass after it: a different promise, with nothing left to send
  expect(deliverOutbox()).not.toBe(first);
});

test("an ending waits for the work it was told to wait for, and is sent as it stands afterwards", async () => {
  let flushed: () => void = () => undefined;
  holdEnding(ending());
  settleBefore(
    "s1",
    new Promise<void>((resolve) => (flushed = resolve)).then(() =>
      // the batch that was in flight delivered one of the two events
      holdEnding(ending({ events: [event(2)] }))
    )
  );
  const pass = deliverOutbox();
  await Promise.resolve();
  expect(post).not.toHaveBeenCalled();
  flushed();
  await expect(pass).resolves.toBe(1);
  expect(post.mock.calls[0][1]).toEqual({ events: [event(2)] });
});

test("work that delivered the ending itself, or failed, leaves nothing stuck", async () => {
  holdEnding(ending());
  settleBefore(
    "s1",
    Promise.resolve().then(() => releaseEnding("s1"))
  );
  await expect(deliverOutbox()).resolves.toBe(0);
  expect(post).not.toHaveBeenCalled();

  holdEnding(ending({ events: [] }));
  settleBefore("s1", Promise.reject(new Error("the save failed")));
  await expect(deliverOutbox()).resolves.toBe(1);
  expect(paths()).toEqual(["sessions/s1/finish"]);
});

test("a delivery that gets no answer gives up at the deadline and keeps the ending", async () => {
  vi.useFakeTimers();
  holdEnding(ending({ events: [] }));
  post.mockImplementation(() => new Promise(() => undefined));
  const pass = deliverOutbox();
  await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS + 1);
  await expect(pass).resolves.toBe(0);
  expect(heldEndings().map((e) => e.sessionId)).toEqual(["s1"]);
  const { signal } = post.mock.calls[0][2] as { signal: AbortSignal };
  expect(signal.aborted).toBe(true);
});

test("a deadline fires once its time is up, unless it was called off", async () => {
  vi.useFakeTimers();
  const kept = deadline(1000);
  const off = deadline(1000);
  off.cancel();
  const slow = expect(
    within(new Promise(() => undefined), kept.signal)
  ).rejects.toMatchObject({ name: "TimeoutError" });
  const quick = within(Promise.resolve("in time"), kept.signal);
  await expect(quick).resolves.toBe("in time");
  await vi.advanceTimersByTimeAsync(1001);
  await slow;
  expect(off.signal.aborted).toBe(false);
  // a deadline already past refuses at once, and a late failure of the work is heard
  await expect(
    within(Promise.reject(new Error("late")), kept.signal)
  ).rejects.toMatchObject({ name: "TimeoutError" });
});

// --- a page that is hidden, not gone ---------------------------------------------------

/** The part of Web Locks the outbox uses: one holder per name, `ifAvailable` or wait. */
function fakeLocks() {
  const held = new Set<string>();
  const waiting = new Map<string, (() => void)[]>();
  const request = async (
    name: string,
    a: unknown,
    b?: (lock: object | null) => Promise<unknown>
  ) => {
    const callback = (typeof a === "function" ? a : b) as (
      lock: object | null
    ) => Promise<unknown>;
    const ifAvailable =
      typeof a === "object" && (a as { ifAvailable?: boolean }).ifAvailable;
    if (held.has(name)) {
      if (ifAvailable) return callback(null);
      await new Promise<void>((resolve) =>
        waiting.set(name, [...(waiting.get(name) ?? []), resolve])
      );
    }
    held.add(name);
    try {
      return await callback({ name });
    } finally {
      held.delete(name);
      waiting.get(name)?.shift()?.();
    }
  };
  vi.stubGlobal("navigator", { ...navigator, locks: { request } });
  return held;
}

test("an ending written by a page that is only hidden is held back while that page lives", async () => {
  fakeLocks();
  const lock = holdSessionLock("s1");
  await Promise.resolve();
  expect(lock.held()).toBe(true);
  holdEnding(ending({ live: true, aborted: true }));
  // another page of the app opens the home: the session is still being played
  await expect(deliverOutbox()).resolves.toBe(0);
  expect(post).not.toHaveBeenCalled();
  expect(heldEndings()).toHaveLength(1);
  // the page died (the browser frees its lock): now it is the ending of that session
  lock.release();
  expect(lock.held()).toBe(false);
  await Promise.resolve();
  await expect(deliverOutbox()).resolves.toBe(1);
  expect(post.mock.calls.at(-1)![1]).toMatchObject({ aborted: true });
  expect(heldEndings()).toEqual([]);
});

test("without Web Locks a session is never said to be held, and a live ending is sent", async () => {
  vi.stubGlobal("navigator", { ...navigator, locks: undefined });
  const lock = holdSessionLock("s1");
  await Promise.resolve();
  expect(lock.held()).toBe(false);
  expect(() => lock.release()).not.toThrow();
  holdEnding(ending({ live: true }));
  await expect(deliverOutbox()).resolves.toBe(1);
});

test("locks that fail do not hold an ending back for ever", async () => {
  vi.stubGlobal("navigator", {
    ...navigator,
    locks: {
      request: async () => {
        throw new DOMException("no", "SecurityError");
      },
    },
  });
  const lock = holdSessionLock("s1");
  await Promise.resolve();
  expect(lock.held()).toBe(false);
  holdEnding(ending({ live: true }));
  await expect(deliverOutbox()).resolves.toBe(1);
});

// --- as the page goes ------------------------------------------------------------------

test("as the page goes, one finish that may outlive it carries the undelivered events", async () => {
  holdEnding(ending({ aborted: true }));
  sendAsPageGoes(ending({ aborted: true }));
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0]).toEqual([
    "sessions/s1/finish",
    {
      summary: { "1-garden-gate": { level: 3 } },
      aborted: true,
      events: [event(1), event(2)],
    },
    { keepalive: true, lostSignIn: "throw" },
  ]);
  // should this page still be there to hear the answer, the ending is let go
  await act(async () => undefined);
  expect(heldEndings()).toEqual([]);
});

test("too many events for a request that outlives the page: the summary goes alone", () => {
  const many = Array.from({ length: 400 }, (_, i) => ({
    ...event(i),
    payload: { kind: "stimulus", note: "x".repeat(200) },
  }));
  sendAsPageGoes(ending({ events: many }));
  expect(post.mock.calls[0][1]).toEqual({
    summary: { "1-garden-gate": { level: 3 } },
    aborted: false,
    events: [],
  });
  // events already delivered are not sent again either
  post.mockClear();
  sendAsPageGoes(ending({ progress: { finishSent: true } }));
  expect(post.mock.calls[0][1]).toMatchObject({ events: [] });
});

test("as the page goes, an ending nobody answered for stays held; a final no lets it go", async () => {
  holdEnding(ending());
  post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  sendAsPageGoes(ending());
  await act(async () => undefined);
  expect(heldEndings()).toHaveLength(1);
  post.mockRejectedValueOnce(refused(404, "not_found"));
  sendAsPageGoes(ending());
  await act(async () => undefined);
  expect(heldEndings()).toEqual([]);
});

// --- before the program is read ---------------------------------------------------------

function renderDelivery(enabled = true, strict = false) {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const view = renderHook(({ on }: { on: boolean }) => useOutboxDelivery(on), {
    initialProps: { on: enabled },
    wrapper: ({ children }) => {
      const tree = (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
      return strict ? <StrictMode>{tree}</StrictMode> : tree;
    },
  });
  return { ...view, invalidate };
}

test("with nothing held the program is read at once, and nothing is asked", () => {
  const { result, invalidate } = renderDelivery();
  expect(result.current).toBe(true);
  expect(post).not.toHaveBeenCalled();
  expect(invalidate).not.toHaveBeenCalled();
});

test("a held ending is delivered before the program is read, once, and the person's queries are asked again", async () => {
  holdEnding(ending({ events: [] }));
  let answer: () => void = () => undefined;
  post.mockImplementationOnce(() => new Promise<void>((r) => (answer = r)));
  const { result, invalidate } = renderDelivery(true, true);
  expect(result.current).toBe(false);
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  await act(async () => answer());
  await waitFor(() => expect(result.current).toBe(true));
  expect(paths()).toEqual(["sessions/s1/finish"]);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["me"] });
  expect(heldEndings()).toEqual([]);
});

test("an ending that cannot be delivered now does not keep the program from being read", async () => {
  holdEnding(ending({ events: [] }));
  post.mockRejectedValue(new TypeError("Failed to fetch"));
  const { result, invalidate } = renderDelivery();
  await waitFor(() => expect(result.current).toBe(true));
  expect(invalidate).not.toHaveBeenCalled();
  expect(heldEndings()).toHaveLength(1);
});

test("nothing is sent for a reader that is not asking yet", async () => {
  holdEnding(ending({ events: [] }));
  const { result, rerender } = renderDelivery(false);
  await act(async () => undefined);
  expect(post).not.toHaveBeenCalled();
  expect(result.current).toBe(false);
  rerender({ on: true });
  await waitFor(() => expect(result.current).toBe(true));
  expect(paths()).toEqual(["sessions/s1/finish"]);
});
