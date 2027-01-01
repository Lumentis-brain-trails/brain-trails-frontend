/** The moment of the day: the hour's, the one held, the night of a dark device. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { sceneAt } from "@/components/glass/tokens";
import {
  LIGHT_CHOICES,
  LIGHT_STORAGE_KEY,
  SCENE_BOOT_SCRIPT,
  lightChoiceOf,
  sceneOf,
} from "./scene";
import { THEME_STORAGE_KEY } from "./theme";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete document.documentElement.dataset.scene;
});

describe("the moments of the day", () => {
  test("morning from five, sunset from five in the afternoon, night from nine", () => {
    expect([5, 12, 16].map(sceneAt)).toEqual(["morning", "morning", "morning"]);
    expect([17, 20].map(sceneAt)).toEqual(["sunset", "sunset"]);
    expect([21, 0, 4].map(sceneAt)).toEqual(["night", "night", "night"]);
  });

  test("left alone the room follows the hour, and a device kept dark is in the night", () => {
    expect(sceneOf("system", false, 10)).toBe("morning");
    expect(sceneOf("system", false, 18)).toBe("sunset");
    expect(sceneOf("system", false, 23)).toBe("night");
    expect(sceneOf("system", true, 10)).toBe("night");
  });

  test("a chosen light holds one moment, whatever the hour and the device", () => {
    for (const hour of [3, 10, 18, 23])
      for (const dark of [false, true]) {
        expect(sceneOf("day", dark, hour)).toBe("morning");
        expect(sceneOf("sunset", dark, hour)).toBe("sunset");
        expect(sceneOf("evening", dark, hour)).toBe("night");
      }
  });

  test("what was stored before there were four choices still holds", () => {
    // "Day" and "Evening" used to be kept as the app's appearance
    expect(lightChoiceOf(null, "light")).toBe("day");
    expect(lightChoiceOf(null, "dark")).toBe("evening");
    expect(lightChoiceOf(null, null)).toBe("system");
    // the newer key wins, and something it does not know is as good as nothing
    expect(lightChoiceOf("sunset", "dark")).toBe("sunset");
    expect(lightChoiceOf("purple", "dark")).toBe("evening");
    expect(lightChoiceOf("system", "light")).toBe("day");
  });
});

describe("the script that runs before the first paint", () => {
  /** What the script writes on <html> with these stored, at this hour. */
  function boot(
    light: string | null,
    theme: string | null,
    dark: boolean,
    hour: number
  ) {
    window.localStorage.clear();
    if (light) window.localStorage.setItem(LIGHT_STORAGE_KEY, light);
    if (theme) window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    vi.stubGlobal("matchMedia", () => ({ matches: dark }));
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 24, hour, 30));
    delete document.documentElement.dataset.scene;
    new Function(SCENE_BOOT_SCRIPT)();
    return document.documentElement.dataset.scene;
  }

  test("writes the moment the rule gives, for every choice, device and hour", () => {
    for (const light of [null, ...LIGHT_CHOICES, "purple"])
      for (const theme of [null, "light", "dark"])
        for (const dark of [false, true])
          for (const hour of [0, 4, 5, 12, 16, 17, 20, 21, 23])
            expect(
              boot(light, theme, dark, hour),
              `${light} ${theme} ${dark} ${hour}`
            ).toBe(sceneOf(lightChoiceOf(light, theme), dark, hour));
  });

  test("a browser that keeps nothing is left in the morning, without a failure", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
    });
    expect(() => new Function(SCENE_BOOT_SCRIPT)()).not.toThrow();
    expect(document.documentElement.dataset.scene).toBeUndefined();
  });
});
