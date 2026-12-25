/**
 * The token of a "choose a new password" link (`/reset?token=...`, backend V6-0011), kept
 * by this tab and not by the address bar (`src/lib/linkToken.ts`). It is good once and for
 * an hour; it is forgotten when the password was changed or the backend refuses it.
 */
import { linkToken } from "@/lib/linkToken";

export const RESET_TOKEN_KEY = "bt-reset-token";

const reset = linkToken(RESET_TOKEN_KEY, "/reset");

/** Forget the token: used, or no longer good. */
export const forgetResetToken = reset.forget;
/** The token this page works with, and whether it is known yet. */
export const useResetToken = reset.useToken;
