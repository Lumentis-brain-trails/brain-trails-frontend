/**
 * The endings of training sessions that have not reached the server yet, kept on this
 * device until they do.
 *
 * A session without a headband ends with one request, `finish`, and it carries what
 * counts for the person: each exercise's summary and the level it ended on (backend
 * V5-0007). When that request does not get through (no connection, a sign-in that ran
 * out mid-session, a page closed or put away by the tablet) the ending would go with
 * the page. So it is written here first, in `localStorage`, and sent again:
 * - as the page goes away, in one small request allowed to outlive it
 *   (`sendAsPageGoes`);
 * - the next time the person's program is read (`useOutboxDelivery`, inside
 *   `useMyProgram`: the home's card, the session's first screen), before the read, so
 *   the program already counts the session.
 *
 * An ending leaves on a 2xx, or on an answer that can never become one (`isFinal`: the
 * session is gone, or is not this account's). Sending one twice is safe: `finish` on a
 * closed session answers with the session unchanged, and events are de-duplicated on
 * `(t, type, seq)`. It holds nothing the app does not send the server anyway (the
 * session's id, the summary, the events no batch had delivered), it is dropped after a
 * day, and signing out forgets the endings of whoever leaves (`clearOutbox`).
 *
 * Each ending is kept with its account (`src/lib/whose.ts`) and seen, sent and forgotten
 * for that one only: a sign-in that ran out leaves it here, and who signs in next may be
 * somebody else.
 *
 * A page that is only hidden may still be alive, with its session going on: what it
 * writes is marked `live` and held back while that page holds the session's Web Lock,
 * which the browser frees when the page dies. Where there are no Web Locks nothing is
 * written on hiding, and a page killed while hidden keeps its events but not its levels.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { accountHere, useAccountHere } from "@/lib/whose";
import { ApiRequestError, api } from "@/lib/api";
import type { WireEvent } from "@/lib/protocol/marker";
import {
  type CaptureKeys,
  type FinishProgress,
  finishSession,
} from "@/lib/protocol/session";

/** The one `localStorage` key of the outbox. */
export const OUTBOX_KEY = "bt-session-outbox";

/** How long a save may take before the person is told it is not saved yet. */
export const SAVE_TIMEOUT_MS = 15_000;

/** After a day the server gave up on the session long ago: nothing to deliver. */
const MAX_AGE_MS = 24 * 3600 * 1000;

/** What a request allowed to outlive its page may weigh (the browser's cap is 64 KiB). */
const KEEPALIVE_BYTES = 60_000;

/** A session's ending as it is kept: what `finish` needs, and how far it got. */
export interface HeldEnding {
  sessionId: string;
  /** Each step's own summary by step id, with the level it ended on. */
  summary: Record<string, unknown>;
  aborted: boolean;
  /** `finishSent` once every event was delivered: a retry then sends finish alone. */
  progress: FinishProgress;
  /** The events no batch had delivered, already within the endpoint's size cap. */
  events: WireEvent[];
  /** When it was first put here (epoch ms). */
  heldAt: number;
  /** The headband's files, once they went up: finish still has to name them. */
  capture?: CaptureKeys;
  /** A session with the headband whose recording never went up: its games are kept. */
  headbandLost?: boolean;
  /** Whose it is; missing until the account of this browser is known (`ownEndings`). */
  account?: string;
  /** Written by a page that was hidden, not gone: held back while that page lives. */
  live?: boolean;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked: nothing can be kept, the app works as before
  }
}

function isHeld(raw: unknown): raw is HeldEnding {
  if (typeof raw !== "object" || raw === null) return false;
  const e = raw as Record<string, unknown>;
  return (
    typeof e.sessionId === "string" &&
    e.sessionId !== "" &&
    typeof e.summary === "object" &&
    e.summary !== null &&
    typeof e.aborted === "boolean" &&
    typeof e.progress === "object" &&
    e.progress !== null &&
    Array.isArray(e.events) &&
    typeof e.heldAt === "number"
  );
}

/**
 * The endings still held for the account that is here, oldest first; what is unreadable
 * or a day old is left out.
 */
export function heldEndings(now: number = Date.now()): HeldEnding[] {
  const account = accountHere() ?? undefined;
  return allEndings(now).filter((e) => e.account === account);
}

/** Every ending on the device, whoever's. */
function allEndings(now: number = Date.now()): HeldEnding[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw: unknown = JSON.parse(store.getItem(OUTBOX_KEY) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter(isHeld).filter((e) => now - e.heldAt < MAX_AGE_MS)
      : [];
  } catch {
    return [];
  }
}

