/**
 * Signing out, and in: the query cache goes with the account.
 *
 * Every answer the app fetched lives in React Query's cache for a while (`["me"]` for a
 * minute). On a shared computer - a clinic's tablet, a family laptop - the next person to
 * sign in must not see the previous one's patients, sessions or name even for a moment,
 * so the cache is emptied whenever the account changes: at sign-out, and at sign-in in
 * case the previous session simply expired.
 *
 * Signing out also forgets what this device was keeping for the account that leaves: the
 * endings of training sessions, where an interrupted one stood, the rounds and the notes still to be sent
 * (`sessionOutbox`, `sessionPlace`, `roundOutbox`, `storyNotes`), an invitation half opened, a clinic's list put off for later, and the
 * messages this browser was asked to show. A sign-in that merely ran out does not:
 * signing in again is what delivers them. They are kept under that account's id
 * (`src/lib/whose.ts`), so they go when the same person is back and never in the name of
 * whoever signs in in the meantime, whose own signing out leaves them where they are
 * (`src/lib/account.ts` has what a change of account forgets).
 */
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { api } from "@/lib/api";
import { forgetPutOff } from "@/lib/clinic";
import { unsubscribePush } from "@/lib/frankMessages";
import { forgetJoinToken } from "@/lib/joinToken";
import { clearRoundOutbox } from "@/lib/roundOutbox";
import { clearOutbox } from "@/lib/sessionOutbox";
import { clearPlaces } from "@/lib/sessionPlace";
import { clearNotes } from "@/lib/storyNotes";

/** How long signing out waits for this browser's messages to be turned off. */
const PUSH_WAIT_MS = 2000;

/**
 * Take this browser off the account's messages while the sign-in still can. Best effort:
 * a browser without push, or a server that does not answer, never holds the door.
 */
async function forgetPush(): Promise<void> {
  await Promise.race([
    unsubscribePush().catch(() => null),
    new Promise((done) => setTimeout(done, PUSH_WAIT_MS)),
  ]);
}

/**
 * `signOut(to)`: end the session, forget every cached answer, go to `to`.
 *
 * The cache is emptied and the page left even when the sign-out call fails (its error
 * still reaches the caller): what was on screen must not outlive the attempt to leave.
 */
export function useSignOut(): (to?: string) => Promise<void> {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(
    async (to = "/login") => {
      try {
        await forgetPush();
        await api.logout();
      } finally {
        queryClient.clear();
        clearOutbox();
        clearPlaces();
        clearRoundOutbox();
        clearNotes();
        forgetPutOff();
        forgetJoinToken();
        router.push(to);
      }
    },
    [queryClient, router]
  );
}
