"use client";

/**
 * Sends the rounds and levels held on this device (`roundOutbox`): when the person's room
 * opens, when it is known whose it is (`src/lib/whose.ts`), when its page is looked at
 * again, and when the connection is back. What they
 * change is asked again once something went through.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { deliverRounds } from "@/lib/roundOutbox";
import { useAccountHere } from "@/lib/whose";

export function useRoundsDelivery(enabled: boolean): void {
  const queryClient = useQueryClient();
  const account = useAccountHere();
  useEffect(() => {
    if (!enabled || account === null) return;
    const send = () =>
      void deliverRounds().then((sent) => {
        if (sent) void queryClient.invalidateQueries({ queryKey: ["me"] });
      });
    const seen = () => {
      if (document.visibilityState === "visible") send();
    };
    send();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", send);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("online", send);
    };
  }, [account, enabled, queryClient]);
}
