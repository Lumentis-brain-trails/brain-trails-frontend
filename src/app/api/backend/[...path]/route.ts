/**
 * BFF proxy (frontend ADR 0002): forwards allow-listed paths to the backend,
 * attaching the JWT from the httpOnly cookie. The browser never sees the token.
 */
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { isCrossOriginWrite, safeSegments } from "@/lib/proxyGuard";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const API_DEPLOYED =
  (process.env.API_URL ?? "").length > 0 ||
  process.env.NODE_ENV !== "production";
const ALLOWED_PREFIXES = [
  "auth/",
  "recordings",
  "admin/",
  "sessions",
  "media",
  "protocols",
  "annotations",
  "config",
  "taxonomies",
  // the questionnaire before every run, personal per account (context variables)
  "context-variables",
  // public: whether the stand is open, asked by the registration form (backend V3-0013)
  "fair",
  "workspaces",
  // the caller's own brain landscape (backend V3-0016); a recording's is under recordings/
  "landscape",
  // the browser's batched page views and feature uses (backend V4-0007)
  "usage",
  // an error the person met, for whoever has to fix it (`lib/clientErrors.ts`)
  "client-errors",
  // opening an invitation link: what it offers (public) and taking the seat (V4-0001)
  "invitations/",
  // an organisation's patients or participants, their care team, assignments (T3)
  "subjects/",
  "assignments/",
  // the client shell's own reads: what was assigned, what was run (V4-0006)
  "me/",
  // schools (backend V4-0012): a class code's school (public), the teacher's list, a
  // student's own enrolment and their consent at 18
  "schools/",
  // an admin's own recordings between environments: peers, links, imports (backend
  // app.transfers); the manifest is fetched server to server, never through here
  "transfers/peers",
  // the exercises' catalogue (backend V5-0003); publishing is the CI's, straight to the
  // API with a publish token, and refuses a session's JWT anyway
  "exercises",
  // the paths a carer may put a patient on (plan V6, sprint 5)
  "programs",
  "transfers/exports",
  "transfers/imports",
  // buying Pro or Premium (backend V6-0006): what is on offer, and the addresses of
  // Stripe's pages. The webhook and the return page are Stripe's and the browser's own,
  // straight to the API: never through here
  "billing/plans",
  "billing/checkout",
  "billing/portal",
];
/** Request headers the backend reads besides auth and content type. */
const FORWARDED_REQUEST_HEADERS = ["if-match"];
/** Response headers the browser needs besides content type (`x-next-cursor`: list paging). */
const FORWARDED_RESPONSE_HEADERS = ["etag", "x-next-cursor"];

async function forward(
  request: NextRequest,
  path: string[]
): Promise<NextResponse> {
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
  // Decoded and checked one segment at a time, so `..` or `%2F` can't climb out of the
  // allow-list once the upstream URL is built.
  const segments = safeSegments(path);
  const joined = segments?.join("/") ?? "";
  if (
    segments === null ||
    !ALLOWED_PREFIXES.some((p) => {
      const base = p.replace(/\/$/, "");
      return joined === base || joined.startsWith(`${base}/`);
    })
  ) {
    return NextResponse.json(
      { error: { code: "forbidden_path", message: "path not allowed" } },
      { status: 403 }
    );
  }
  const token = (await cookies()).get("bt_token")?.value;
  const url = new URL(
    `${API_URL}/${segments.map(encodeURIComponent).join("/")}`
  );
  request.nextUrl.searchParams.forEach((value, key) =>
    url.searchParams.set(key, value)
  );

  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const contentType = request.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  const body =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  const upstream = await fetch(url, {
    method: request.method,
    headers,
    body,
    signal: AbortSignal.timeout(60_000),
  });
  const responseBody = await upstream.arrayBuffer();
  const responseHeaders: Record<string, string> = {
    "Content-Type": upstream.headers.get("content-type") ?? "application/json",
  };
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders[name] = value;
  }
  // A null-body status must not carry one, not even an empty buffer: Response throws.
  const nullBody = upstream.status === 204 || upstream.status === 304;
  return new NextResponse(nullBody ? null : responseBody, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  return forward(req, (await ctx.params).path);
}
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  return forward(req, (await ctx.params).path);
}
export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  return forward(req, (await ctx.params).path);
}
export async function PUT(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  return forward(req, (await ctx.params).path);
}
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  return forward(req, (await ctx.params).path);
}
