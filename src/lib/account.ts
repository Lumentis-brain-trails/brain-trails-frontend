/**
 * Whose browser this is now, and what follows when that changes.
 *
 * A sign-in that ran out leaves things of the account on the device on purpose: signing in
 * again is what sends them. But who signs in next may be somebody else. So the account's
 * id is kept (`src/lib/whose.ts`), told by the sign-in or by `GET /auth/me`, and when it
 * is not the one from before:
 * - what waits to be sent stays, under its own account, for when that one is back;
 * - what waits with no account is given to the one before, or forgotten when nobody knows
 *   who that was;
 * - what the other person put off or was in the middle of buying is forgotten, so that
 *   this one is asked afresh. An invitation half opened stays: signing in is a step of it.
 *
 * Whoever was signed in before accounts were kept is learnt from `/auth/me`, with no
 * sign-in in between: what waits here is then theirs.
 */
import { ApiRequestError, type SignInOptions, api } from "@/lib/api";
import { forgetBuying } from "@/lib/billing";
import { forgetPutOff } from "@/lib/clinic";
import { claimRounds } from "@/lib/roundOutbox";
import { ownEndings } from "@/lib/sessionOutbox";
import { type Kept, accountHere, keepAccount, keptAccount } from "@/lib/whose";

/** `id` is who is here now; `before` what was kept until this moment. */
function become(id: string, before: Kept): void {
  if (before.account === id && !before.open) return;
  const neverKept = before.account === null && !before.open;
  const same = before.account === id || neverKept;
  ownEndings(same ? id : before.account);
  if (!same) {
    claimRounds(); // while `accountHere` does not name the new one yet
    forgetPutOff();
    forgetBuying();
  }
  keepAccount({ account: id, open: false });
}

/**
 * Read who is signed in (`GET /auth/me`) and keep it. An answer that crossed a sign-in
 * may be about whoever was here before it, so then it is not taken for this one.
 */
export async function learnAccount<T extends { id: string } | null>(
  read: () => Promise<T>
): Promise<T> {
  const asked = keptAccount();
  const user = await read();
  const now = keptAccount();
  if (user?.id && now.account === asked.account && now.open === asked.open)
    become(user.id, now);
  return user;
}

/**
 * Sign in, and keep whose sign-in it is. From the request to its answer nothing kept here
 * is sent for anybody: the cookies change with the answer, which a page may never read.
 */
export async function signIn(
  email: string,
  password: string,
  options?: SignInOptions
): Promise<void> {
  const before = keptAccount();
  // while the one before is still named
  if (accountHere() !== null) claimRounds();
  keepAccount({ ...before, open: true });
  try {
    const answer = await api.login(email, password, options);
    if (answer.account) become(answer.account, keptAccount());
  } catch (error) {
    // refused: the cookies are as they were. No answer: only `/auth/me` can tell
    if (error instanceof ApiRequestError) keepAccount(before);
    throw error;
  }
}
