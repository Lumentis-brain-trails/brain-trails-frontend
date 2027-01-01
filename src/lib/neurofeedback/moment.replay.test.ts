/**
 * The rule on whole sessions: the recording the engine is tested on, and invented
 * sessions told four ways. These are the numbers behind `MOMENT_RULES`; a change of a
 * rule moves them, and then this file says how often Frank would come.
 */
import { expect, test } from "vitest";
import { NeurofeedbackEngine, SFREQ } from "./engine";
import {
  LISTEN_CONFIG,
  type MomentEvent,
  momentStart,
  momentStep,
} from "./moment";
import { type Story, play, sessionEvents } from "./moment.fixture";
import { type Recording, makeRecording, packetsOf } from "./recording.fixture";

/** One minute of rest and one game of two, through the real engine. */
function listenTo(recording: Recording): boolean {
  const engine = new NeurofeedbackEngine(LISTEN_CONFIG);
  let state = momentStart();
  const step = (event: MomentEvent) => (state = momentStep(state, event));
  const start = recording.firstIndex / SFREQ;
  let playing = false;
  step({ type: "rest_started" });
  for (const packet of packetsOf(recording))
    for (const out of engine.push(packet)) {
      if (out.type !== "update") continue;
      const at = out.update.sampleEnd / SFREQ;
      if (!playing && at - start >= 60) {
        playing = true;
        step({ type: "rest_ended" });
        step({ type: "round_started", measurement: false });
      }
      step({
        type: "sample",
        sample: {
          at,
          smoothed: out.update.smoothed,
          gated: out.update.gated !== null,
        },
      });
    }
  expect(state.threshold).not.toBeNull();
  return step({ type: "round_ended", next: true }).asking;
}

test("on the engine's recording he never comes: nothing in it leaves the rest", () => {
  const recording = makeRecording({
    seconds: 180,
    alphaOn: [[80, 120]],
    blinks: [12, 31, 70, 95, 130, 161],
    jaw: [[140, 146]],
  });
  expect(listenTo(recording)).toBe(false);
});

test("the same recording with more theta at the forehead brings him", () => {
  const recording = makeRecording({ seconds: 180, blinks: [12, 70, 130] });
  for (const channel of ["AF7", "AF8"] as const)
    recording.samples[channel] = recording.samples[channel].map((v, i) =>
      i > 90 * SFREQ ? v + 8 * Math.sin((2 * Math.PI * 6 * i) / SFREQ) : v
    );
  expect(listenTo(recording)).toBe(true);
});

const SESSIONS = 40;
function replay(story: Story) {
  let with_ = 0;
  let total = 0;
  for (let seed = 1; seed <= SESSIONS; seed += 1) {
    const { after } = play(sessionEvents(story, seed));
    expect(after.length).toBeLessThanOrEqual(2);
    expect(after).not.toContain(0); // the measured round
    expect(after).not.toContain(5); // nothing follows the last game
    with_ += after.length > 0 ? 1 : 0;
    total += after.length;
  }
  return { share: with_ / SESSIONS, mean: total / SESSIONS };
}

test("rare when playing is like resting, likely when the signal leaves", () => {
  const present = replay("present");
  const steady = replay("steady");
  const away = replay("away");
  expect(present.share).toBeLessThanOrEqual(0.2);
  expect(steady.share).toBeLessThanOrEqual(0.4);
  expect(away.share).toBeGreaterThanOrEqual(0.75);
  expect(away.mean).toBeLessThanOrEqual(1.6);
  expect(replay("dirty").share).toBe(0);
}, 30_000);

test("somebody who said keep playing is asked once, however far they go", () => {
  for (let seed = 1; seed <= 10; seed += 1)
    expect(
      play(sessionEvents("away", seed), "keep_playing").after.length
    ).toBeLessThanOrEqual(1);
});
