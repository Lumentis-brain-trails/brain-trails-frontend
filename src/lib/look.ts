"use client";

/**
 * How this person reads (plan V6, guide 02 §6): the text size and the light, kept in
 * this browser. The backend has no field for either yet: on another device the person
 * chooses again.
 *
 * The light is one of four (`lib/scene.ts`): by the hour, or one moment held. Holding
 * one also sets the app's appearance (`lib/theme.ts`), which is where "Day" and
 * "Evening" were kept before, so the charts and the other room agree with it.
 *
 * Twin of the phone app's `src/lib/look.ts`.
 */
import { useLayoutEffect, useSyncExternalStore } from "react";
import {
  type Scene,
  TEXT_SIZES,
  type TextSize,
} from "@/components/glass/tokens";
import {
  LIGHT_STORAGE_KEY,
  type LightChoice,
  lightChoiceOf,
  sceneOf,
} from "@/lib/scene";
import {
  THEME_STORAGE_KEY,
  forgetTheme,
  pinTheme,
  setTheme,
} from "@/lib/theme";

export const TEXT_STORAGE_KEY = "bt-text-size";
const CHANGE_EVENT = "bt-text-size-change";
const LIGHT_EVENT = "bt-light-change";

function readText(): TextSize {
  try {
    const stored = window.localStorage.getItem(TEXT_STORAGE_KEY);
    return TEXT_SIZES.find((size) => size === stored) ?? "normal";
  } catch {
    return chosen; // storage blocked: the choice lasts for this page
  }
}

/** The last choice of this page, for a browser that keeps nothing. */
let chosen: TextSize = "normal";

/** Choose the text size, at once and for the next openings. */
export function setTextSize(size: TextSize): void {
  chosen = size;
  try {
    window.localStorage.setItem(TEXT_STORAGE_KEY, size);
  } catch {
    // see `readText`
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The size chosen in this browser; the first one until somebody chooses. */
export function useTextSize(): TextSize {
  return useSyncExternalStore(subscribe, readText, () => "normal");
}

/** The last light chosen on this page, for a browser that keeps nothing. */
let chosenLight: LightChoice = "system";

function readLight(): LightChoice {
  try {
    return lightChoiceOf(
      window.localStorage.getItem(LIGHT_STORAGE_KEY),
      window.localStorage.getItem(THEME_STORAGE_KEY)
    );
  } catch {
    return chosenLight;
  }
}

/**
 * Choose the light, at once and for the next openings: `system` follows the hour (and
 * a device kept dark), the others hold one moment.
 */
export function setLightChoice(choice: LightChoice): void {
  chosenLight = choice;
  try {
    if (choice === "system") window.localStorage.removeItem(LIGHT_STORAGE_KEY);
    else window.localStorage.setItem(LIGHT_STORAGE_KEY, choice);
  } catch {
    // see `readLight`
  }
  if (choice === "system") forgetTheme();
  else setTheme(choice === "evening" ? "dark" : "light");
  window.dispatchEvent(new Event(LIGHT_EVENT));
}

const systemDark = () =>
  window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;

/** The moment the room is in now, on this device's own clock. */
function readScene(): Scene {
  return sceneOf(readLight(), systemDark(), new Date().getHours());
}

/**
 * Tell `onChange` whenever the moment may have changed: a choice here or in another
 * tab, the device going dark, and every five minutes, so a page left open follows the
 * evening in.
 */
function subscribeScene(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 5 * 60_000);
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)");
  window.addEventListener(LIGHT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  dark?.addEventListener("change", onChange);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener(LIGHT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    dark?.removeEventListener("change", onChange);
  };
}

/** The light chosen in this browser; by the hour until somebody chooses. */
export function useLightChoice(): LightChoice {
  return useSyncExternalStore(subscribeScene, readLight, () => "system");
}

/**
 * The moment of the day the room is in. The server does not know the person's clock:
 * its answer is the morning, and the real one arrives with the page.
 */
export function useScene(): Scene {
  return useSyncExternalStore(subscribeScene, readScene, () => "morning");
}

let keepers = 0;

function keep(): void {
  const scene = readScene();
  document.documentElement.dataset.scene = scene;
  // the charts and the games read the document's appearance: it agrees with the room
  pinTheme(scene === "night" ? "dark" : "light");
}

/**
 * Keep `data-scene` on <html> at the moment the room is in, for as long as the caller
 * is mounted (`SceneKeeper`, inside every glass scope that was not given a moment).
 * The script in <head> wrote it before the first paint; this follows the clock and the
 * choice from there, and holds the document's appearance with it. An effect and not a
 * state: nothing is rendered from it, so there is nothing to disagree with the server.
 */
export function useSceneKeeper(): void {
  useLayoutEffect(() => {
    keepers += 1;
    keep();
    const stop = subscribeScene(keep);
    return () => {
      stop();
      keepers -= 1;
      // the person's own choice of appearance is back when the last scope goes
      if (keepers === 0) pinTheme(null);
    };
  }, []);
}
