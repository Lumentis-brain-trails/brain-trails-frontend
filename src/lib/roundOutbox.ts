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
 *
 * Every entry is somebody's (`lib/whose.ts`): only those of the account here are sent
 * or counted. Another person's wait untouched until that person is back, or until they
 * are too old.
 */
import { ApiRequestError, api } from "@/lib/api";
import type { RoundIn } from "@/lib/exercises/rounds";
import { storage } from "@/lib/storage";
import { accountHere } from "@/lib/whose";

const KEY = "round-outbox";
/** A round older than this is not sent any more: the week it belonged to is gone. */
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;

interface Entry {
  slug: string;
  heldAt: number;
  /**
   * Whose it is. Absent from what was kept before entries had an owner: the account
   * here's, for as long as no other one signs in (`claimRounds`).
   */
  account?: string;
}
type HeldRound = Entry & { round: RoundIn };
type HeldLevel = Entry & { level: number };

interface Kept {
  rounds: HeldRound[];
  levels: HeldLevel[];
}

function read(): Kept {
  const kept = storage.getJson<{
    rounds?: HeldRound[];
    // before entries had an owner: the level of each game, by its name
    levels?: HeldLevel[] | Record<string, number>;
  }>(KEY, {});
  const levels = kept.levels ?? [];
  return {
    rounds: kept.rounds ?? [],
    levels: Array.isArray(levels)
      ? levels
      : Object.entries(levels).map(([slug, level]) => ({
          slug,
          level,
          heldAt: Date.now(),
        })),
  };
}

const ownerOf = (entry: Entry) => entry.account ?? accountHere();
const isMine = (entry: Entry) => ownerOf(entry) === accountHere();

/** How many rounds and levels of the account here wait. */
export function roundsHeld(): number {
  const kept = read();
  return kept.rounds.filter(isMine).length + kept.levels.filter(isMine).length;
}

/**
 * Keep a round. `account` is who played it: whoever asks after waiting for an answer
 * read it before, since somebody else may have signed in meanwhile.
 */
export function holdRound(slug: string, round: RoundIn, account = accountHere()): void {
  const kept = read();
  if (kept.rounds.some((r) => r.slug === slug && r.round.id === round.id)) return;
  kept.rounds.push({ slug, round, heldAt: Date.now(), account: account ?? undefined });
  storage.setJson(KEY, kept);
}

/** Keep the level a game reached; `account` as for a round. */
export function holdLevel(slug: string, level: number, account = accountHere()): void {
  const kept = read();
  kept.levels = kept.levels.filter((l) => l.slug !== slug || ownerOf(l) !== account);
  kept.levels.push({ slug, level, heldAt: Date.now(), account: account ?? undefined });
  storage.setJson(KEY, kept);
}

/** Forget what the account here holds (sign-out). Another person's stays theirs. */
export function clearRoundOutbox(): void {
  const kept = read();
  const rounds = kept.rounds.filter((r) => !isMine(r));
  const levels = kept.levels.filter((l) => !isMine(l));
  if (rounds.length + levels.length === 0) storage.remove(KEY);
  else storage.setJson(KEY, { rounds, levels });
}

/**
 * Another account is about to take this one's place: what has no owner yet is given to
 * the account here, or let go when nobody knows whose it is. To be called before
 * `accountHere` changes.
 */
export function claimRounds(): void {
  const kept = read();
  const all = [...kept.rounds, ...kept.levels];
  if (all.every((entry) => entry.account !== undefined)) return;
  const account = accountHere();
  const claimed = <T extends Entry>(entries: T[]) =>
    entries.flatMap((entry) =>
      entry.account !== undefined
        ? [entry]
        : account === null
          ? []
          : [{ ...entry, account }]
    );
  storage.setJson(KEY, { rounds: claimed(kept.rounds), levels: claimed(kept.levels) });
}

/** Let go of what is too old, anybody's. One's own level never is: it is only the last. */
function dropOld(now: number): void {
  const kept = read();
  const fresh = (entry: Entry) => now - entry.heldAt <= MAX_AGE_MS;
  const rounds = kept.rounds.filter(fresh);
  const levels = kept.levels.filter((l) => isMine(l) || fresh(l));
  if (rounds.length + levels.length < kept.rounds.length + kept.levels.length)
    storage.setJson(KEY, { rounds, levels });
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
 * Try everything the account here holds, oldest first, one attempt at a time. True
 * when something went through (the screens then read the rounds again).
 */
export function deliverRounds(now = Date.now()): Promise<boolean> {
  flight ??= (async () => {
    dropOld(now);
    const account = accountHere();
    let sent = false;
    for (const entry of read().rounds.filter(isMine)) {
      // somebody else signed in while the one before was on its way: not theirs to send
      if (accountHere() !== account) return sent;
      let done = false;
      try {
        await api.post(`me/exercise-rounds/${entry.slug}`, entry.round, {
          lostSignIn: "throw",
        });
        done = sent = true;
      } catch (error) {
        done = isFinal(error);
      }
      if (!done) return sent; // no connection, or no sign-in: the rest waits too
      const kept = read();
      kept.rounds = kept.rounds.filter(
        (r) => !(r.slug === entry.slug && r.round.id === entry.round.id)
      );
      storage.setJson(KEY, kept);
    }
    for (const { slug, level } of read().levels.filter(isMine)) {
      if (accountHere() !== account) return sent;
      let done = false;
      try {
        await api.put(`me/exercise-levels/${slug}`, { level }, { lostSignIn: "throw" });
        done = sent = true;
      } catch (error) {
        done = isFinal(error);
      }
      if (!done) return sent;
      const kept = read();
      // a newer level kept meanwhile stays for the next try
      kept.levels = kept.levels.filter(
        (l) => !(l.slug === slug && l.level === level && ownerOf(l) === account)
      );
      storage.setJson(KEY, kept);
    }
    return sent;
  })().finally(() => {
    flight = null;
  });
  return flight;
}
