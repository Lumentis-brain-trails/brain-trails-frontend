import { expect, test } from "vitest";
import { ApiRequestError } from "@/lib/api";
import type { MyEntitlements } from "@/lib/entitlements";
import {
  type MyProgram,
  type ProgramSlot,
  rhythmCircles,
  sessionOffer,
  trainedToday,
  trainingView,
} from "./programs";

const ent = (tier: MyEntitlements["tier"]): MyEntitlements => ({
  enabled: true,
  tier,
  grants: [],
  trial_available: tier === "free",
});
const ok = <T>(data: T) => ({ data, error: null, isError: false });
const pending = { data: undefined, error: null, isError: false };
const failed = (status: number, code: string) => ({
  data: undefined,
  error: new ApiRequestError(status, { code, message: code }),
  isError: true,
});
const program = { program: "calm-path" } as MyProgram;

test("loading until both the tier and the program have answered", () => {
  expect(trainingView(pending, pending).kind).toBe("loading");
  expect(trainingView(ok(ent("pro")), pending).kind).toBe("loading");
});

test("Pro gets the path and their history", () => {
  const view = trainingView(ok(ent("pro")), ok(program));
  expect(view).toMatchObject({ kind: "program", history: true });
});

test("a clinic's patient on Free gets their carer's program, never their history", () => {
  const view = trainingView(ok(ent("free")), ok(program));
  expect(view).toMatchObject({ kind: "program", history: false });
});

test("Free without a carer's program gets the Free screen", () => {
  const view = trainingView(ok(ent("free")), failed(403, "tier_required"));
  expect(view.kind).toBe("free");
});

test("a client waiting for their carer, and other failures", () => {
  expect(trainingView(ok(ent("pro")), failed(404, "no_program"))).toMatchObject(
    { kind: "waiting", history: true }
  );
  expect(trainingView(ok(ent("pro")), failed(500, "boom")).kind).toBe("error");
  expect(trainingView(failed(500, "boom"), pending).kind).toBe("error");
});

test("the week's rhythm as circles: done first, extra sessions add circles", () => {
  expect(rhythmCircles({ due: 3, done: 2 })).toEqual([true, true, false]);
  expect(rhythmCircles({ due: 3, done: 4 })).toEqual([true, true, true, true]);
  expect(rhythmCircles({ due: 0, done: 0 })).toEqual([]);
});

test("trained today: the last session's day is the reader's own calendar day", () => {
  // local getters on purpose: the day is the person's, not UTC's
  const evening = new Date(2026, 11, 10, 23, 30);
  expect(trainedToday({ last_session_on: "2026-12-10" }, evening)).toBe(true);
  expect(trainedToday({ last_session_on: "2026-12-09" }, evening)).toBe(false);
  expect(trainedToday({ last_session_on: null }, evening)).toBe(false);
  expect(
    trainedToday({ last_session_on: "2027-01-05" }, new Date(2027, 0, 5, 0, 1))
  ).toBe(true);
});

test("trained today: the server's verdict wins over this browser's calendar", () => {
  const evening = new Date(2026, 11, 10, 23, 30);
  // the browser already reads tomorrow where the person's day is still today, or the
  // other way round: the server counted the days, so it is the one to say
  expect(
    trainedToday(
      { last_session_on: "2026-12-09", trained_today: true },
      evening
    )
  ).toBe(true);
  expect(
    trainedToday(
      { last_session_on: "2026-12-10", trained_today: false },
      evening
    )
  ).toBe(false);
});

test("what the first screen offers is read from the program, without starting anything", () => {
  const slot = (over: Partial<ProgramSlot>): ProgramSlot => ({
    exercise: "garden-gate",
    role: "core",
    minutes: 2,
    available: true,
    version: "0.2.0",
    title: null,
    level: 2,
    level_source: "staircase",
    ...over,
  });
  const today = {
    index: 0,
    minutes: 16,
    slots: [
      slot({}),
      slot({ exercise: "post-office", minutes: 7 }),
      // not published yet: neither played nor counted
      slot({ exercise: "recipe", minutes: 7, available: false, version: null }),
    ],
  };
  const offer = sessionOffer({ today, week_complete: false });
  expect(offer).toMatchObject({ kind: "session", minutes: 9 });
  expect(
    offer.kind === "session" && offer.slots.map((s) => s.exercise)
  ).toEqual(["garden-gate", "post-office"]);
  // a session whose slots carry no time is still "about a minute", never none
  expect(
    sessionOffer({
      today: { ...today, slots: [slot({ minutes: 0 })] },
      week_complete: false,
    })
  ).toMatchObject({ kind: "session", minutes: 1 });
  expect(
    sessionOffer({
      today: { ...today, slots: [slot({ available: false })] },
      week_complete: false,
    })
  ).toEqual({ kind: "not_ready" });
  // the week's rhythm is done: one more may be played; otherwise nothing is asked now
  expect(sessionOffer({ today: null, week_complete: true })).toEqual({
    kind: "extra",
  });
  expect(sessionOffer({ today: null, week_complete: false })).toEqual({
    kind: "none",
  });
});
