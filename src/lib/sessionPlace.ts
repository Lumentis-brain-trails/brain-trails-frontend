// Copied from brain-trails-app/src/lib/sessionPlace.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * Where the day's session stands on this device: which of its games were played.
 *
 * A session that is stopped (the person's choice, a phone that dies) is closed on the
 * backend with what was done, and the next start opens a new one with the whole day in
 * it. What this file keeps lets that new one begin where the other stopped: the games
 * already played are passed over, and finishing the rest finishes the day.
 *
 * The place is a session's of the program, named by the enrolment and by how many of
 * its sessions were finished (`sessionOf`): once one more is, here or on another
 * device, it names nothing any more. It lasts the day: tomorrow's session is whole. It
 * is kept with its account (`lib/whose.ts`) and forgotten when that person signs out.
 *
 * What is resumed is a game, not a moment inside one: a game left half way is played
 * again from its start. The website has this same file, copied.
 */
import { useSyncExternalStore } from "react";

import type { MyProgram } from "@/lib/programs";
import { storage } from "@/lib/storage";
import { accountHere } from "@/lib/whose";

const KEY = "session-place";

interface Place {
  session: string;
  account: string | null;
  /** The day it belongs to, in this device's calendar. */
  day: string;
  /** The games played, by slug, once for each time the session plays them. */
  done: string[];
}

const read = (): Place[] => {
  const kept = storage.getJson<unknown>(KEY, []);
  return Array.isArray(kept) ? (kept as Place[]) : [];
};

let version = 0;
const listeners = new Set<() => void>();

function write(places: Place[]): void {
  if (places.length === 0) storage.remove(KEY);
  else storage.setJson(KEY, places);
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The name of the session `program` asks for now; null while no program is known. */
export function sessionOf(
  program: Pick<MyProgram, "enrolment_id" | "sessions_done"> | null | undefined
): string | null {
  return program ? `${program.enrolment_id}:${program.sessions_done}` : null;
}

/** The games of `session` already played today; none when it was never interrupted. */
export function gamesDone(session: string | null, now: Date): readonly string[] {
  const day = now.toDateString();
  return read().find((p) => p.session === session && p.day === day)?.done ?? [];
}

/** Keep how far `session` got. What is left of other days goes. */
export function keepPlace(
  session: string,
  done: readonly string[],
  now: Date = new Date()
): void {
  const day = now.toDateString();
  write([
    ...read().filter((p) => p.day === day && p.session !== session),
    { session, account: accountHere(), day, done: [...done] },
  ]);
}

/** `session` was played to its end: there is nothing to come back to. */
export function forgetPlace(session: string): void {
  const kept = read();
  if (kept.some((p) => p.session === session))
    write(kept.filter((p) => p.session !== session));
}

/** Forget the places of the account here (sign-out). Another person's stay theirs. */
export function clearPlaces(): void {
  const account = accountHere();
  write(read().filter((p) => p.account !== null && p.account !== account));
}

/** `gamesDone` for a screen that stays up while a session is played over it. */
export function useGamesDone(
  program: MyProgram | null | undefined,
  now: Date
): readonly string[] {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0
  );
  return gamesDone(sessionOf(program), now);
}

/**
 * Which of `steps` were played already, by id: each game of `done` stands for one step
 * of that game, the first still free. A step with no `slug` is always done anew (a rest,
 * a measurement round). None when nothing would be left to play: the session has
 * changed since, and is played whole.
 */
export function stepsDone(
  steps: readonly { id: string; slug: string | null }[],
  done: readonly string[]
): ReadonlySet<string> {
  const left = [...done];
  const played = new Set<string>();
  for (const { id, slug } of steps) {
    const at = slug === null ? -1 : left.indexOf(slug);
    if (at < 0) continue;
    left.splice(at, 1);
    played.add(id);
  }
  return played.size < steps.length ? played : new Set();
}
