/**
 * Login: exchanges credentials for tokens and stores them in httpOnly cookies
 * (`src/lib/session.ts`); the browser is told only that it went well and
 * for which account (`src/lib/whose.ts`). With
 * `keep_signed_in` in the credentials the backend gives a refresh token too.
 */
import { NextRequest, NextResponse } from "next/server";
import { isCrossOriginWrite } from "@/lib/proxyGuard";
import {
  type TokenAnswer,
  accountOf,
  dropRefresh,
  keepSignIn,
} from "@/lib/session";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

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
  if (
    !(process.env.API_URL ?? "").length &&
    process.env.NODE_ENV === "production"
  ) {
    return NextResponse.json(
      {
        error: {
          code: "backend_unavailable",
          message:
            "The Brain Trails API is not deployed for this environment yet.",
        },
      },
      { status: 503 }
    );
  }
  const credentials = await request.json();
  const upstream = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  const body = await upstream.json();
  if (!upstream.ok) {
    return NextResponse.json(body, { status: upstream.status });
  }
  const response = NextResponse.json({
    status: "ok",
    account: accountOf(body.access_token),
  });
  const answer = body as TokenAnswer;
  keepSignIn(response, answer);
  // whoever was kept signed in here before is not, once somebody else has signed in
  if (!answer.refresh_token) dropRefresh(response);
  return response;
}
