/**
 * The token of a link sent by email, kept out of the address bar.
 *
 * Such a link is a credential: whoever holds it takes a seat, opens a patient's account
 * or changes a password. Once the page has read the token it moves to this tab's
 * `sessionStorage` and the address becomes the plain page, so it stays out of the
 * history, of a bookmark, of a shared screen and of `/login?from=`. The tab still finds
 * it after a reload (a phone reloads a page left for the mail app) and after a sign-in.
 */
import { useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const noop = () => () => {};

/** What a page works with: the token, "" without one, and whether that is known yet. */
export interface LinkToken {
  token: string;
  /** The kept token is only readable in the browser: false while the server renders. */
  ready: boolean;
}

/** Where one kind of link keeps its token (`key`) and the page it opens (`page`). */
export function linkToken(key: string, page: string) {
  // where storage is blocked the token works for as long as the page is open
  let held: string | null = null;

  function kept(): string | null {
    try {
      return window.sessionStorage.getItem(key) ?? held;
    } catch {
      return held;
    }
  }

  /** Keep the token for this tab. */
  function remember(token: string): void {
    held = token;
    try {
      window.sessionStorage.setItem(key, token);
    } catch {
      /* storage blocked: `held` has it */
    }
  }

  /** Forget the token once it was used. */
  function forget(): void {
    held = null;
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* nothing kept */
    }
  }

  /** The token this page works with. Moves one found in the address into storage. */
  function useToken(): LinkToken {
    const fromUrl = useSearchParams().get("token");
    const stored = useSyncExternalStore(noop, kept, () => null);
    const inBrowser = useSyncExternalStore(
      noop,
      () => true,
      () => false
    );
    useEffect(() => {
      if (!fromUrl) return;
      remember(fromUrl);
      window.history.replaceState(window.history.state, "", page);
    }, [fromUrl]);
    return {
      token: fromUrl ?? stored ?? "",
      ready: fromUrl !== null || inBrowser,
    };
  }

  return { remember, forget, useToken };
}
