import { NextResponse } from "next/server";
import { isCrossOriginWrite } from "@/lib/proxyGuard";

export async function POST(request: Request) {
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
  const response = NextResponse.json({ status: "ok" });
  response.cookies.set("bt_token", "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  return response;
}
