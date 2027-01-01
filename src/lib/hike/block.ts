// Copied from brain-trails-app/src/lib/hike/block.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The trail to the flag as a neurofeedback block: where the flag stands, the block's
 * settings as the webapp writes them, who is offered it, and what this device
 * remembers about the offer.
 *
 * The block is the webapp's landscape block (`signal: landscape_region`, reward
 * `navigation`, backend V4-0010) with one picture of its own. Nobody planned it: it is
 * offered after the last game of a session with the headband, and writes itself on the
 * session's timeline between the plan's steps (`RunLog.between`).
 */
import type { BrainLandscape, LandscapePreset } from "@/lib/brainLandscape";
import type { AppConfig } from "@/lib/features";
import { DEFAULT_GAIN, DIRECTION_LAG } from "@/lib/neurofeedback/landscape";
import { DEFAULT_LAMBDA, DEFAULT_TEMPERATURE } from "@/lib/neurofeedback/navigation";
import {
  NF_MAX_TARGETS,
  type NeurofeedbackConfig,
  neurofeedbackConfigSchema,
} from "@/lib/protocol/blocks";
import { storage } from "@/lib/storage";

/**
 * The block's lengths, in seconds: a setting in code. `baseline` is the minute before
 * the walk that says where the person is today (the webapp's 60 s, backend V4-0010);
 * `walk` is the walk itself, three minutes. An object so that a test can shorten
 * them: the engine's work on a minute of signal is seconds of a test's time.
 */
export const HIKE_SECONDS = { baseline: 60, walk: 180 };

/**
 * The share of the baseline that would have been rewarded: the webapp's
 * `TARGET_FRACTION` for a landscape block (`lib/neurofeedback/personal.ts`).
 */
export const HIKE_TARGET_FRACTION = 0.6;

/** Which of the map's presets the flag stands on. */
export type HikePreset = "performance" | "focus";

export interface HikeTarget {
  preset: HikePreset;
  points: number[][];
  radius: number;
  /** The epoch of the map the points belong to. */
  epoch: number;
}

function usable(preset: LandscapePreset | undefined): preset is LandscapePreset {
  return (
    preset !== undefined &&
    Array.isArray(preset.points) &&
    preset.points.length > 0 &&
    preset.points.every(
      (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v))
    ) &&
    Number.isFinite(preset.radius) &&
    preset.radius > 0
  );
}

/**
 * Where the flag stands on this map: where the person does best in the games
 * (`presets.performance`) when the backend says, else where they were most focused
 * (`presets.focus`); null when the map has neither. The points are this map's: they
 * carry its epoch.
 */
export function hikeTarget(map: BrainLandscape): HikeTarget | null {
  for (const preset of ["performance", "focus"] as const) {
    const found = map.presets?.[preset];
    if (!usable(found)) continue;
    return {
      preset,
      points: found.points.slice(0, NF_MAX_TARGETS).map(([x, y]) => [x, y]),
      radius: found.radius,
      epoch: map.epoch,
    };
  }
  return null;
}

/**
 * The block's settings, through the webapp's own schema so that every default is the
 * webapp's. Two words the schema does not know yet are told on the timeline instead
 * (`nf_start`): the preset `performance` (here `custom`, the schema's only other word)
 * and the picture `trail` (here `map`, the picture of a place on the landscape).
 */
export function hikeConfig(
  target: HikeTarget,
  seconds: { baseline: number; walk: number } = HIKE_SECONDS
): NeurofeedbackConfig {
  return neurofeedbackConfigSchema.parse({
    signal: "landscape_region",
    feedback: "map",
    targets: {
      points: target.points,
      radius: target.radius,
      epoch: target.epoch,
      preset: target.preset === "focus" ? "focus" : "custom",
      reward: "navigation",
      lambda: DEFAULT_LAMBDA,
      temperature: DEFAULT_TEMPERATURE,
      lag: DIRECTION_LAG,
      gain: DEFAULT_GAIN,
    },
    baseline_s: seconds.baseline,
    duration_s: seconds.walk,
    threshold: { mode: "baseline", target_fraction: HIKE_TARGET_FRACTION },
  });
}

/**
 * Whether the environment has what the trail needs: the neurofeedback block and the
 * live service, with an address for its sockets. False while the answer is on its
 * way, and when it never came.
 */
export function liveHikeOn(config: AppConfig | undefined): config is AppConfig & {
  live_url: string;
} {
  return (
    config?.features?.neurofeedback === true &&
    config.features.live === true &&
    typeof config.live_url === "string" &&
    config.live_url !== ""
  );
}

/**
 * Whether the trail is offered at the end of this session. Everything must say yes,
 * and anything unknown says no:
 *
 * - the session records with a headband that is still on;
 * - the environment has neurofeedback and the live service (`liveHikeOn`);
 * - the person trains alone. A clinic's patient is never offered it here: whether
 *   neurofeedback may reach a clinic's patients is decided per kind of space and per
 *   environment (backend V4-0009: never in production until the regulatory answer),
 *   and the one set of flags this app can ask for is the environment's, not the
 *   clinic's. Until the backend says it for the space the person trains in, the answer
 *   for a patient is no;
 * - the backend gave their map (`GET /landscape`, which is Premium's) and it holds a
 *   place for the flag;
 * - they did not say "Not today" today.
 */
export function hikeOffered(given: {
  /** The session records with the headband, and it is on. */
  headband: boolean;
  config: AppConfig | undefined;
  /** Somebody's patient; undefined while it is not known. */
  patient: boolean | undefined;
  map: BrainLandscape | undefined;
  declined: boolean;
}): boolean {
  return (
    given.headband &&
    liveHikeOn(given.config) &&
    given.patient === false &&
    given.map !== undefined &&
    hikeTarget(given.map) !== null &&
    !given.declined
  );
}

// ---- what this device remembers ------------------------------------------------

/** The day on the person's own calendar, `YYYY-MM-DD`. */
function today(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

const declinedKey = (person: string) => `hike:not-today:${person}`;
const noticeKey = (person: string) => `hike:notice:${person}`;

/** Whether this person said "Not today" today, on this device. */
export function declinedToday(person: string, now = new Date()): boolean {
  return storage.get(declinedKey(person)) === today(now);
}

/** Remember it until midnight: the trail is not offered again today. */
export function rememberDecline(person: string, now = new Date()): void {
  storage.set(declinedKey(person), today(now));
}

/** Whether this person already read the notice about pictures that move. */
export function noticeRead(person: string): boolean {
  return storage.get(noticeKey(person)) === "1";
}

export function rememberNotice(person: string): void {
  storage.set(noticeKey(person), "1");
}
