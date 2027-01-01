// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";

/** The proxy reads the JWT through next/headers; stub it per test. */
let cookieValue: string | undefined;
let refreshValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = name === "bt_token" ? cookieValue : refreshValue;
      return value ? { value } : undefined;
    },
  }),
}));

import { DELETE, GET, PATCH, POST, PUT } from "./[...path]/route";

const ctx = (path: string[]) => ({ params: Promise.resolve({ path }) });

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  cookieValue = undefined;
  refreshValue = undefined;
  // A fresh Response per call: a body can only be read once.
  fetchSpy = vi.fn().mockImplementation(
    async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
  );
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => vi.unstubAllGlobals());

describe("BFF proxy", () => {
  test("rejects paths outside the allow-list without calling upstream", async () => {
    const req = new NextRequest("http://localhost/api/backend/metrics");
    const res = await GET(req, ctx(["metrics"]));
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test.each([
    [["recordings", "..", "metrics"]],
    [["recordings", "%2e%2e", "metrics"]],
    [["recordings", "x%2F..%2F..%2Fmetrics"]],
    [["recordingsX"]],
  ])("refuses %j, which would climb out of the allow-list", async (path) => {
    const req = new NextRequest("http://localhost/api/backend/x");
    const res = await GET(req, ctx(path));
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test("refuses a write sent from another site", async () => {
    const req = new NextRequest("http://localhost/api/backend/recordings", {
      method: "POST",
      headers: { "sec-fetch-site": "same-site" },
      body: "{}",
    });
    const res = await POST(req, ctx(["recordings"]));
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test("forwards allow-listed paths with the cookie as a Bearer token and the query", async () => {
    cookieValue = "jwt-123";
    const req = new NextRequest(
      "http://localhost/api/backend/recordings?limit=5"
    );
    const res = await GET(req, ctx(["recordings"]));
    expect(res.status).toBe(200);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toBe("http://localhost:8000/recordings?limit=5");
    expect(init.headers.Authorization).toBe("Bearer jwt-123");
    expect(init.body).toBeUndefined();
  });

  test("omits Authorization when there is no session cookie", async () => {
    const req = new NextRequest("http://localhost/api/backend/auth/register");
    await POST(req, ctx(["auth", "register"]));
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  test("passes POST bodies and content-type through, and DELETE methods", async () => {
    const req = new NextRequest(
      "http://localhost/api/backend/recordings/uploads",
      {
        method: "POST",
        body: JSON.stringify({ filename: "a.csv" }),
        headers: { "Content-Type": "application/json" },
      }
    );
    await POST(req, ctx(["recordings", "uploads"]));
    const init = fetchSpy.mock.calls[0][1];
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(Buffer.from(init.body).toString()).toContain("a.csv");

    const del = new NextRequest("http://localhost/api/backend/auth/me", {
      method: "DELETE",
    });
    await DELETE(del, ctx(["auth", "me"]));
    expect(fetchSpy.mock.calls[1][1].method).toBe("DELETE");
  });

  test("relays upstream status and body", async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "not_found" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })
    );
    const req = new NextRequest("http://localhost/api/backend/recordings/zzz");
    const res = await GET(req, ctx(["recordings", "zzz"]));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
  });

  test("forwards PUT and PATCH, the If-Match header, and relays ETag", async () => {
    fetchSpy.mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: '"8"' },
        })
    );
    const put = new NextRequest("http://localhost/api/backend/media/m1", {
      method: "PUT",
      body: "{}",
      headers: { "Content-Type": "application/json", "If-Match": "7" },
    });
    const res = await PUT(put, ctx(["media", "m1"]));
    expect(fetchSpy.mock.calls[0][1].method).toBe("PUT");
    expect(fetchSpy.mock.calls[0][1].headers["if-match"]).toBe("7");
    expect(res.headers.get("etag")).toBe('"8"');

    const patch = new NextRequest("http://localhost/api/backend/media/m1", {
      method: "PATCH",
      body: "{}",
    });
    await PATCH(patch, ctx(["media", "m1"]));
    expect(fetchSpy.mock.calls[1][1].method).toBe("PATCH");
    expect(fetchSpy.mock.calls[1][1].headers["if-match"]).toBeUndefined();
  });

  test("allows the public configuration endpoint", async () => {
    const req = new NextRequest("http://localhost/api/backend/config");
    const res = await GET(req, ctx(["config"]));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/config"
    );
  });

  test("allows the caller's own brain landscape", async () => {
    const req = new NextRequest("http://localhost/api/backend/landscape");
    const res = await GET(req, ctx(["landscape"]));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/landscape"
    );
  });

  test("allows opening an invitation link", async () => {
    const req = new NextRequest(
      "http://localhost/api/backend/invitations/lookup",
      { method: "POST", body: JSON.stringify({ token: "t".repeat(32) }) }
    );
    const res = await POST(req, ctx(["invitations", "lookup"]));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/invitations/lookup"
    );
  });

  test("allows subjects, assignments and the client's own reads (T3)", async () => {
    for (const path of [
      ["subjects", "s1", "carers"],
      ["assignments", "a1"],
      ["me", "assignments"],
      // the person's own statistics and one session opened (V6)
      ["me", "statistics"],
      ["me", "sessions", "s1"],
    ]) {
      const req = new NextRequest(
        `http://localhost/api/backend/${path.join("/")}`
      );
      const res = await GET(req, ctx(path));
      expect(res.status).toBe(200);
    }
    expect(fetchSpy.mock.calls.map((c) => String(c[0]))).toEqual([
      "http://localhost:8000/subjects/s1/carers",
      "http://localhost:8000/assignments/a1",
      "http://localhost:8000/me/assignments",
      "http://localhost:8000/me/statistics",
      "http://localhost:8000/me/sessions/s1",
    ]);
  });

  test("allows the school routes: a code's school, the teacher's list, the student's own (V4-0012)", async () => {
    for (const path of [
      ["schools", "me"],
      ["schools", "w1", "students"],
    ]) {
      const req = new NextRequest(
        `http://localhost/api/backend/${path.join("/")}`
      );
      const res = await GET(req, ctx(path));
      expect(res.status).toBe(200);
    }
    expect(fetchSpy.mock.calls.map((c) => String(c[0]))).toEqual([
      "http://localhost:8000/schools/me",
      "http://localhost:8000/schools/w1/students",
    ]);
  });

  // Left off the allow-list once, and every closed-list menu in the app rendered
  // disabled with no way to tell why: the registration form needs these before anyone
  // has an account, so they cannot ride on an authenticated path.
  test("allows what a plan's purchase asks, and nothing else of billing (V6-0006)", async () => {
    cookieValue = "jwt-123";
    const plans = new NextRequest(
      "http://localhost/api/backend/billing/plans?platform=web"
    );
    expect((await GET(plans, ctx(["billing", "plans"]))).status).toBe(200);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/billing/plans?platform=web"
    );
    for (const door of ["checkout", "portal"]) {
      const req = new NextRequest(
        `http://localhost/api/backend/billing/${door}`,
        { method: "POST", body: JSON.stringify({ platform: "web" }) }
      );
      expect((await POST(req, ctx(["billing", door]))).status).toBe(200);
    }
    // Stripe's own door and the page it sends people back through are not the browser's
    const calls = fetchSpy.mock.calls.length;
    for (const path of [
      ["billing", "stripe", "webhook"],
      ["billing", "return"],
    ]) {
      const req = new NextRequest(
        `http://localhost/api/backend/${path.join("/")}`,
        { method: "POST", body: "{}" }
      );
      expect((await POST(req, ctx(path))).status).toBe(403);
    }
    expect(fetchSpy.mock.calls.length).toBe(calls);
  });

  test("allows the public answer lists", async () => {
    const req = new NextRequest("http://localhost/api/backend/taxonomies");
    const res = await GET(req, ctx(["taxonomies"]));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/taxonomies"
    );
  });

  // Left off too, and the fair's "try the headband" tick never appeared: the form reads
  // this before anyone has an account, and a 403 reads as "stand closed".
  test("allows the public fair state", async () => {
    const req = new NextRequest("http://localhost/api/backend/fair");
    const res = await GET(req, ctx(["fair"]));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      "http://localhost:8000/fair"
    );
  });
  // The usage log's batches (backend V4-0007): a beacon carries the cookie and a JSON
  // body, and the 204 must come back without one.
  test("forwards a usage batch with its token and answers 204", async () => {
    cookieValue = "jwt";
    fetchSpy.mockImplementationOnce(
      async () => new Response(null, { status: 204 })
    );
    const body = JSON.stringify({ events: [{ event: "page.viewed" }] });
    const req = new NextRequest("http://localhost/api/backend/usage", {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
    });
    const res = await POST(req, ctx(["usage"]));
    expect(res.status).toBe(204);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toBe("http://localhost:8000/usage");
    expect(init.headers.Authorization).toBe("Bearer jwt");
    expect(new TextDecoder().decode(init.body)).toBe(body);
  });
});

