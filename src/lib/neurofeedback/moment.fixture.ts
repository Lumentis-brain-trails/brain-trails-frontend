/**
 * Invented sessions for the rule of the moment: rests, the measurement round, games.
 *
 * The signal is the ratio theta over beta as the engine smooths it. Its logarithm is the
 * person's level, a slow wander (a minute or so) and the quick noise of one-second
 * windows; sizes are plausible for frontal dry electrodes, not measured. So what a replay
 * on it says is how the rule behaves under each story, not how often real people drift.
 */
import { mulberry32 } from "@/lib/protocol/rng";
import { HOP_SAMPLES, SFREQ } from "./engine";
import {
  type MomentEvent,
  type MomentState,
  momentStart,
  momentStep,
} from "./moment";

export type Story =
  /** The games are like the rest. */
  | "steady"
  /** More present in the games than at rest, as playing usually is. */
  | "present"
  /** From the third game on the level climbs and stays up. */
  | "away"
  /** As `away`, with the gate closed most of the time. */
  | "dirty";

const LEVEL: Record<Story, (game: number, share: number) => number> = {
  steady: () => 0,
  present: () => -0.12,
  away: (game, share) => (game < 2 ? 0 : 0.35 * Math.min(1, share * 2)),
  dirty: (game, share) => (game < 2 ? 0 : 0.35 * Math.min(1, share * 2)),
};

const DT = HOP_SAMPLES / SFREQ;
const SMOOTHING_S = 5;

/** The events of one session: a minute of rest, the measured round, `games` games. */
export function* sessionEvents(
  story: Story,
  seed: number,
  games = 5,
  roundS = 180
): Generator<MomentEvent> {
  const rng = mulberry32(seed);
  const gauss = () =>
    Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  let at = 0;
  let slow = 0.12 * gauss();
  let quick = 0;
  let smoothed: number | null = null;
  // windows of a second overlap by nine tenths: their noise is as slow as they are
  const keep = (tau: number) => Math.exp(-DT / tau);
  function* stretch(
    seconds: number,
    level: (share: number) => number
  ): Generator<MomentEvent> {
    let gate = 0;
    for (let t = 0; t < seconds; t += DT) {
      at += DT;
      slow = slow * keep(60) + 0.12 * Math.sqrt(1 - keep(60) ** 2) * gauss();
      quick =
        quick * keep(0.5) + 0.35 * Math.sqrt(1 - keep(0.5) ** 2) * gauss();
      // blinks and movements, a second or so at a time
      if (gate <= 0 && rng() < (story === "dirty" ? 0.25 : 0.012)) gate = 1.3;
      gate -= DT;
      const gated = gate > 0;
      const value = 2.5 * Math.exp(level(t / seconds) + slow + quick);
      if (!gated)
        smoothed =
          smoothed === null
            ? value
            : smoothed + (1 - keep(SMOOTHING_S)) * (value - smoothed);
      yield { type: "sample", sample: { at, smoothed, gated } };
    }
  }
  yield { type: "rest_started" };
  yield* stretch(60, () => 0);
  yield { type: "rest_ended" };
  yield { type: "round_started", measurement: true };
  yield* stretch(roundS, () => 0);
  yield { type: "round_ended", next: true };
  for (let g = 0; g < games; g += 1) {
    yield* stretch(15, () => 0);
    yield { type: "round_started", measurement: false };
    yield* stretch(roundS, (share) => LEVEL[story](g, share));
    yield { type: "round_ended", next: g < games - 1 };
  }
}

/** Play a session through; which games Frank came after (0 is the measured round). */
export function play(
  events: Iterable<MomentEvent>,
  answer: "yes" | "keep_playing" = "yes",
  start: MomentState = momentStart()
): { after: number[]; state: MomentState } {
  let state = start;
  let round = -1;
  const after: number[] = [];
  for (const event of events) {
    if (event.type === "round_started") round += 1;
    state = momentStep(state, event);
    if (event.type === "round_ended" && state.asking) {
      after.push(round);
      state = momentStep(state, { type: "answered", answer });
    }
  }
  return { after, state };
}
