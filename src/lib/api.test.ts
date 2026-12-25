import { afterEach, describe, expect, test, vi } from "vitest";
import { api, ApiRequestError, isSignInLost, stayOnLostSignIn } from "./api";

/** Build a minimal fetch mock returning the given status/body. */
function mockFetch(status: number, body: unknown, json = true) {
  // A fresh Response per call: a body can only be read once.
  const spy = vi.fn().mockImplementation(
    async () =>
      new Response(json ? JSON.stringify(body) : String(body), {
        status,
        statusText: status === 500 ? "Internal Server Error" : "OK",
        headers: { "Content-Type": json ? "application/json" : "text/plain" },
      })
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  test("get prefixes the BFF path and parses JSON", async () => {
    const spy = mockFetch(200, { items: [1] });
    const result = await api.get<{ items: number[] }>("recordings");
    expect(result.items).toEqual([1]);
    expect(spy.mock.calls[0][0]).toBe("/api/backend/recordings");
  });

  test("page gives the items and the cursor of the next page, null at the end", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) => {
        const last = path.includes("cursor=");
        return new Response(JSON.stringify([last ? 2 : 1]), {
          status: 200,
          headers: last ? {} : { "x-next-cursor": "c1" },
        });
      })
    );
    expect(await api.page("sessions?limit=1")).toEqual({
      items: [1],
      next: "c1",
    });
    expect(await api.page("sessions?limit=1&cursor=c1")).toEqual({
      items: [2],
      next: null,
    });
  });

  test("post serialises the body and omits it when undefined", async () => {
    const spy = mockFetch(200, { ok: true });
    await api.post("recordings/complete", { key: "k" });
    expect(spy.mock.calls[0][1].method).toBe("POST");
    expect(spy.mock.calls[0][1].body).toBe(JSON.stringify({ key: "k" }));
    await api.post("recordings/x");
    expect(spy.mock.calls[1][1].body).toBeUndefined();
  });

  test("errors surface the backend error envelope", async () => {
    mockFetch(403, { error: { code: "forbidden", message: "nope" } });
    await expect(api.get("admin/users")).rejects.toMatchObject({
      status: 403,
      error: { code: "forbidden", message: "nope" },
    });
  });

  test("non-JSON error bodies fall back to statusText", async () => {
    mockFetch(500, "boom", false);
    const err = await api.get("recordings").catch((e: ApiRequestError) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect((err as ApiRequestError).error.code).toBe("unknown");
  });

  test("delete sends the method and an optional JSON body", async () => {
    const spy = mockFetch(200, { status: "deleted" });
    await api.delete("recordings/abc");
    expect(spy.mock.calls[0][1].method).toBe("DELETE");
    expect(spy.mock.calls[0][1].body).toBeUndefined();
    await api.delete("auth/me", { password: "pw" });
    expect(spy.mock.calls[1][1].body).toBe(JSON.stringify({ password: "pw" }));
  });

  test("put and patch send their method and JSON body", async () => {
    const spy = mockFetch(200, { ok: true });
    await api.put("experiments/e1/draft", { root: {} });
    await api.patch("media/m1", { title: "t" });
    expect(spy.mock.calls[0][1].method).toBe("PUT");
    expect(spy.mock.calls[0][1].body).toBe(JSON.stringify({ root: {} }));
    expect(spy.mock.calls[1][1].method).toBe("PATCH");
  });

  test("ifMatch becomes an If-Match header, and is absent otherwise", async () => {
    const spy = mockFetch(200, { ok: true });
    await api.put("experiments/e1/draft", {}, { ifMatch: 7 });
    expect(spy.mock.calls[0][1].headers["If-Match"]).toBe("7");
    expect(spy.mock.calls[0][1].headers["Content-Type"]).toBe(
      "application/json"
    );
    await api.put("experiments/e1/draft", {});
    expect(spy.mock.calls[1][1].headers["If-Match"]).toBeUndefined();
  });

  test("a lost session sends the visitor to login and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/protocols/p1/edit",
      search: "?tab=media",
      assign,
    });
    mockFetch(401, {
      error: { code: "unauthorized", message: "missing bearer token" },
    });
    await expect(api.post("media/uploads", {})).rejects.toMatchObject({
      status: 401,
    });
    expect(assign).toHaveBeenCalledWith(
      "/login?from=%2Fprotocols%2Fp1%2Fedit%3Ftab%3Dmedia"
    );
  });

  test("a caller that asked to be told keeps the page: no redirect, the error says the sign-in is gone", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/today", search: "", assign });
    mockFetch(401, {
      error: { code: "unauthorized", message: "missing bearer token" },
    });
    const error = await api
      .post("sessions/s1/finish", {}, { lostSignIn: "throw" })
      .catch((e: unknown) => e);
    expect(isSignInLost(error)).toBe(true);
    expect(assign).not.toHaveBeenCalled();
    // every other call still sends the visitor to sign in
    await expect(api.get("me/program")).rejects.toMatchObject({ status: 401 });
    expect(assign).toHaveBeenCalledTimes(1);
    // other failures are not a lost sign-in
    expect(isSignInLost(new TypeError("Failed to fetch"))).toBe(false);
    expect(
      isSignInLost(
        new ApiRequestError(401, { code: "invalid_credentials", message: "" })
      )
    ).toBe(false);
  });

  test("a page that asked to stay is not left, whatever call finds the sign-in gone, until it lets go", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/today", search: "", assign });
    mockFetch(401, {
      error: { code: "unauthorized", message: "missing bearer token" },
    });
    const session = stayOnLostSignIn();
    const another = stayOnLostSignIn();
    // not its own writes only: the next exercise's files, a query asked again
    await expect(api.get("exercises/garden-gate/0.2.0")).rejects.toMatchObject({
      status: 401,
    });
    await expect(api.post("usage", {})).rejects.toMatchObject({ status: 401 });
    expect(assign).not.toHaveBeenCalled();
    // every holder must let go, and letting go twice counts once
    session();
    session();
    await expect(api.get("me/program")).rejects.toMatchObject({ status: 401 });
    expect(assign).not.toHaveBeenCalled();
    another();
    await expect(api.get("me/program")).rejects.toMatchObject({ status: 401 });
    expect(assign).toHaveBeenCalledTimes(1);
  });

  test("a call can carry a deadline and outlive the page", async () => {
    const spy = mockFetch(200, { ok: true });
    const signal = new AbortController().signal;
    await api.post("sessions/s1/finish", {}, { signal, keepalive: true });
    expect(spy.mock.calls[0][1].signal).toBe(signal);
    expect(spy.mock.calls[0][1].keepalive).toBe(true);
    await api.post("sessions/s1/finish", {});
    expect(spy.mock.calls[1][1]).not.toHaveProperty("signal");
    expect(spy.mock.calls[1][1]).not.toHaveProperty("keepalive");
  });

  test("a wrong password is the caller's error, not a lost session", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/account", search: "", assign });
    mockFetch(401, {
      error: { code: "invalid_credentials", message: "wrong password" },
    });
    await expect(api.delete("auth/me", { password: "x" })).rejects.toThrow();
    await expect(api.login("a@b.it", "pw-long-enough")).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });

  test("login and logout hit the auth routes", async () => {
    const spy = mockFetch(200, { status: "ok" });
    await api.login("a@b.it", "pw-long-enough");
    expect(spy.mock.calls[0][0]).toBe("/api/auth/login");
    expect(JSON.parse(spy.mock.calls[0][1].body)).toEqual({
      email: "a@b.it",
      password: "pw-long-enough",
    });
    await api.logout();
    expect(spy.mock.calls[1][0]).toBe("/api/auth/logout");
  });

  test("a sign-in that lasts and a second factor are asked for by name", async () => {
    const spy = mockFetch(200, { status: "ok" });
    await api.login("a@b.it", "pw-long-enough", {
      code: "123456",
      keepSignedIn: true,
    });
    expect(JSON.parse(spy.mock.calls[0][1].body)).toEqual({
      email: "a@b.it",
      password: "pw-long-enough",
      code: "123456",
      keep_signed_in: true,
    });
  });
});
