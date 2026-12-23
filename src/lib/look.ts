"use client";

/**
 * How large this person reads (plan V6, guide 02 §6), kept in this browser.
 *
 * The appearance (light, dark) is the app's own (`lib/theme.ts`); only the text size
 * lives here. The backend has no field for it yet: on another device the person chooses
 * again.
 */
import { useSyncExternalStore } from "react";
import { TEXT_SIZES, type TextSize } from "@/components/glass/GlassRoot";

export const TEXT_STORAGE_KEY = "bt-text-size";
const CHANGE_EVENT = "bt-text-size-change";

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
