/**
 * The token of an invitation link (`/join?token=...`, backend T2/T3), kept by this tab and
 * not by the address bar (`src/lib/linkToken.ts`). Signing in on the way brings the person
 * back to `/join`, which finds the token again here. It is forgotten once used.
 */
import { linkToken } from "@/lib/linkToken";

export const JOIN_TOKEN_KEY = "bt-join-token";

const join = linkToken(JOIN_TOKEN_KEY, "/join");

/** Keep the token for this tab. */
export const rememberJoinToken = join.remember;
/** Forget the token once its invitation was taken. */
export const forgetJoinToken = join.forget;
/** The invitation token this page works with, and whether it is known yet. */
export const useJoinToken = join.useToken;
