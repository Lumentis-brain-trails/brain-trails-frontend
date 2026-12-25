/**
 * Whose this browser's kept things are: the id of the account signed in last here.
 *
 * What waits on the device to be sent (`sessionOutbox`, `roundOutbox`, `storyNotes`) outlives a sign-in
 * that ran out, and the next person to sign in may be somebody else: each thing is kept
 * with this id and sent only for it. The browser never sees the tokens, so the id is told
 * by the sign-in's own answer, or by `GET /auth/me` (`src/lib/account.ts` keeps it).
 *
 * While a sign-in is under way nobody can say whose the cookies are: `accountHere` is
 * null and nothing is sent, but who was here before is not forgotten (`?` and their id).
 */
import { useSyncExternalStore } from "react";
import { storage } from "@/lib/storage";

const NAME = "account";
const OPEN = "?";

/** The account signed in last in this browser; null while that is not known. */
export function accountHere(): string | null {
  const kept = storage.get(NAME);
  return kept && !kept.startsWith(OPEN) ? kept : null;
}

/** What is kept, a sign-in under way included. */
export interface Kept {
  /** Who is here, or was before the sign-in under way; null when nobody was ever kept. */
  account: string | null;
  /** A sign-in is under way, or its answer never came. */
  open: boolean;
}

export function keptAccount(): Kept {
  const kept = storage.get(NAME) ?? "";
  const open = kept.startsWith(OPEN);
  return { account: (open ? kept.slice(OPEN.length) : kept) || null, open };
}

const listeners = new Set<() => void>();

/** Keep who is here (`src/lib/account.ts` only: a change of account has consequences). */
export function keepAccount({ account, open }: Kept): void {
  if (open) storage.set(NAME, OPEN + (account ?? ""));
  else if (account) storage.set(NAME, account);
  else storage.remove(NAME);
  for (const listener of listeners) listener();
}

function listen(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener); // another tab signed somebody in
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** `accountHere`, for what must be tried again once it is known. */
export function useAccountHere(): string | null {
  return useSyncExternalStore(listen, accountHere, () => null);
}