function put(endings: HeldEnding[]): void {
  const store = storage();
  if (!store) return;
  try {
    if (endings.length === 0) store.removeItem(OUTBOX_KEY);
    else store.setItem(OUTBOX_KEY, JSON.stringify(endings));
  } catch {
    // no room for the events: the summaries alone, which are what holds the levels
    try {
      const light = endings.map((e) => ({ ...e, events: [] }));
      store.setItem(OUTBOX_KEY, JSON.stringify(light));
    } catch {
      // nothing can be kept on this device
    }
  }
}

/** Keep an ending, in place of what was held for the same session. */
export function holdEnding(ending: Omit<HeldEnding, "heldAt">): void {
  const held = allEndings();
  const before = held.find((e) => e.sessionId === ending.sessionId);
  put([
    ...held.filter((e) => e.sessionId !== ending.sessionId),
    {
      ...ending,
      account: ending.account ?? before?.account ?? accountHere() ?? undefined,
      heldAt: before?.heldAt ?? Date.now(),
    },
  ]);
}

/** Let an ending go: it was delivered, or its session goes on. */
export function releaseEnding(sessionId: string): void {
  const held = allEndings();
  if (held.some((e) => e.sessionId === sessionId))
    put(held.filter((e) => e.sessionId !== sessionId));
}

/**
 * Forget what is held for the account that is signing out of this device, and what is
 * nobody's. Another's stays: they never signed out, and it goes when they are back.
 */
export function clearOutbox(): void {
  const account = accountHere();
  put(allEndings().filter((e) => e.account && e.account !== account));
}

/**
 * Give the endings kept with no account (before accounts were kept, or before this one
 * was known) to `account`, or to nobody: null forgets them, since whose they are can no
 * longer be told.
 */
export function ownEndings(account: string | null): void {
  const held = allEndings();
  if (held.every((e) => e.account)) return;
  put(
    held.flatMap((e) => (e.account ? [e] : account ? [{ ...e, account }] : []))
  );
}

/**
 * Whether a failure is an answer that can never become a saved session, so that asking
 * again is pointless: the server understood and refused (the session does not exist
 * any more, or is not this account's). No answer at all, a sign-in that ran out, a
 * server error or "slow down" are all worth another try.
 */
export function isFinal(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return false;
  const { status } = error;
  return (
    status >= 400 &&
    status < 500 &&
    status !== 401 &&
    status !== 408 &&
    status !== 429
  );
}

/**
 * A signal that fires after `ms`. Made with `setTimeout` rather than
 * `AbortSignal.timeout`, so a caller can call it off and a test's clock can drive it.
 */
export function deadline(ms: number): { signal: AbortSignal; cancel(): void } {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException("timed out", "TimeoutError")),
    ms
  );
  return { signal: controller.signal, cancel: () => clearTimeout(timer) };
}

/**
 * `work`, or a rejection the moment `signal` fires: whoever awaits it never waits past
 * the deadline, whatever the work itself does with the signal.
 */
export function within<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    // listened to even when the deadline wins: its late failure is nobody's surprise
    work.then(resolve, reject);
    const give = () => reject(signal.reason);
    if (signal.aborted) give();
    else signal.addEventListener("abort", give, { once: true });
  });
}

// --- a page that is hidden, not gone -------------------------------------------------

const lockName = (sessionId: string) => `bt-session-${sessionId}`;

function locks(): LockManager | undefined {
  return typeof navigator === "undefined" ? undefined : navigator.locks;
}

/** The page's hold on its session: `held()` once the browser granted it. */
export interface SessionLock {
  held(): boolean;
  release(): void;
}

/**
 * Hold the session's Web Lock for as long as this page runs it. The browser frees it
 * when the page dies, which is how another page knows a `live` ending is safe to send.
 * Without Web Locks it is never held, and nothing `live` is written.
 */
export function holdSessionLock(sessionId: string): SessionLock {
  const manager = locks();
  let held = false;
  let free: () => void = () => undefined;
  if (manager) {
    const released = new Promise<void>((resolve) => (free = resolve));
    void manager
      .request(lockName(sessionId), () => {
        held = true;
        return released;
      })
      .catch(() => undefined);
  }
  return {
    held: () => held,
    release: () => {
      held = false;
      free();
    },
  };
}

async function pageIsGone(sessionId: string): Promise<boolean> {
  const manager = locks();
  if (!manager) return true;
  try {
    return await manager.request(
      lockName(sessionId),
      { ifAvailable: true },
      async (lock) => lock !== null
    );
  } catch {
    return true;
  }
}

// --- sending ---------------------------------------------------------------------------

/** Work an ending waits for before it is sent: its sink's flush, a save under way. */
const settling = new Map<string, Promise<unknown>>();

