"use client";

/**
 * Keep the screen awake while something runs on it. The lock is taken again when the tab
 * comes back, because the browser drops it whenever the page is hidden.
 */
import { useEffect } from "react";

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

export function useWakeLock(on = true): void {
  useEffect(() => {
    if (!on) return;
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: "screen"): Promise<WakeLockSentinelLike> };
    };
    let sentinel: WakeLockSentinelLike | null = null;
    let active = true;
    const acquire = async () => {
      if (!nav.wakeLock || document.visibilityState !== "visible") return;
      try {
        const lock = await nav.wakeLock.request("screen");
        if (active) sentinel = lock;
        else void lock.release();
      } catch {
        // not allowed (battery saver, unsupported): the run goes on without it
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, [on]);
}
