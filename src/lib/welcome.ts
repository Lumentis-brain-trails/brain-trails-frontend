"use client";

/**
 * Whether this is somebody's first opening (plan V6, sprint 3, step "first opening"):
 * they never played a round and never saw the welcome on this browser. The backend has
 * no field for it, so a person who played on another device is recognised by their
 * rounds, and one who never did meets the group once per browser. Whoever just made
 * their account here meets it at their first sign-in, whatever the browser showed before
 * and even where the backend keeps no rounds.
 *
 * Twin of the phone app's `lib/welcome.ts`, on the browser's storage.
 */
import { useSyncExternalStore } from "react";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { useMe } from "@/lib/me";
import { useTrainingScreens } from "@/lib/programs";

const KEY = "bt-welcomed";
/** The address an account was just made with, here: that person is new, whatever else. */
const DUE = "bt-welcome-due";

function seen(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return true; // storage blocked: a welcome that could never be put away is not shown
  }
}

function due(): string | null {
  try {
    return window.localStorage.getItem(DUE);
  } catch {
    return null;
  }
}

/** Somebody made an account in this browser: their first sign-in opens the welcome. */
export function expectWelcome(email: string): void {
  try {
    window.localStorage.setItem(DUE, email.trim().toLowerCase());
  } catch {
    // see `seen`
  }
}

/** The welcome was seen, finished or put off: it is not shown again here. */
export function setWelcomed(): void {
  try {
    window.localStorage.setItem(KEY, "1");
    window.localStorage.removeItem(DUE);
  } catch {
    // see `seen`
  }
}

const never = () => () => {};

/** `first`: show the welcome. Null while it is not known yet. */
export function useWelcome(): "first" | "seen" | null {
  const screens = useTrainingScreens();
  const expected = useSyncExternalStore(never, due, () => null);
  const email = useMe().data?.email;
  const known = useSyncExternalStore(never, seen, () => true);
  const rounds = useExerciseRounds(screens === true && !known);
  if (expected !== null) {
    if (email === undefined) return null;
    if (email.toLowerCase() === expected) return "first";
  }
  if (screens === null) return null;
  if (!screens || known || rounds.isError) return "seen";
  if (!rounds.data) return null;
  return rounds.data.length === 0 ? "first" : "seen";
}
