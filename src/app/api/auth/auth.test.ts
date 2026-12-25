// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as login } from "./login/route";
import { POST as logout } from "./logout/route";

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => vi.unstubAllGlobals());

const loginRequest = (more: Record<string, unknown> = {}) =>
  new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "a@b.it",
      password: "pw-long-enough",
      ...more,
    }),
    headers: { "Content-Type": "application/json" },
  });

describe("auth routes", () => {
  test("login stores the JWT in an httpOnly cookie and never returns it", async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ access_token: "jwt-abc" }), { status: 200 })
    );
    const res = await login(loginRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", account: null });
    const cookie = res.cookies.get("bt_token");
    expect(cookie?.value).toBe("jwt-abc");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
  });

  test("login relays backend errors and sets no cookie", async () => {
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: "account_pending", message: "wait" } }),
        { status: 403 }
      )
    );
    const res = await login(loginRequest());
    expect(res.status).toBe(403);
    expect(res.cookies.get("bt_token")).toBeUndefined();
    expect((await res.json()).error.code).toBe("account_pending");
  });

  test("a login posted from another site is refused before the backend", async () => {
    const res = await login(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          "sec-fetch-site": "cross-site",
          "content-type": "application/json",
        },
        body: JSON.stringify({ email: "a@b.c", password: "x" }),
      })
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("cross_origin");
  });

  test("a sign-in asked to last keeps the refresh token in a cookie of its own", async () => {
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "jwt-abc",
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: "refresh-abc",
          refresh_expires_at: new Date(
            Date.now() + 60 * 86_400_000
          ).toISOString(),
        }),
        { status: 200 }
      )
    );
    const res = await login(loginRequest({ keep_signed_in: true }));
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body).keep_signed_in).toBe(
      true
    );
    // neither token is in what the browser's script can read
    expect(await res.json()).toEqual({ status: "ok", account: null });
    const refresh = res.cookies.get("bt_refresh");
    expect(refresh).toMatchObject({
      value: "refresh-abc",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
    expect(Math.round(refresh!.maxAge! / 86_400)).toBe(60);
    expect(res.cookies.get("bt_token")?.maxAge).toBe(3300);
  });

  test("the browser is told whose sign-in it is, and not the token", async () => {
    const claims = Buffer.from(JSON.stringify({ sub: "u-1", iat: 1 }));
    const token = `h.${claims.toString("base64url")}.s`;
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ access_token: token }), { status: 200 })
    );
    const res = await login(loginRequest());
    expect(await res.json()).toEqual({ status: "ok", account: "u-1" });
  });

  test("an older backend: the sign-in ends with its token, and nobody else's is left", async () => {
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({ access_token: "jwt-abc", token_type: "bearer" }),
        { status: 200 }
      )
    );
    const res = await login(loginRequest({ keep_signed_in: true }));
    expect(res.cookies.get("bt_token")?.maxAge).toBe(60 * 115);
    expect(res.cookies.get("bt_refresh")).toMatchObject({
      value: "",
      maxAge: 0,
    });
  });

  const leave = (headers: Record<string, string> = {}) =>
    new NextRequest("http://localhost/api/auth/logout", {
      method: "POST",
      headers,
    });

  test("logout clears both cookies, and has nothing to tell when nothing was kept", async () => {
    const res = await logout(leave());
    for (const name of ["bt_token", "bt_refresh"]) {
      expect(res.cookies.get(name)).toMatchObject({ value: "", maxAge: 0 });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test("logout tells the backend, and clears the cookies whatever it answers", async () => {
    fetchSpy.mockRejectedValue(new TypeError("offline"));
    const res = await logout(leave({ cookie: "bt_token=a; bt_refresh=r1" }));
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/auth/logout"
    );
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      refresh_token: "r1",
    });
    expect(res.status).toBe(200);
    expect(res.cookies.get("bt_refresh")?.maxAge).toBe(0);
  });

  test("another site cannot sign anybody out", async () => {
    const res = await logout(
      leave({ cookie: "bt_refresh=r1", "sec-fetch-site": "same-site" })
    );
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.cookies.getAll()).toEqual([]);
  });
});
