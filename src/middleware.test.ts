// @vitest-environment node
import { describe, expect, test } from "vitest";
import { NextRequest } from "next/server";
import { config, middleware } from "./middleware";

const signedIn = (path: string) =>
  new NextRequest(`http://localhost${path}`, {
    headers: { cookie: "bt_token=x" },
  });

describe("middleware", () => {
  test("redirects anonymous visitors to /login with the origin path", () => {
    const res = middleware(new NextRequest("http://localhost/patients/abc"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/patients/abc");
  });

  test("lets sessions through", () => {
    expect(middleware(signedIn("/admin")).status).toBe(200);
    expect(middleware(signedIn("/today/run/a1")).status).toBe(200);
  });

  test("what is behind the bell is guarded like the rest of the person's room", () => {
    expect(config.matcher).toContain("/notices");
    expect(middleware(signedIn("/notices")).status).toBe(200);
    const res = middleware(new NextRequest("http://localhost/notices"));
    expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
  });

  test("every page of the path is guarded: the notebooks, a page, the opening", () => {
    expect(config.matcher).toContain("/path/:path*");
    const res = middleware(new NextRequest("http://localhost/path/page/2"));
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/path/page/2");
  });

  test("a retired page leads to the front door, whoever asks", () => {
    for (const path of ["/protocols/p1/edit", "/recordings/r1", "/home"]) {
      const res = middleware(signedIn(path));
      expect(res.status, path).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/today");
    }
    // signed out: the sign-in page, with no way back to a page that is gone
    const res = middleware(new NextRequest("http://localhost/recordings/abc"));
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBeNull();
  });
});
