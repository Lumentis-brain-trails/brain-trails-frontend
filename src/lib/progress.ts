/**
 * How the person is going, in three words and never a number (backend L15, plan V6
 * sprint 3): a state per area, and the monthly check.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import type { components } from "@/lib/api-types";

export type Progress = components["schemas"]["ProgressOut"];
export type Area = components["schemas"]["AreaOut"];

/**
 * `learning`: too few rounds to say; `steady`: no change larger than the measure's own;
 * `moving`: there is one. Which way is never said (backend `app/progress.py`).
 */
export const AREA_STATES = ["learning", "steady", "moving"] as const;
export type AreaState = (typeof AREA_STATES)[number];

export const PROGRESS_QUERY_KEY = ["me", "progress"] as const;

/** 403 (Free) and 404 (no program yet) are answers here, not failures to retry. */
export function useProgress(enabled = true) {
  return useQuery({
    queryKey: PROGRESS_QUERY_KEY,
    queryFn: () => api.get<Progress>("me/progress"),
    enabled,
    staleTime: 60_000,
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status < 500) && count < 2,
  });
}

/** "Not now": the check is not offered again for four weeks. */
export function useSkipCheck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<Progress["check"]>("me/progress/check/skip"),
    onSuccess: (check) =>
      queryClient.setQueryData<Progress>(
        PROGRESS_QUERY_KEY,
        (old) => old && { ...old, check }
      ),
  });
}
