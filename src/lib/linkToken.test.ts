import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { linkToken } from "./linkToken";
import { RESET_TOKEN_KEY, useResetToken } from "./resetToken";

let query = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query),
}));

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  query = "";
});

test("a password link's token leaves the address, and this tab finds it after a reload", () => {
  query = "token=abc";
  window.history.replaceState(null, "", "/reset?token=abc");
  renderHook(() => useResetToken());
  expect(window.location.href).not.toContain("abc");
  expect(window.location.pathname).toBe("/reset");
  query = ""; // what Next answers once the address changed, or after a reload
  const { result } = renderHook(() => useResetToken());
  expect(result.current).toEqual({ token: "abc", ready: true });
  expect(window.sessionStorage.getItem(RESET_TOKEN_KEY)).toBe("abc");
});

test("where storage is blocked the token works while the page is open", () => {
  const blocked = () => {
    throw new DOMException("blocked");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
  const link = linkToken("k", "/page");
  query = "token=abc";
  const { result, rerender } = renderHook(() => link.useToken());
  query = "";
  rerender();
  expect(result.current.token).toBe("abc");
  act(() => link.forget());
  rerender();
  expect(result.current.token).toBe("");
});
