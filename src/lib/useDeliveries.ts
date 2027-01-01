"use client";

/**
 * Sends what is held on this device for the person: the rounds and levels
 * (`roundOutbox`) and the notes beside the story's pages (`storyNotes`). When their room
 * opens, when it is known whose it is (`src/lib/whose.ts`), when its page is looked at
 * again, and when the connection is back. What they change is asked again once something
 * went through.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { deliverRounds } from "@/lib/roundOutbox";
import { deliverNotes } from "@/lib/storyNotes";
import { useAccountHere } from "@/lib/whose";

export function useDeliveries(enabled: boolean): void {
  const queryClient = useQueryClient();
  const account = useAccountHere();
  useEffect(() => {
    if (!enabled || account === null) return;
    const send = () =>
      void Promise.all([deliverRounds(), deliverNotes()]).then((sent) => {
        if (sent.includes(true))
          void queryClient.invalidateQueries({ queryKey: ["me"] });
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
