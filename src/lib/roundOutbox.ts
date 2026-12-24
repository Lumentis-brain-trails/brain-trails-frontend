// Copied from brain-trails-app/src/lib/roundOutbox.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * Rounds and levels of free play that could not be sent: kept on the device
 * and sent when the connection is back.
 *
 * A game kept on the device (`features/play/offline.ts`) can be played with no
 * connection; what it reports must not be lost for that. A round is sent as
 * the game wrote it (the backend keeps a round once, by the game's own id, so
 * sending one twice is harmless); of the levels only the latest per game
 * matters. A refusal that will not change releases the entry; anything else
 * keeps it for the next try.
 */
import { ApiRequestError, api } from "@/lib/api";
import type { RoundIn } from "@/lib/exercises/rounds";
import { storage } from "@/lib/storage";

const KEY = "round-outbox";
/** A round older than this is not sent any more: the week it belonged to is gone. */
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;

interface Kept {
  rounds: { slug: string; round: RoundIn; heldAt: number }[];
  levels: Record<string, number>;
}

function read(): Kept {
  return storage.getJson<Kept>(KEY, { rounds: [], levels: {} });
}

/** Whether anything waits here. */
export function roundsHeld(): number {
  const kept = read();
  return kept.rounds.length + Object.keys(kept.levels).length;
}

export function holdRound(slug: string, round: RoundIn): void {
  const kept = read();
  if (kept.rounds.some((r) => r.slug === slug && r.round.id === round.id))
    return;
  kept.rounds.push({ slug, round, heldAt: Date.now() });
  storage.setJson(KEY, kept);
}

export function holdLevel(slug: string, level: number): void {
  const kept = read();
  kept.levels[slug] = level;
  storage.setJson(KEY, kept);
}

/** Forget everything held (sign-out: the next person must not send it). */
export function clearRoundOutbox(): void {
  storage.remove(KEY);
}

function isFinal(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![401, 408, 429].includes(error.status)
  );
}

let flight: Promise<boolean> | null = null;

/**
 * Try everything held, oldest first, one attempt at a time. True when
 * something went through (the screens then read the rounds again).
 */
export function deliverRounds(now = Date.now()): Promise<boolean> {
  flight ??= (async () => {
    let sent = false;
    for (const entry of read().rounds) {
      let done = now - entry.heldAt > MAX_AGE_MS;
      if (!done)
        try {
          await api.post(`me/exercise-rounds/${entry.slug}`, entry.round, {
            lostSignIn: "throw",
          });
          done = sent = true;
        } catch (error) {
          done = isFinal(error);
        }
      if (!done) break; // no connection, or no sign-in: the rest waits too
      const kept = read();
      kept.rounds = kept.rounds.filter(
        (r) => !(r.slug === entry.slug && r.round.id === entry.round.id)
      );
      storage.setJson(KEY, kept);
    }
    if (read().rounds.length > 0) return sent;
    for (const [slug, level] of Object.entries(read().levels)) {
      let done = false;
      try {
        await api.put(
          `me/exercise-levels/${slug}`,
          { level },
          { lostSignIn: "throw" }
        );
        done = sent = true;
      } catch (error) {
        done = isFinal(error);
      }
      if (!done) break;
      const kept = read();
      // a newer level kept meanwhile stays for the next try
      if (kept.levels[slug] === level) delete kept.levels[slug];
      storage.setJson(KEY, kept);
    }
    return sent;
  })().finally(() => {
    flight = null;
  });
  return flight;
}
