"use client";

/**
 * The browser's own way back, held while a page must be left on purpose.
 *
 * Left alone it closes the page at once: in the middle of a game, a hand that brushed the
 * trackpad or the edge of the screen lost the round. A page that must not be left that
 * way says here what going back does instead; it may do nothing, and the page's own
 * buttons are then the way out. The phone app's `SystemBack` is the same for Android's
 * key.
 *
 * How: one entry of our own stands on top of the history while anybody holds. Going back
 * takes that entry and leaves the page where it is; the entry is put back and the last
 * who asked is told. When nobody holds any more the entry is taken away, so that the next
 * step back is a real one. A browser may skip an entry nobody touched the page after
 * (two steps back in a row, with nothing pressed between): the page is then left, and a
 * session is closed and kept as it is whenever its page goes.
 */
import { useEffect, useRef } from "react";

type Holder = { current: (() => void) | undefined };

const holders: Holder[] = [];
/** The address our entry was put over; null while there is none. */
let over: string | null = null;

const onOurEntry = () =>
  (window.history.state as { btHeld?: boolean } | null)?.btHeld === true;

function put(): void {
  over = window.location.pathname;
  window.history.pushState({ btHeld: true }, "");
}

function onPopState(): void {
  if (over === null || onOurEntry()) return;
  const here = over === window.location.pathname;
  over = null;
  // elsewhere already: the browser went past our entry, and the page is going
  if (!here || holders.length === 0) return;
  put();
  holders[holders.length - 1].current?.();
}

function hold(holder: Holder): () => void {
  if (holders.length === 0) window.addEventListener("popstate", onPopState);
  holders.push(holder);
  if (over === null) put();
  return () => {
    holders.splice(holders.indexOf(holder), 1);
    // not at once: from a game to the pause after it, one lets go and another holds
    window.setTimeout(() => {
      if (holders.length > 0) return;
      window.removeEventListener("popstate", onPopState);
      const ours = over !== null && onOurEntry();
      over = null;
      if (ours) window.history.back();
    }, 0);
  };
}

/**
 * While `on`, going back in the browser stays on this page and calls `does`. The last
 * to hold is the one asked: a game inside a session comes before the session.
 */
export function useHeldBack(on: boolean, does?: () => void): void {
  const latest = useRef(does);
  useEffect(() => {
    latest.current = does;
  });
  useEffect(() => (on ? hold(latest) : undefined), [on]);
}
