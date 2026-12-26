/**
 * Console sign-in and sign-out (see `@console/lib/session`).
 *
 * POST `{email, password}`: product login, then the exchange at bt-ops; answers
 * `{next: "enroll" | "verify" | "none"}` and sets the two httpOnly cookies. `none` is a
 * session bt-ops opened active (its `SKIP_TOTP`, on until the console's official role): the cookie
 * then lives as long as one after the second factor.
 * DELETE: revokes the console session at bt-ops and clears both cookies.
 */
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { isCrossOriginWrite } from "@/lib/proxyGuard";
import {
  clearCookies,
  opsCall,
  productLogin,
  relay,
  setActiveCookie,
  setPendingCookies,
} from "@console/lib/session";
import {
  SESSION_COOKIE,
  clientIp,
  errorBody,
  serverEnv,
} from "@console/lib/server";

export async function POST(request: NextRequest): Promise<NextResponse> {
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
  const env = serverEnv();
  if (!env.configured) {
    return NextResponse.json(
      errorBody("console_unavailable", "this console is not configured"),
      {
        status: 503,
      }
    );
  }
  let email = "";
  let password = "";
  try {
    const body = (await request.json()) as {
      email?: unknown;
      password?: unknown;
    };
    email = typeof body.email === "string" ? body.email : "";
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    // an unreadable body is the same as an empty one
  }
  if (!email || !password) {
    return NextResponse.json(
      errorBody("validation_error", "email and password are required"),
      {
        status: 422,
      }
    );
  }
  const login = await productLogin(env, email, password);
  if (login.status !== 200) return relay(login);
  const productToken = (login.body as { access_token: string }).access_token;
  const opened = await opsCall(
    env,
    "POST",
    "/session",
    undefined,
    { product_token: productToken },
    clientIp(request.headers)
  );
  if (opened.status !== 200) return relay(opened);
  const session = opened.body as { token: string; next: string };
  const response = NextResponse.json({ next: session.next });
  setPendingCookies(response, env, session.token, productToken);
  if (session.next === "none") setActiveCookie(response, env, session.token);
  return response;
}

export async function DELETE(): Promise<NextResponse> {
  const env = serverEnv();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await opsCall(env, "DELETE", "/session", token);
  const response = new NextResponse(null, { status: 204 });
  clearCookies(response);
  return response;
}
