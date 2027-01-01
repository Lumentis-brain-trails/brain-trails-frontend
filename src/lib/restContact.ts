/**
 * Whether a rest was recorded with the headband touching (plan V6, guide 04 §7): one that
 * was not is asked for once more, then the session goes on whatever comes.
 *
 * The server decides later what a rest is worth, from the signal itself, and wants thirty
 * clean seconds (`app/measures.py`); this only spares the person a minute recorded in
 * vain, from what the contact lights already know, read once a second.
 */
import { EEG_CHANNELS, type EegChannel } from "@/lib/muse/protocol";
import type { QualityLevel } from "@/lib/muse/quality";

/** What the server wants of a rest, in seconds. */
export const REST_NEEDS_S = 30;

const FOREHEAD: ReadonlySet<EegChannel> = new Set(["AF7", "AF8"]);

/**
 * Whether the electrodes touch now. A forehead that is only loud counts while the eyes
 * are open: people blink, and a blink is loud there for the two seconds a light looks at.
 */
export function touching(
  quality: Record<EegChannel, { level: QualityLevel }>,
  eyes: "open" | "closed"
): boolean {
  return EEG_CHANNELS.every((channel) => {
    const { level } = quality[channel];
    return (
      level === "good" ||
      (level === "noisy" && eyes === "open" && FOREHEAD.has(channel))
    );
  });
}

/** Whether `lostS` seconds without contact leave too little of a rest that long. */
export function restIsPoor(lostS: number, durationS: number): boolean {
  return lostS > Math.max(durationS - REST_NEEDS_S, durationS / 2);
}

/** The point to see to first: one at a time, the forehead before the ears. */
export function pointToFix(
  quality: Record<EegChannel, { level: QualityLevel }>
): { channel: EegChannel; level: Exclude<QualityLevel, "good"> } | null {
  for (const channel of ["AF7", "AF8", "TP9", "TP10"] as const) {
    const { level } = quality[channel];
    if (level !== "good") return { channel, level };
  }
  return null;
}
