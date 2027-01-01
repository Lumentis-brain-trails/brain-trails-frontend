import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useHeldBack } from "./heldBack";

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 30)));
const back = async () => {
  window.history.back();
  await settle();
};
const ours = () =>
  (window.history.state as { btHeld?: boolean } | null)?.btHeld === true;

beforeEach(() => {
  window.history.pushState({ page: "today" }, "", "/today");
  window.history.pushState({ page: "session" }, "", "/today/session");
});
afterEach(settle);

test("going back stays on the page and does what was asked, every time", async () => {
  const does = vi.fn();
  const { unmount } = renderHook(() => useHeldBack(true, does));
  await back();
  expect(window.location.pathname).toBe("/today/session");
  expect(does).toHaveBeenCalledTimes(1);
  await back();
  expect(window.location.pathname).toBe("/today/session");
  expect(does).toHaveBeenCalledTimes(2);
  unmount();
});

test("let go, its own entry goes and the next step back is a real one", async () => {
  const does = vi.fn();
  const { rerender } = renderHook(({ on }) => useHeldBack(on, does), {
    initialProps: { on: true },
  });
  expect(ours()).toBe(true);
  rerender({ on: false });
  await settle();
  expect(ours()).toBe(false);
  expect(window.location.pathname).toBe("/today/session");
  await back();
  expect(window.location.pathname).toBe("/today");
  expect(does).not.toHaveBeenCalled();
});

test("the last to hold is asked, and one entry serves them all", async () => {
  const session = vi.fn();
  const game = vi.fn();
  const length = window.history.length;
  const outer = renderHook(() => useHeldBack(true, session));
  const inner = renderHook(() => useHeldBack(true, game));
  expect(window.history.length).toBe(length + 1);
  await back();
  expect([session.mock.calls.length, game.mock.calls.length]).toEqual([0, 1]);
  inner.unmount();
  await settle();
  expect(ours()).toBe(true);
  await back();
  expect([session.mock.calls.length, game.mock.calls.length]).toEqual([1, 1]);
  outer.unmount();
});

test("not on, the browser's back is the browser's", async () => {
  const does = vi.fn();
  const { unmount } = renderHook(() => useHeldBack(false, does));
  await back();
  expect(window.location.pathname).toBe("/today");
  expect(does).not.toHaveBeenCalled();
  unmount();
});
