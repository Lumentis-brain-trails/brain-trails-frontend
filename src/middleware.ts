/**
 * Cookie guard for authenticated areas, and the door that closes the retired pages
 * (`lib/retired.ts`); the backend enforces authorization anyway.
 */
import { NextRequest, NextResponse } from "next/server";
import { FRONT_DOOR, isRetired } from "@/lib/retired";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has("bt_token");
  if (isRetired(pathname)) {
    // signed out, a retired address is nothing worth coming back to after the sign-in
    return NextResponse.redirect(
      new URL(hasSession ? FRONT_DOOR : "/login", request.url)
    );
  }
  if (!hasSession) {
    const login = new URL("/login", request.url);
    login.searchParams.set("from", pathname);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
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
