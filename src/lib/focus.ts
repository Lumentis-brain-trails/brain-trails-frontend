"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Focus mode: while `active`, the app chrome (sidebar, mobile top bar) steps aside
 * so a recording or a protocol run has the whole screen. It is a flag on <html>
 * (`data-focus`) that globals.css reads, so no layout component has to know which
 * page asked for it.
 *
 * Counted, not boolean: two components asking at once must both release it before
 * the chrome comes back.
 *
 * Moving the chrome off screen hides it from the eye only: its links would still take
 * the keyboard's Tab and a screen reader's cursor. So the shells that draw it read
 * `useFocusModeOn` and mark it `inert` for as long as the mode is on.
 */
let holders = 0;
const listeners = new Set<() => void>();

function apply() {
  if (holders > 0) document.documentElement.dataset.focus = "true";
  else delete document.documentElement.dataset.focus;
  for (const listener of listeners) listener();
}

export function useFocusMode(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    holders += 1;
    apply();
    return () => {
      holders -= 1;
      apply();
    };
  }, [active]);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * Whether focus mode is on, for the components that draw the chrome: they make it
 * `inert` meanwhile, out of reach of the keyboard and of a screen reader, and give it
 * back the moment the mode ends.
 */
export function useFocusModeOn(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => holders > 0,
    () => false
  );
}
