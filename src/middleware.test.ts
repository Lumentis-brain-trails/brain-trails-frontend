// @vitest-environment node
import { describe, expect, test } from "vitest";
import { NextRequest } from "next/server";
import { config, middleware } from "./middleware";

describe("middleware", () => {
  test("redirects anonymous visitors to /login with the origin path", () => {
    const res = middleware(new NextRequest("http://localhost/recordings/abc"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/recordings/abc");
  });

  test("lets sessions through", () => {
    const req = new NextRequest("http://localhost/admin", {
      headers: { cookie: "bt_token=x" },
    });
    expect(middleware(req).status).toBe(200);
  });

  test("guards only the authenticated areas", () => {
    expect(config.matcher).toEqual([
      "/home",
      "/people",
      // an organisation's subjects (backend T3)
      "/patients",
      "/patients/:path*",
      "/organisations/:path*",
      // a teacher's school and a held student's waiting page (backend V4-0012)
      "/school",
      "/school/:path*",
      "/waiting",
      // the Learning modules, for a class
      "/learning",
      "/learning/:path*",
      "/account",
      "/account/:path*",
      "/library",
      "/library/:path*",
      "/recordings/:path*",
      "/neurometrics",
      "/neurometrics/:path*",
      "/media",
      "/media/:path*",
      "/protocols",
      "/protocols/:path*",
      // the exercises, played on their own (plan V5 C3)
      "/exercises",
      "/exercises/:path*",
      // the person's own places (plan V6); `/my` is redirected here before this runs
      "/today",
      "/today/:path*",
      "/path",
      "/progress",
      "/progress/:path*",
      "/messages",
      "/island",
      "/welcome",
      "/admin/:path*",
      // the operator console and the participant's window (V3-0007)
      "/console/:path*",
      // the remote console and its waiting room (T5)
      "/live/:path*",
      "/run/:path*",
      // a student's side of the class game
      "/play",
    ]);
  });
});
