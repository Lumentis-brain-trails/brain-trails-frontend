import { expect, test } from "vitest";
import {
  type MomentEvent,
  type MomentState,
  SETTLE,
  clearingConfig,
  momentStart,
  momentStep,
  refusedToday,
  rememberRefusal,
  restThreshold,
  settledFor,
} from "./moment";

/** A session told in a few words: seconds of a value, one sample each. */
function session(start: MomentState = momentStart()) {
  let state = start;
  let at = 0;
  const step = (event: MomentEvent) => (state = momentStep(state, event));
  const told = {
    hear(seconds: number, smoothed: number, gated = false) {
      for (let k = 0; k < seconds; k += 1)
        step({ type: "sample", sample: { at: ++at, smoothed, gated } });
      return told;
    },
    hole(seconds: number) {
      at += seconds;
      return told;
    },
    rest(values = [2, 2.2, 2.4]) {
      step({ type: "rest_started" });
      for (let k = 0; k < 60; k += 1) told.hear(1, values[k % values.length]);
      step({ type: "rest_ended" });
      return told;
    },
    start(measurement = false) {
      step({ type: "round_started", measurement });
      return told;
    },
    /** Ends the round; true when Frank is there. */
    end(next = true) {
      return step({ type: "round_ended", next }).asking;
    },
    answer(answer: "yes" | "keep_playing") {
      step({ type: "answered", answer });
      return told;
    },
    get state() {
      return state;
    },
  };
  return told;
}
const AWAY = 4;
const HERE = 1.5;

test("he comes at the end of a game that went far, and never during it", () => {
  const s = session().rest().start().hear(60, HERE).hear(60, AWAY);
  expect(s.state.asking).toBe(false);
  expect(s.end()).toBe(true);
});

test("he does not come when the signal stayed, or came back", () => {
  expect(session().rest().start().hear(120, HERE).end()).toBe(false);
  const back = session().rest().start().hear(60, AWAY).hear(20, HERE);
  expect(back.end()).toBe(false);
  const short = session().rest().start().hear(60, HERE).hear(20, AWAY);
  expect(short.end()).toBe(false);
});

test("never in the measurement round, and never with no game to go back to", () => {
  expect(session().rest().start(true).hear(120, AWAY).end()).toBe(false);
  expect(session().rest().start().hear(120, AWAY).end(false)).toBe(false);
});

test("never without a threshold of this session's own", () => {
  expect(session().start().hear(120, AWAY).end()).toBe(false);
  const dirtyRest = session();
  momentStep(dirtyRest.state, { type: "rest_started" });
  expect(restThreshold([2, 3], 5, "down")).toBeNull();
  expect(restThreshold([], 60, "down")).toBeNull();
});

test("the far side is above for a ratio to lower, below for a band to raise", () => {
  const values = Array.from({ length: 101 }, (_, k) => k);
  expect(restThreshold(values, 60, "down")).toBeCloseTo(90);
  expect(restThreshold(values, 60, "up")).toBeCloseTo(10);
});

test("a dirty signal gives no reason, and takes the question away", () => {
  expect(session().rest().start().hear(120, AWAY, true).end()).toBe(false);
  // a reason, and then the headband slips for the round's last seconds
  const slipped = session().rest().start().hear(80, AWAY).hear(15, AWAY, true);
  expect(slipped.end()).toBe(false);
  // a blink in the middle only waits
  const blink = session()
    .rest()
    .start()
    .hear(30, AWAY)
    .hear(2, AWAY, true)
    .hear(30, AWAY);
  expect(blink.end()).toBe(true);
});

test("a hole in the signal starts the counting again", () => {
  const s = session().rest().start().hear(35, AWAY).hole(20).hear(10, AWAY);
  expect(s.end()).toBe(false);
});

test("at most twice in a session, and not one right after the other", () => {
  const s = session().rest();
  const round = (seconds: number) => s.start().hear(seconds, AWAY).end();
  expect(round(120)).toBe(true);
  s.answer("yes");
  expect(round(120)).toBe(false); // too soon
  expect(round(180)).toBe(true);
  s.answer("yes");
  expect(round(600)).toBe(false);
  expect(s.state.offers).toBe(2);
});

test("after a keep playing he does not ask again, today", () => {
  const s = session().rest().start().hear(120, AWAY);
  expect(s.end()).toBe(true);
  s.answer("keep_playing");
  expect(s.start().hear(600, AWAY).end()).toBe(false);
  const later = session(momentStart(true)).rest().start().hear(120, AWAY);
  expect(later.end()).toBe(false);
});

test("the refusal lasts until midnight, for that person", () => {
  const kept = new Map<string, string>();
  const store = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
  const evening = new Date(2026, 11, 23, 23, 50);
  rememberRefusal("anna", store, evening);
  expect(refusedToday("anna", store, evening)).toBe(true);
  expect(refusedToday("bruno", store, evening)).toBe(false);
  expect(refusedToday("anna", store, new Date(2026, 11, 24, 0, 10))).toBe(
    false
  );
  const closed = {
    getItem: () => {
      throw new Error("closed");
    },
    setItem: () => {
      throw new Error("closed");
    },
  };
  rememberRefusal("anna", closed, evening);
  expect(refusedToday("anna", closed, evening)).toBe(false);
  expect(refusedToday("anna", undefined, evening)).toBe(false);
});

test("the clearing runs on the person's threshold and settles after a while there", () => {
  const config = clearingConfig(2.4);
  expect(config.threshold).toEqual({ mode: "fixed", value: 2.4 });
  expect([config.baseline_s, config.duration_s]).toEqual([0, 120]);
  let held = 0;
  held = settledFor(held, 0.95, 10);
  held = settledFor(held, 0.95, 6);
  expect(held).toBeGreaterThanOrEqual(SETTLE.holdS);
  expect(settledFor(held, 0.5, 1)).toBe(0);
});
