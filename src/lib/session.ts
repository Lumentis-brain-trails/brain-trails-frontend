/**
 * The sign-in as this server keeps it: two httpOnly cookies, and how the short one is
 * renewed with the long one (backend V6-0011). Server code only: the route handlers under
 * `src/app/api/` and the middleware; nothing here ever reaches the browser's script.
 *
 * - `bt_token` is the access token every call carries, good for about two hours.
 * - `bt_refresh` is there only when the person asked to stay signed in. It is not
 *   replaced when used, its end just moves on, so several calls may use it at once and
 *   an answer lost on the way costs nothing.
 *
 * Only the backend's `refresh_invalid` signs anybody out. A network that fails, a
 * timeout, a 5xx say nothing about the sign-in: the cookies stay, and the next call asks
 * again.
 */
import type { NextResponse } from "next/server";

export const ACCESS_COOKIE = "bt_token";
export const REFRESH_COOKIE = "bt_refresh";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const SECURE = process.env.COOKIE_SECURE !== "false";

/** An access token whose backend does not say how long it lasts: its 120 minutes. */
const ACCESS_SECONDS = 120 * 60;
/** How long before its token the access cookie goes: at most five minutes. */
const MARGIN_SECONDS = 5 * 60;
/** How long signing out waits for the backend to hear of it. */
const REVOKE_WAIT_MS = 4_000;

/** What `/auth/login` and `/auth/refresh` answer; an older backend, only the first. */
export interface TokenAnswer {
  access_token: string;
  expires_in?: number;
  refresh_token?: string | null;
  refresh_expires_at?: string | null;
}

/** How asking for a new access token went. */
export type Renewal =
  | { kind: "renewed"; answer: TokenAnswer }
  /** The sign-in is over: only the password helps. */
  | { kind: "over" }
  /** Nobody knows: the backend could not be asked, or did not answer the question. */
  | { kind: "unknown" };

const cookie = (maxAge?: number) => ({
  httpOnly: true,
  secure: SECURE,
  sameSite: "lax" as const,
  path: "/",
  ...(maxAge === undefined ? {} : { maxAge }),
});

/** Seconds the access cookie lives: a little less than its token, whatever that is. */
function accessSeconds(expiresIn: number | undefined): number {
  const life =
    typeof expiresIn === "number" && expiresIn > 0 ? expiresIn : ACCESS_SECONDS;
  return Math.floor(life - Math.min(MARGIN_SECONDS, life / 10));
}

/** Seconds from now to an ISO date; undefined (a cookie of this visit) without one. */
function secondsUntil(date: string | null | undefined): number | undefined {
  const at = Date.parse(date ?? "");
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, Math.floor((at - Date.now()) / 1000));
}

/** Write the access token and, where the answer has one, the refresh token. */
export function keepSignIn(response: NextResponse, answer: TokenAnswer): void {
  response.cookies.set(
    ACCESS_COOKIE,
    answer.access_token,
    cookie(accessSeconds(answer.expires_in))
  );
  if (answer.refresh_token)
    response.cookies.set(
      REFRESH_COOKIE,
      answer.refresh_token,
      cookie(secondsUntil(answer.refresh_expires_at))
    );
  // an answer that sets a sign-in is nobody else's to be given
  response.headers.set("Cache-Control", "private, no-store");
}

/** Forget the refresh token: a new sign-in that did not ask to last. */
export function dropRefresh(response: NextResponse): void {
  response.cookies.set(REFRESH_COOKIE, "", cookie(0));
}

/** Sign this browser out. */
export function dropSignIn(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, "", cookie(0));
  dropRefresh(response);
}

/**
 * The account an access token is for (its `sub`), for the browser to know whose the things
 * it keeps are; null when it cannot be read. Not verified: it comes from the backend.
 */
export function accountOf(accessToken: string): string | null {
  try {
    const [, payload] = accessToken.split(".");
    const { sub } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof sub === "string" && sub ? sub : null;
  } catch {
    return null;
  }
}

/** The code of a backend error, when `body` is one. */
export function errorCode(body: string | ArrayBuffer): string | undefined {
  try {
    const text =
      typeof body === "string" ? body : new TextDecoder().decode(body);
    return JSON.parse(text)?.error?.code;
  } catch {
    return undefined;
  }
}

/** Ask the backend for a new access token. Never throws. */
export async function renew(
  refreshToken: string,
  waitMs = 10_000
): Promise<Renewal> {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(waitMs),
    });
    const body = await response.text();
    if (response.ok) {
      const answer = JSON.parse(body) as TokenAnswer;
      return typeof answer.access_token === "string" && answer.access_token
        ? { kind: "renewed", answer }
        : { kind: "unknown" };
    }
    return response.status === 401 && errorCode(body) === "refresh_invalid"
      ? { kind: "over" }
      : { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

const underWay = new Map<string, Promise<Renewal>>();

/**
 * `renew`, asked once for the calls that need it at the same moment: a page opened after
 * the access cookie ran out makes many. For the route handlers; the middleware asks by
 * itself, since its runtime may not share a request's work with another.
 */
export function renewTogether(refreshToken: string): Promise<Renewal> {
  const already = underWay.get(refreshToken);
  if (already) return already;
  const asked = renew(refreshToken).finally(() =>
    underWay.delete(refreshToken)
  );
  underWay.set(refreshToken, asked);
  return asked;
}

/** Tell the backend this device signed out. Best effort: never throws, never long. */
export async function revoke(refreshToken: string): Promise<void> {
  try {
    await fetch(`${API_URL}/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: AbortSignal.timeout(REVOKE_WAIT_MS),
    });
  } catch {
    // the cookies go all the same; the token ends by itself
  }
}
