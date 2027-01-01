/**
 * How far this document has moved inside the app, and so whether it has a history entry
 * of its own that a back control can pop.
 *
 * `window.history.length` cannot answer this. It counts entries that are not
 * ours — the sites a tab visited before, and the blank page some browsers open a
 * tab on — so a control that trusts it pops out of the app, or onto
 * `about:blank`, for anyone who reached the page by a direct link.
 *
 * Module state does answer it: it starts at zero on every full document load,
 * which is exactly a visitor who arrived from outside, grows while the App Router moves
 * between routes in the same document, and shrinks when the visitor goes back: whoever
 * is on the page they arrived at has nothing of ours behind them again. Going forward
 * counts as going back, which only makes a back control choose its fixed address.
 */
let depth = 0;

/**
 * Record one in-app route change; `back` when the browser's history moved rather than
 * the app. Called by the root provider, never by a page.
 */
export function recordNavigation(back = false): void {
  depth = back ? Math.max(0, depth - 1) : depth + 1;
}

/** True when going back would land on a page of this app. */
export function hasInAppHistory(): boolean {
  return depth > 0;
}

/**
 * Forget the recorded navigations: after signing in, since what lies behind is the
 * sign-in page and no place to go back to; and in tests.
 */
export function resetNavigationHistory(): void {
  depth = 0;
}
