import { describe, expect, it } from "vitest";
import {
  type ExerciseDetail,
  ExerciseSession,
  type HostClock,
  markerKind,
} from "./host";
import {
  CHANNEL,
  clockOffset,
  envelope,
  parseExerciseMessage,
} from "./protocol";

const DETAIL: ExerciseDetail = {
  slug: "garden-gate",
  version: "1.0.0",
  state: "published",
  base_url: "https://exercises.example/garden-gate/1.0.0/",
  entry: "index.html",
  level: 2,
  manifest: {
    difficulty: { min: 1, max: 8 },
    trial_events: [{ type: "trial_start" }, { type: "response" }],
    round: { min_s: 120, max_s: 240 },
  },
};

function fakeClock(
  start = 1_000_000
): HostClock & { advance(ms: number): void } {
  let now = start;
  return {
    nowEpochMs: () => now,
    toPerformanceMs: (epoch) => epoch - start + 50,
    advance: (ms) => {
      now += ms;
    },
  };
}

const round = {
  seconds: 180,
  level: 20,
  seed: 7,
  locale: "it",
  reducedMotion: false,
};

describe("the wire protocol", () => {
  it("ignores traffic that is not an exercise's", () => {
    expect(parseExerciseMessage("hello")).toBeNull();
    expect(
      parseExerciseMessage({
        channel: "other",
        message: { type: "ready", sdk: 1 },
      })
    ).toBeNull();
    expect(
      parseExerciseMessage(envelope({ type: "launch_rockets" }))
    ).toBeNull();
  });

  it("refuses non-finite numbers and nested payloads", () => {
    const event = (payload: unknown, t: unknown = 5) =>
      envelope({
        type: "event",
        event: { t_host_ms: t, type: "response", payload },
      });
    expect(parseExerciseMessage(event({ rt_ms: 412 }))).not.toBeNull();
    expect(parseExerciseMessage(event({ rt_ms: Infinity }))).toBeNull();
    expect(parseExerciseMessage(event({ deep: { x: 1 } }))).toBeNull();
    expect(parseExerciseMessage(event({}, Number.NaN))).toBeNull();
    expect(
      parseExerciseMessage(
        envelope({ type: "event", event: { t_host_ms: 1, type: "Bad Type" } })
      )
    ).toBeNull();
  });

  it("keeps the offset of the shortest round trip", () => {
    // host is 1000 ms ahead; the slow sample would say 1040
    const samples = [
      { sentMs: 0, hostMs: 1120, receivedMs: 160 },
      { sentMs: 200, hostMs: 1205, receivedMs: 210 },
    ];
    expect(clockOffset(samples)).toEqual({ offsetMs: 1000, roundTripMs: 10 });
    expect(clockOffset([])).toBeNull();
  });
});

describe("ExerciseSession", () => {
  it("answers ready with init at the clamped level and pings with pongs", () => {
    const clock = fakeClock();
    const session = new ExerciseSession(DETAIL, round, clock);
    const [init] = session.receive(envelope({ type: "ready", sdk: 1 }));
    expect(init).toMatchObject({
      kind: "send",
      message: { type: "init", level: 8, seed: 7, locale: "it" },
    });
    clock.advance(30);
    const [pong] = session.receive(
      envelope({ type: "clock_ping", id: 3, exercise_ms: 42 })
    );
    expect(pong).toEqual({
      kind: "send",
      message: {
        type: "clock_pong",
        id: 3,
        exercise_ms: 42,
        host_ms: 1_000_030,
      },
    });
  });

  it("sends the ground and sound: black unless the app asks for light", () => {
    const dark = new ExerciseSession(DETAIL, round, fakeClock());
    expect(dark.receive(envelope({ type: "ready", sdk: 1 }))[0]).toMatchObject({
      message: { type: "init", appearance: "dark", sound: true },
    });
    const light = new ExerciseSession(
      DETAIL,
      { ...round, appearance: "light", sound: false },
      fakeClock()
    );
    expect(light.receive(envelope({ type: "ready", sdk: 1 }))[0]).toMatchObject(
      {
        message: { type: "init", appearance: "light", sound: false },
      }
    );
  });

  it("tells the task when the scored round starts, after the teaching", () => {
    const session = new ExerciseSession(DETAIL, round, fakeClock());
    session.receive(envelope({ type: "ready", sdk: 1 }));
    expect(
      session.receive(envelope({ type: "round_start", round: 1 }))
    ).toEqual([{ kind: "round_start" }]);
    expect(
      session.receive(envelope({ type: "round_start", round: Number.NaN }))
    ).toEqual([]);
  });

  it("refuses an SDK it does not speak", () => {
    const session = new ExerciseSession(DETAIL, round, fakeClock());
    expect(session.receive(envelope({ type: "ready", sdk: 2 }))).toEqual([
      { kind: "incompatible", sdk: 2 },
    ]);
  });

  it("turns declared events into markers on the runner's clock and drops the rest", () => {
    const clock = fakeClock();
    const session = new ExerciseSession(DETAIL, round, clock);
    session.receive(envelope({ type: "ready", sdk: 1 }));
    clock.advance(5000);
    const send = (type: string, t: number) =>
      session.receive(
        envelope({
          type: "event",
          event: { t_host_ms: t, type, payload: { rt_ms: 400 } },
        })
      );
    const [marker] = send("response", 1_004_000);
    expect(marker).toEqual({
      kind: "marker",
      draft: {
        label: "response",
        kind: "response",
        meta: {
          rt_ms: 400,
          exercise: "garden-gate@1.0.0",
          timing_source: "ui",
        },
      },
      atHostMs: 4050,
    });
    const [forged] = session.receive(
      envelope({
        type: "event",
        event: {
          t_host_ms: 1_004_000,
          type: "response",
          payload: { kind: "outcome", step_id: "x", rt_ms: 1 },
        },
      })
    );
    expect(forged).toMatchObject({
      draft: { kind: "response", meta: { rt_ms: 1 } },
    });
    expect(
      (forged as { draft: { meta: Record<string, unknown> } }).draft.meta
    ).not.toHaveProperty("step_id");
    expect(send("not_declared", 1_004_000)).toEqual([]);
    expect(send("response", 1_100_000)).toEqual([]); // claims a time in the future
    expect(send("response", 990_000)).toEqual([]); // before the round
    expect(session.counts).toEqual({ events: 2, dropped: 3 });
  });

  it("ends once, with the level clamped and the counts", () => {
    const session = new ExerciseSession(DETAIL, round, fakeClock());
    session.receive(envelope({ type: "ready", sdk: 1 }));
    const [end] = session.receive(
      envelope({ type: "end", summary: { d_prime: 1.9 }, next_level: 0 })
    );
    expect(end).toEqual({
      kind: "end",
      summary: { d_prime: 1.9, events: 0, dropped: 0 },
      level: 1,
    });
    expect(
      session.receive(envelope({ type: "end", summary: {}, next_level: 3 }))
    ).toEqual([]);
  });

  it("names marker families from event types", () => {
    expect(markerKind("response")).toBe("response");
    expect(markerKind("trial_start")).toBe("stage");
    expect(markerKind("display")).toBe("stimulus");
    expect(CHANNEL).toBe("braintrails.exercise");
  });
});