/**
 * Hold a session's ending back until `work` settles (a batch of its events still in
 * flight, a save already trying), so the outbox never sends over it.
 */
export function settleBefore(sessionId: string, work: Promise<unknown>): void {
  const settled: Promise<unknown> = work
    .catch(() => undefined)
    .finally(() => {
      if (settling.get(sessionId) === settled) settling.delete(sessionId);
    });
  settling.set(sessionId, settled);
}

async function deliver(ending: HeldEnding): Promise<boolean> {
  const progress: FinishProgress = { ...ending.progress };
  const limit = deadline(SAVE_TIMEOUT_MS);
  try {
    await within(
      finishSession(
        ending.sessionId,
        {
          summary: ending.summary,
          aborted: ending.aborted,
          capture: ending.capture,
          headbandLost: ending.headbandLost,
          events: ending.events,
          // a sign-in that ran out is no reason to leave the page: it stays held
          write: { lostSignIn: "throw", signal: limit.signal },
        },
        progress
      ),
      limit.signal
    );
    releaseEnding(ending.sessionId);
    return true;
  } catch (error) {
    if (isFinal(error)) {
      // a refusal of somebody who signed in meanwhile says nothing of this ending
      if (accountHere() === ending.account) releaseEnding(ending.sessionId);
    } else if (progress.finishSent && !ending.progress.finishSent)
      // its events are in: the next try sends finish alone
      holdEnding({ ...ending, progress, events: [] });
    return false;
  } finally {
    limit.cancel();
  }
}

async function deliverAll(): Promise<number> {
  let delivered = 0;
  const tried = new Set<string>();
  // read again at every turn: an ending handed over while this runs is taken too
  for (;;) {
    if (accountHere() === null) return delivered; // nobody can say whose they are
    const next = heldEndings().find((e) => !tried.has(e.sessionId));
    if (!next) return delivered;
    tried.add(next.sessionId);
    await settling.get(next.sessionId);
    // as it stands now: what it waited for may have delivered it, or sent its events
    const ending = heldEndings().find((e) => e.sessionId === next.sessionId);
    if (!ending) continue;
    if (ending.live && !(await pageIsGone(ending.sessionId))) continue;
    if (await deliver(ending)) delivered += 1;
  }
}

let delivering: Promise<number> | null = null;

/**
 * Send every held ending that can be sent, one pass at a time: callers that arrive
 * while a pass runs share it. Resolves to how many were delivered; never rejects.
 */
export function deliverOutbox(): Promise<number> {
  delivering ??= deliverAll()
    .catch(() => 0)
    .finally(() => {
      delivering = null;
    });
  return delivering;
}

/**
 * Send an ending as its page goes away: one `finish` with the undelivered events
 * inside (the contract takes them), marked to outlive the page. The events are left out
 * when they would push the request past what the browser lets through, because the
 * summary is what keeps the levels. The ending stays held until an answer says
 * otherwise, which this page may never hear.
 */
export function sendAsPageGoes(ending: Omit<HeldEnding, "heldAt">): void {
  const body = {
    summary: ending.summary,
    aborted: ending.aborted,
    ...(ending.capture ? { capture: ending.capture } : {}),
    ...(ending.headbandLost ? { headband_lost: true } : {}),
    events: ending.progress.finishSent ? [] : ending.events,
  };
  const fits =
    new TextEncoder().encode(JSON.stringify(body)).length <= KEEPALIVE_BYTES;
  api
    .post(
      `sessions/${ending.sessionId}/finish`,
      fits ? body : { ...body, events: [] },
      { keepalive: true, lostSignIn: "throw" }
    )
    .then(
      () => releaseEnding(ending.sessionId),
      (error: unknown) => {
        if (isFinal(error)) releaseEnding(ending.sessionId);
      }
    );
}

/**
 * Deliver what is held before the program is read. False while an ending is being
 * sent, true once the attempt is over (at once when nothing is held); the person's
 * queries are asked again when something got through.
 */
export function useOutboxDelivery(enabled = true): boolean {
  const queryClient = useQueryClient();
  // once more when it is known who is here: until then nothing may be sent
  const account = useAccountHere();
  const [settled, setSettled] = useState(() => heldEndings().length === 0);
  useEffect(() => {
    if (!enabled) return;
    let listening = true;
    void deliverOutbox().then((delivered) => {
      // the week's circles, the levels and the list of sessions have moved
      if (delivered > 0)
        void queryClient.invalidateQueries({ queryKey: ["me"] });
      if (listening) setSettled(true);
    });
    return () => {
      listening = false;
    };
  }, [account, enabled, queryClient]);
  return settled;
}
