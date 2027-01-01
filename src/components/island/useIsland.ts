/** The person's island from the API, and what stands in the way when there is none. */
import { useQuery } from "@tanstack/react-query";
import { api, ApiRequestError } from "@/lib/api";
import type { Island } from "@/lib/island";

/** While the last session is being drawn the page looks again, and only then. */
const POLL_MS = 10_000;

export type IslandProblem =
  /** No map yet: it is born from sessions with the headband. */
  | "none"
  /** The clinic keeps it for itself, for now. */
  | "notShared"
  /** The plan does not have it. */
  | "tier"
  /** Not in this app (the flag is off). */
  | "off"
  | "failed";

export function islandProblem(error: unknown): IslandProblem {
  if (!(error instanceof ApiRequestError)) return "failed";
  if (error.status === 409) return "none";
  if (error.status === 404) return "off";
  if (error.status === 403)
    return error.error.code === "tier_required" ? "tier" : "notShared";
  return "failed";
}

export function useIsland() {
  return useQuery({
    queryKey: ["island"],
    queryFn: () => api.get<Island>("landscape/island"),
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status < 500) && count < 2,
    refetchInterval: (query) => (query.state.data?.pending ? POLL_MS : false),
  });
}
