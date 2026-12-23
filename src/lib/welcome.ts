"use client";

/**
 * Whether this is somebody's first opening (plan V6, sprint 3, step "first opening"):
 * they never played a round and never saw the welcome on this browser. The backend has
 * no field for it, so a person who played on another device is recognised by their
 * rounds, and one who never did meets the group once per browser.
 */
import { useSyncExternalStore } from "react";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { useTrainingScreens } from "@/lib/programs";

const KEY = "bt-welcomed";

function seen(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return true; // storage blocked: a welcome that could never be put away is not shown
  }
}

/** The welcome was seen, finished or put off: it is not shown again here. */
export function setWelcomed(): void {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // see `seen`
  }
}

/** `first`: show the welcome. Null while it is not known yet. */
export function useWelcome(): "first" | "seen" | null {
  const screens = useTrainingScreens();
  const known = useSyncExternalStore(
    () => () => {},
    seen,
    () => true
  );
  const rounds = useExerciseRounds(screens === true && !known);
  if (screens === null) return null;
  if (!screens || known || rounds.isError) return "seen";
  if (!rounds.data) return null;
  return rounds.data.length === 0 ? "first" : "seen";
}
