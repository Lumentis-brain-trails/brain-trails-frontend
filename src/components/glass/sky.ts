"use client";

/**
 * Which palette the landscape wears (docs/DESIGN.md, "The landscape").
 *
 * The landscape follows the hour of the day, so the app looks like the moment it is
 * opened in; a screen may also ask for one palette (a game's own colour).
 */
import { useSyncExternalStore } from "react";

export const SKIES = [
  "water",
  "sun",
  "coral",
  "violet",
  "leaf",
  "pine",
] as const;
export type Sky = (typeof SKIES)[number];

/** The palette of an hour (0 to 23): early sun, a clear day, sunset, dusk, night. */
export function skyAt(hour: number): Sky {
  if (hour < 5 || hour >= 22) return "pine";
  if (hour < 8) return "sun";
  if (hour < 17) return "water";
  if (hour < 19) return "coral";
  return "violet";
}

/** Looks again every five minutes: a page left open follows the evening in. */
function everyFiveMinutes(onChange: () => void) {
  const timer = window.setInterval(onChange, 5 * 60_000);
  return () => window.clearInterval(timer);
}

/**
 * The sky to draw: the one asked for, or the hour's. The server does not know the
 * person's clock, so the first paint is the clear day and the hour's arrives with it.
 */
export function useSky(asked: Sky | "auto"): Sky {
  const now = useSyncExternalStore(
    everyFiveMinutes,
    () => skyAt(new Date().getHours()),
    () => "water" as const
  );
  return asked === "auto" ? now : asked;
}
