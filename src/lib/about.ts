/**
 * What a character tells about the app itself, besides their own lines: why
 * the app speaks of trails, what the games are for, what the headband hears,
 * and what Pro and Premium add.
 *
 * It informs and does not press: a sentence says what is there and why, never
 * that the person should take it, and never more than one a day. What is told
 * depends on what the person already has: nobody is told about a plan they
 * are on, and a clinic's patient, whose plan is the clinic's, is told about
 * no plan at all. The sentences are `app.about.*` in the catalogue, the
 * phone app's too, so that a notification can one day carry the same words.
 *
 * Twin of the phone app's `src/lib/about.ts`: change both.
 */
import type { Tier } from "@/lib/entitlements";

export const ABOUT_ALL = [
  "trailsWalked",
  "games",
  "trailsBrambles",
  "often",
  "bandWhat",
  "why",
] as const;
export const ABOUT_PRO = ["proPath", "proWords"] as const;
export const ABOUT_TRIAL = "proTrial" as const;
export const ABOUT_PREMIUM = ["premiumBand", "premiumLandscape"] as const;
export const ABOUT_LANDSCAPE = "landscapeGrows" as const;

export type AboutKey =
  | (typeof ABOUT_ALL)[number]
  | (typeof ABOUT_PRO)[number]
  | typeof ABOUT_TRIAL
  | (typeof ABOUT_PREMIUM)[number]
  | typeof ABOUT_LANDSCAPE;

export interface AboutWho {
  tier: Tier;
  /** A clinic's patient: their plan is the clinic's, so no plan is spoken of. */
  patient: boolean;
  /** The free month of Pro was never taken. */
  trial: boolean;
}

/** Everything this person may be told, in the order it is told. */
export function aboutFor({ tier, patient, trial }: AboutWho): AboutKey[] {
  const out: AboutKey[] = [...ABOUT_ALL];
  if (patient) return out;
  if (tier === "free") {
    out.push(...ABOUT_PRO);
    if (trial) out.push(ABOUT_TRIAL);
  }
  if (tier !== "premium") out.push(...ABOUT_PREMIUM);
  else out.push(ABOUT_LANDSCAPE);
  return out;
}

/** Days since 1970 on the reader's own calendar. */
function dayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );
}

/**
 * What is told today, or null on the days a character says their own line:
 * every other day, so the app stays somebody's company and not a leaflet.
 * The same day says the same thing on every opening.
 */
export function aboutToday(who: AboutWho, date: Date): AboutKey | null {
  const day = dayNumber(date);
  if (day % 2 === 0) return null;
  const list = aboutFor(who);
  return list[((day - 1) / 2) % list.length];
}
