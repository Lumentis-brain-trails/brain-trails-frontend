/**
 * Cookie guard for authenticated areas, and the door that closes the retired pages
 * (`lib/retired.ts`); the backend enforces authorization anyway.
 *
 * Whoever asked to stay signed in and comes back after the access cookie went is renewed
 * here, before the page: the page's own calls then all find the new one. If the backend
 * cannot be asked the page opens all the same, and its calls ask again
 * (`src/lib/session.ts`); only a sign-in the backend says is over leads to `/login`.
 */
import { NextRequest, NextResponse } from "next/server";
import { FRONT_DOOR, isRetired } from "@/lib/retired";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  dropSignIn,
  keepSignIn,
  renew,
} from "@/lib/session";

/** A page waits this long for the renewal, then opens without. */
const RENEW_WAIT_MS = 5_000;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const hasAccess = request.cookies.has(ACCESS_COOKIE);
  if (isRetired(pathname)) {
    // signed out, a retired address is nothing worth coming back to after the sign-in
    return NextResponse.redirect(
      new URL(hasAccess || refreshToken ? FRONT_DOOR : "/login", request.url)
    );
  }
  if (hasAccess) return NextResponse.next();
  if (!refreshToken) return toLogin(request);

  const renewal = await renew(refreshToken, RENEW_WAIT_MS);
  if (renewal.kind === "over") {
    const response = toLogin(request);
    dropSignIn(response);
    return response;
  }
  if (renewal.kind === "unknown") return NextResponse.next();
  // what renders this very request must see the new cookie too
  request.cookies.set(ACCESS_COOKIE, renewal.answer.access_token);
  const response = NextResponse.next({ request: { headers: request.headers } });
  keepSignIn(response, renewal.answer);
  return response;
}

/** To the sign-in page, which brings back here. */
function toLogin(request: NextRequest): NextResponse {
  const login = new URL("/login", request.url);
  login.searchParams.set("from", request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

/** Static by Next's rule: every retired root of `lib/retired.ts` is listed (test). */
export const config = {
  matcher: [
    // the app
    "/today",
    "/today/:path*",
    "/notices",
    "/path",
    "/path/:path*",
    "/exercises",
    "/exercises/:path*",
    "/progress",
    "/progress/:path*",
    "/messages",
    "/island",
    "/welcome",
    "/account",
    "/account/:path*",
    "/clinic",
    "/patients",
    "/patients/:path*",
    "/people",
    "/waiting",
    "/admin",
    "/admin/:path*",
    // retired
    "/home",
    "/protocols",
    "/protocols/:path*",
    "/media",
    "/media/:path*",
    "/library",
    "/library/:path*",
    "/recordings",
    "/recordings/:path*",
    "/record",
    "/neurometrics",
    "/neurometrics/:path*",
    "/neurofeedback",
    "/landscape",
    "/console/:path*",
    "/live/:path*",
    "/run/:path*",
    "/play",
    "/learning",
    "/learning/:path*",
    "/school",
    "/school/:path*",
    "/organisations/:path*",
  ],
};