describe("a sign-in that lasts", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  const refused = () =>
    json({ error: { code: "unauthorized", message: "" } }, 401);
  const renewed = () =>
    json({
      access_token: "new",
      token_type: "bearer",
      expires_in: 7200,
      refresh_token: "r1",
      refresh_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });

  /** A backend that knows one good access token, and answers `refresh` when asked. */
  function backend(refresh: () => Response | Promise<Response>) {
    fetchSpy.mockImplementation(
      async (url: URL | string, init: RequestInit) => {
        if (String(url).endsWith("/auth/refresh")) return refresh();
        const auth = (init.headers as Record<string, string>).Authorization;
        if (String(url).endsWith("/config")) return json({ features: {} });
        return auth === "Bearer new" ? json({ ok: true }) : refused();
      }
    );
  }
  const paths = () =>
    fetchSpy.mock.calls.map((c) => new URL(String(c[0])).pathname);
  const read = (path: string[]) =>
    GET(
      new NextRequest(`http://localhost/api/backend/${path.join("/")}`),
      ctx(path)
    );

  test("an access cookie that is gone is renewed first, and the browser gets only cookies", async () => {
    refreshValue = "r1";
    backend(renewed);
    const res = await read(["auth", "me"]);
    expect(paths()).toEqual(["/auth/refresh", "/auth/me"]);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"ok":true}');
    expect(res.cookies.get("bt_token")).toMatchObject({
      value: "new",
      httpOnly: true,
    });
    expect(res.cookies.get("bt_refresh")?.value).toBe("r1");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  test("a refused token is renewed once and the call sent again, its body whole", async () => {
    cookieValue = "old";
    refreshValue = "r1";
    backend(renewed);
    const body = JSON.stringify({ filename: "a.csv" });
    const res = await POST(
      new NextRequest("http://localhost/api/backend/recordings/uploads", {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
      }),
      ctx(["recordings", "uploads"])
    );
    expect(res.status).toBe(200);
    expect(paths()).toEqual([
      "/recordings/uploads",
      "/auth/refresh",
      "/recordings/uploads",
    ]);
    const again = fetchSpy.mock.calls[2][1];
    expect(new TextDecoder().decode(again.body)).toBe(body);
    expect(again.method).toBe("POST");
  });

  test("renewed and refused again: the 401 is the answer, nothing goes round", async () => {
    cookieValue = "old";
    refreshValue = "r1";
    backend(() => json({ access_token: "still-no-good" }));
    const res = await read(["me", "program"]);
    expect(res.status).toBe(401);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  test("calls made together renew once", async () => {
    refreshValue = "r1";
    let answer = () => {};
    const gate = new Promise<void>((open) => (answer = open));
    backend(async () => {
      await gate;
      return renewed();
    });
    const calls = [
      read(["auth", "me"]),
      read(["me", "program"]),
      read(["workspaces"]),
    ];
    await new Promise((r) => setTimeout(r));
    answer();
    const all = await Promise.all(calls);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(paths().filter((p) => p === "/auth/refresh")).toHaveLength(1);
    // and the next one, later, asks for itself
    await read(["auth", "me"]);
    expect(paths().filter((p) => p === "/auth/refresh")).toHaveLength(2);
  });

  test("only `refresh_invalid` signs out: both cookies go, public pages still answer", async () => {
    refreshValue = "r1";
    backend(() => json({ error: { code: "refresh_invalid" } }, 401));
    const mine = await read(["me", "program"]);
    expect(mine.status).toBe(401);
    expect((await mine.json()).error.code).toBe("unauthorized");
    const open = await read(["config"]);
    expect(open.status).toBe(200);
    for (const res of [mine, open]) {
      expect(res.cookies.get("bt_token")?.maxAge).toBe(0);
      expect(res.cookies.get("bt_refresh")?.maxAge).toBe(0);
    }
  });

  test.each([
    ["a 5xx", () => json({ error: { code: "internal" } }, 502)],
    [
      "a page of somebody in between",
      () => new Response("<html>", { status: 200 }),
    ],
    ["a limit", () => json({ error: { code: "rate_limited" } }, 429)],
    ["another 401", () => json({ error: { code: "unauthorized" } }, 401)],
    ["no network", () => Promise.reject(new TypeError("offline"))],
  ])("%s in the renewal is trouble, not a sign-out", async (_, refresh) => {
    refreshValue = "r1";
    for (const access of [undefined, "old"]) {
      cookieValue = access;
      backend(refresh);
      const res = await read(["me", "program"]);
      // not a 401: that would take the person to the sign-in page
      expect(res.status).toBe(503);
      expect((await res.json()).error.code).toBe("network");
      expect(res.cookies.getAll()).toEqual([]);
    }
    expect((await read(["config"])).status).toBe(200);
  });

  test("another 401 is the caller's: a wrong password is not a lost sign-in", async () => {
    cookieValue = "new";
    refreshValue = "r1";
    fetchSpy.mockImplementation(async () =>
      json({ error: { code: "invalid_credentials" } }, 401)
    );
    const res = await read(["auth", "me"]);
    expect(res.status).toBe(401);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test("the doors that answer tokens are not the browser's", async () => {
    refreshValue = "r1";
    for (const door of ["login", "refresh", "logout", "%6cogin"]) {
      const res = await POST(
        new NextRequest(`http://localhost/api/backend/auth/${door}`, {
          method: "POST",
          body: "{}",
        }),
        ctx(["auth", door])
      );
      expect(res.status, door).toBe(403);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test("a forgotten password is asked for from this site only", async () => {
    const ask = (site: string, door: string) =>
      POST(
        new NextRequest(`http://localhost/api/backend/auth/password/${door}`, {
          method: "POST",
          body: "{}",
          headers: { "sec-fetch-site": site },
        }),
        ctx(["auth", "password", door])
      );
    for (const door of ["forgot", "reset"]) {
      expect((await ask("cross-site", door)).status).toBe(403);
      expect((await ask("same-origin", door)).status).toBe(200);
    }
    expect(paths()).toEqual(["/auth/password/forgot", "/auth/password/reset"]);
  });
});
