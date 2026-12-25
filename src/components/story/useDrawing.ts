"use client";

/** A drawing's text, asked for once and kept: null until it is here, or if it never is. */
import { useQuery } from "@tanstack/react-query";

export function useDrawing(url: string | null): string | null {
  return (
    useQuery({
      queryKey: ["drawing", url],
      queryFn: async () => {
        const response = await fetch(url!);
        if (!response.ok) throw new Error(`no drawing at ${url}`);
        return response.text();
      },
      enabled: url !== null,
      staleTime: Infinity,
      retry: 1,
    }).data ?? null
  );
}
