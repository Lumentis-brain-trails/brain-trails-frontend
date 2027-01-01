/** How this person reads: the text size, and the light as the moment of the day. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  TEXT_STORAGE_KEY,
  setLightChoice,
  setTextSize,
  useLightChoice,
  useScene,
  useSceneKeeper,
  useTextSize,
} from "./look";
import { LIGHT_STORAGE_KEY } from "./scene";
import { THEME_STORAGE_KEY, setTheme } from "./theme";

/** matchMedia stub whose `change` listeners can be fired by the test. */
function stubMatchMedia(dark: boolean) {
  const listeners = new Set<() => void>();
  const mq = {
    matches: dark,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal("matchMedia", () => mq);
  return {
    flip(next: boolean) {
      mq.matches = next;
      listeners.forEach((fn) => fn());
    },
    listeners,
  };
}

const html = () => document.documentElement.dataset;
const at = (hour: number) => new Date(2026, 11, 24, hour, 30);

beforeEach(() => {
  window.localStorage.clear();
  delete html().theme;
  delete html().scene;
  vi.useFakeTimers();
  vi.setSystemTime(at(10));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the text size", () => {
  test("is the first one until somebody chooses, then the one chosen", () => {
    const { result } = renderHook(() => useTextSize());
    expect(result.current).toBe("normal");
    act(() => setTextSize("xlarge"));
    expect(result.current).toBe("xlarge");
    expect(window.localStorage.getItem(TEXT_STORAGE_KEY)).toBe("xlarge");
  });

  test("something unknown in the storage is as good as nothing", () => {
    window.localStorage.setItem(TEXT_STORAGE_KEY, "huge");
    expect(renderHook(() => useTextSize()).result.current).toBe("normal");
  });
});

describe("the light", () => {
  test("left alone it is by the hour: morning, a sunset, the night", () => {
    stubMatchMedia(false);
    const choice = renderHook(() => useLightChoice());
    const scene = renderHook(() => useScene());
    expect(choice.result.current).toBe("system");
    expect(scene.result.current).toBe("morning");
    // a page left open follows the evening in, looking again every five minutes
    act(() => {
      vi.setSystemTime(at(18));
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(scene.result.current).toBe("sunset");
    act(() => {
      vi.setSystemTime(at(22));
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(scene.result.current).toBe("night");
  });

  test("a device kept dark is in the night, and follows when it changes", () => {
    const system = stubMatchMedia(true);
    const scene = renderHook(() => useScene());
    expect(scene.result.current).toBe("night");
    act(() => system.flip(false));
    expect(scene.result.current).toBe("morning");
    scene.unmount();
    expect(system.listeners.size).toBe(0);
  });

  test("a moment chosen is held whatever the hour, and kept for the next openings", () => {
    stubMatchMedia(false);
    const choice = renderHook(() => useLightChoice());
    const scene = renderHook(() => useScene());
    act(() => setLightChoice("sunset"));
    expect(choice.result.current).toBe("sunset");
    expect(scene.result.current).toBe("sunset");
    expect(window.localStorage.getItem(LIGHT_STORAGE_KEY)).toBe("sunset");
    // the day's paper: the app's appearance is light, as "Day" always kept it
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(html().theme).toBe("light");

    act(() => setLightChoice("evening"));
    expect(scene.result.current).toBe("night");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(html().theme).toBe("dark");

    act(() => setLightChoice("day"));
    act(() => {
      vi.setSystemTime(at(23));
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(scene.result.current).toBe("morning");

    // by the hour again: nothing is held, here or as the app's appearance
    act(() => setLightChoice("system"));
    expect(choice.result.current).toBe("system");
    expect(scene.result.current).toBe("night");
    expect(window.localStorage.getItem(LIGHT_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  test("what was chosen before there were four choices still holds", () => {
    stubMatchMedia(false);
    // "Evening" used to be kept as the app's dark appearance, and "Day" as the light
    setTheme("dark");
    expect(renderHook(() => useLightChoice()).result.current).toBe("evening");
    expect(renderHook(() => useScene()).result.current).toBe("night");
    setTheme("light");
    vi.setSystemTime(at(23));
    expect(renderHook(() => useLightChoice()).result.current).toBe("day");
    expect(renderHook(() => useScene()).result.current).toBe("morning");
  });

  test("a browser that keeps nothing holds the choice for this page", () => {
    stubMatchMedia(false);
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });
    const scene = renderHook(() => useScene());
    const size = renderHook(() => useTextSize());
    act(() => setLightChoice("sunset"));
    expect(scene.result.current).toBe("sunset");
    act(() => setLightChoice("system"));
    expect(scene.result.current).toBe("morning");
    act(() => setTextSize("large"));
    expect(size.result.current).toBe("large");
    act(() => setTextSize("normal"));
  });
});

describe("the keeper of the document's moment", () => {
  test("writes the moment on <html>, and the appearance that goes with it", () => {
    stubMatchMedia(false);
    vi.setSystemTime(at(22));
    const keeper = renderHook(() => useSceneKeeper());
    expect(html().scene).toBe("night");
    expect(html().theme).toBe("dark");
    act(() => setLightChoice("day"));
    expect(html().scene).toBe("morning");
    expect(html().theme).toBe("light");
    keeper.unmount();
  });

  test("with two scopes on the page the document is held until the last one goes", () => {
    stubMatchMedia(false);
    vi.setSystemTime(at(22));
    const first = renderHook(() => useSceneKeeper());
    const second = renderHook(() => useSceneKeeper());
    expect(html().theme).toBe("dark");
    first.unmount();
    expect(html().theme).toBe("dark");
    // outside the person's room the appearance is the person's own again: nothing
    // was chosen and the device is light
    second.unmount();
    expect(html().theme).toBe("light");
    // and the moment stops being followed
    act(() => {
      vi.setSystemTime(at(10));
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(html().scene).toBe("night");
  });
});
