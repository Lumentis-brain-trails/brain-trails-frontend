"use client";

/**
 * After a game: what the person's rounds and levels say is asked again, by whoever shows
 * it (the stars and levels, the week, the month and how it is going), once what the game
 * reported has arrived (`keep.ts`).
 */
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { LEVELS_QUERY_KEY } from "./catalogue";
import { reportsSettled } from "./keep";
import { PROGRESS_QUERY_KEY } from "@/lib/progress";
import { ROUNDS_QUERY_KEY } from "./rounds";

export function useReportsRead(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void reportsSettled().then(() => {
      for (const queryKey of [
        ROUNDS_QUERY_KEY,
        LEVELS_QUERY_KEY,
        PROGRESS_QUERY_KEY,
      ])
        void queryClient.invalidateQueries({ queryKey });
    });
  }, [queryClient]);
}
