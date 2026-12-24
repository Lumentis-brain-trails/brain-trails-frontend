// Copied from brain-trails-app/src/lib/hike/walk.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * Where the walker stands on the trail to the flag, from one reading to the next.
 *
 * The trail is the neurofeedback picture of the webapp's little plane
 * (`PlaneFeedback.tsx`) told as a person walking: what the plane does with the
 * engine's `level` the walker does with the neural hike progress
 * (`lib/neurofeedback/neuralHike.ts`), and the plane's rules are kept:
 *
 * - the reading is clipped to 0..1 (`placeOf`): 0 is the start of the trail, 1 the
 *   flag. Below 0 the person is further away than they began: the walker waits at
 *   the start, and nothing says so. A reading that is not there (a held window, a
 *   line that stalls) holds the walker where they are, as a gated update holds the
 *   plane's level;
 * - between two readings the walker glides toward the place with the plane's own
 *   easing and its own time constant (`ease`, `TAU_S`), so a reading a second does
 *   not show as steps;
 * - and never faster than `MAX_PLACE_RATE`. The plane's light is bounded by the
 *   engine's luminance limit (`MAX_LUMINANCE_RATE`, `picture.ts`, hazard H4); here
 *   nothing on the stage changes its light and the walker is all that moves, so the
 *   limit is put on the walker itself: even if the whole picture's luminance followed
 *   the walker's place (it does not: a small figure moves over a still island), it
 *   would change at a sixth of what WCAG 2.3.1 allows before two opposing changes
 *   count as a flash.
 *
 * Pure: clocked by the seconds it is told, so a test pins every place.
 */
import { MAX_LUMINANCE_RATE } from "@/lib/neurofeedback/picture";

/** Seconds for the walker to cover most of a change: the plane's `TAU_S`. */
export const TAU_S = 0.75;

/**
 * The fastest the walker's place changes, per second, the trail being 1 long: a sixth
 * of the luminance limit, which is the whole trail in no less than twenty seconds.
 */
export const MAX_PLACE_RATE = MAX_LUMINANCE_RATE / 6;

/**
 * Move `from` toward `to` with time constant `tauS` over `dtS`: the easing every
 * picture of the webapp uses between two updates (`components/neurofeedback/frame.ts`).
 */
export function ease(from: number, to: number, dtS: number, tauS: number): number {
  return from + (to - from) * (1 - Math.exp(-dtS / tauS));
}

/**
 * Where a reading puts the walker, the trail being 0 at its start and 1 at the flag:
 * the progress clipped, or `last` when there is no reading to go by.
 */
export function placeOf(progress: number | null | undefined, last: number): number {
  if (typeof progress !== "number" || !Number.isFinite(progress)) return last;
  return Math.max(0, Math.min(1, progress));
}

export class Walk {
  private goalNow = 0;
  private placeNow = 0;

  /** Where the last reading put the walker, in 0..1; held through missing readings. */
  get goal(): number {
    return this.goalNow;
  }

  /** Where the walker is drawn, in 0..1. */
  get place(): number {
    return this.placeNow;
  }

  /** One reading of the neural hike progress; null (or not a number) holds. */
  read(progress: number | null | undefined): void {
    this.goalNow = placeOf(progress, this.goalNow);
  }

  /** `dtS` seconds went by: the walker glides toward the place, under the limit. */
  step(dtS: number): number {
    if (!(dtS > 0)) return this.placeNow;
    const eased = ease(this.placeNow, this.goalNow, dtS, TAU_S);
    const most = MAX_PLACE_RATE * dtS;
    this.placeNow += Math.max(-most, Math.min(most, eased - this.placeNow));
    return this.placeNow;
  }
}
