// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { config, middleware } from "./middleware";

const signedIn = (path: string) =>
  new NextRequest(`http://localhost${path}`, {
    headers: { cookie: "bt_token=x" },
  });

describe("middleware", () => {
  test("redirects anonymous visitors to /login with the origin path", async () => {
    const res = await middleware(
      new NextRequest("http://localhost/patients/abc")
    );
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/patients/abc");
  });

  test("lets sessions through", async () => {
    expect((await middleware(signedIn("/admin"))).status).toBe(200);
    expect((await middleware(signedIn("/today/run/a1"))).status).toBe(200);
  });

  test("what is behind the bell is guarded like the rest of the person's room", async () => {
    expect(config.matcher).toContain("/notices");
    expect((await middleware(signedIn("/notices"))).status).toBe(200);
    const res = await middleware(new NextRequest("http://localhost/notices"));
    expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
  });

  test("every page of the path is guarded: the notebooks, a page, the opening", async () => {
    expect(config.matcher).toContain("/path/:path*");
    const res = await middleware(
      new NextRequest("http://localhost/path/page/2")
    );
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/path/page/2");
  });

  test("a retired page leads to the front door, whoever asks", async () => {
    for (const path of ["/protocols/p1/edit", "/recordings/r1", "/home"]) {
      const res = await middleware(signedIn(path));
      expect(res.status, path).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/today");
    }
    // signed out: the sign-in page, with no way back to a page that is gone
    const res = await middleware(
      new NextRequest("http://localhost/recordings/abc")
    );
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBeNull();
  });
});

describe("a sign-in that lasts", () => {
  afterEach(() => vi.unstubAllGlobals());

  const back = (path = "/today") =>
    new NextRequest(`http://localhost${path}`, {
      headers: { cookie: "bt_refresh=r1" },
    });
  const answers = (body: unknown, status = 200) => {
    const spy = vi.fn(
      async () => new Response(JSON.stringify(body), { status })
    );
    vi.stubGlobal("fetch", spy);
    return spy;
  };

  test("whoever comes back after the access cookie went is renewed before the page", async () => {
    const spy = answers({
      access_token: "new",
      expires_in: 7200,
      refresh_token: "r1",
      refresh_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    const res = await middleware(back());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.cookies.get("bt_token")?.value).toBe("new");
    expect(res.cookies.get("bt_refresh")?.maxAge).toBeGreaterThan(86_000);
    // the page rendered by this very request reads the new cookie
    expect(res.headers.get("x-middleware-request-cookie")).toContain(
      "bt_token=new"
    );
  });

  test("with an access cookie nothing is asked", async () => {
    const spy = answers({});
    await middleware(signedIn("/today"));
    expect(spy).not.toHaveBeenCalled();
  });

  test("a sign-in that is over leads to the sign-in page, and both cookies go", async () => {
    answers({ error: { code: "refresh_invalid", message: "" } }, 401);
    const res = await middleware(back("/progress"));
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/progress");
    expect(res.cookies.get("bt_token")?.maxAge).toBe(0);
    expect(res.cookies.get("bt_refresh")?.maxAge).toBe(0);
  });

  test("a server in trouble or out of reach signs nobody out: the page opens", async () => {
    answers({ error: { code: "internal", message: "" } }, 500);
    const failed = await middleware(back());
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const unreachable = await middleware(back());
    for (const res of [failed, unreachable]) {
      expect(res.headers.get("x-middleware-next")).toBe("1");
      expect(res.cookies.getAll()).toEqual([]);
    }
  });

  test("a retired page leads home, where the renewal happens", async () => {
    const spy = answers({});
    const res = await middleware(back("/home"));
    expect(new URL(res.headers.get("location")!).pathname).toBe("/today");
    expect(spy).not.toHaveBeenCalled();
  });
});
