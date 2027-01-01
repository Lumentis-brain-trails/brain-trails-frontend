/**
 * Logout: the backend forgets this device's refresh token, best effort, and both cookies
 * go whatever it answers.
 */
import { NextRequest, NextResponse } from "next/server";
import { isCrossOriginWrite } from "@/lib/proxyGuard";
import { REFRESH_COOKIE, dropSignIn, revoke } from "@/lib/session";

export async function POST(request: NextRequest) {
  if (isCrossOriginWrite(request)) {
    return NextResponse.json(
      {
        error: {
          code: "cross_origin",
          message: "writes must come from this site",
        },
      },
      { status: 403 }
    );
  }
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) await revoke(refreshToken);
  const response = NextResponse.json({ status: "ok" });
  dropSignIn(response);
  return response;
}
