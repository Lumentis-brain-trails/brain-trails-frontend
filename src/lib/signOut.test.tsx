import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { OUTBOX_KEY } from "./sessionOutbox";
import { isPutOff, putOff } from "./clinic";
import { JOIN_TOKEN_KEY, rememberJoinToken } from "./joinToken";
import { holdLevel, roundsHeld } from "./roundOutbox";
import { useSignOut } from "./signOut";
import { holdNote } from "./storyNotes";
import { keepAccount } from "./whose";

const push = vi.fn();
const logout = vi.fn(async () => ({ status: "ok" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/api", () => ({ api: { logout: () => logout() } }));

test("signing out forgets every cached answer before going on", async () => {
  const client = new QueryClient();
  client.setQueryData(["me"], { email: "therapist@example.com" });
  const { result } = renderHook(() => useSignOut(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await result.current();
  expect(logout).toHaveBeenCalled();
  expect(client.getQueryData(["me"])).toBeUndefined();
  expect(push).toHaveBeenCalledWith("/login");
  await result.current("/");
  expect(push).toHaveBeenLastCalledWith("/");
});

test("signing out forgets the session endings still waiting on this device", async () => {
  window.localStorage.setItem(
    OUTBOX_KEY,
    JSON.stringify([
      {
        sessionId: "s1",
        summary: { "1-garden-gate": { level: 3 } },
        aborted: false,
        progress: {},
        events: [],
        heldAt: Date.now(),
      },
    ])
  );
  const { result } = renderHook(() => useSignOut(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    ),
  });
  await result.current();
  expect(window.localStorage.getItem(OUTBOX_KEY)).toBeNull();
});

test("a failed sign-out still forgets the cache and leaves", async () => {
  push.mockClear();
  logout.mockRejectedValueOnce(new TypeError("network"));
  const client = new QueryClient();
  client.setQueryData(["subjects"], [{ display_name: "Maria" }]);
  const { result } = renderHook(() => useSignOut(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await expect(result.current()).rejects.toThrow("network");
  expect(client.getQueryData(["subjects"])).toBeUndefined();
  expect(push).toHaveBeenCalledWith("/login");
});

test("signing out forgets the notes of who leaves, and nobody else's", async () => {
  const held = () => window.localStorage.getItem("bt-story-notes-held") ?? "";
  keepAccount({ account: "bruno", open: false });
  holdNote(1, "Bruno's own words");
  keepAccount({ account: "ada", open: false });
  holdNote(1, "Ada's own words");
  const { result } = renderHook(() => useSignOut(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    ),
  });
  await result.current();
  expect(held()).not.toContain("Ada");
  expect(held()).toContain("Bruno");
  window.localStorage.clear();
});

test("signing out forgets the rounds, the list put off and the invitation of who leaves", async () => {
  holdLevel("cucina", 3);
  putOff("v2");
  rememberJoinToken("k".repeat(32));
  const { result } = renderHook(() => useSignOut(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    ),
  });
  await result.current();
  expect(roundsHeld()).toBe(0);
  expect(isPutOff("v2")).toBe(false);
  expect(window.sessionStorage.getItem(JOIN_TOKEN_KEY)).toBeNull();
});
