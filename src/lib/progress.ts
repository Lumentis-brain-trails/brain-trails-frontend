/**
 * How the person is going (backend L15, plan V6 sprint 3): a state per area in one of
 * three sentences, the monthly check, and the positive picture of their own practice
 * (decision V6-0007): what can only be good news may be shown, what could be bad news
 * is never computed into the page.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import type { PackSent } from "@/lib/streak";

export type Area = components["schemas"]["AreaOut"];

/** The current calendar month where the person lives (`YYYY-MM-DD` days). */
export interface MonthPicture {
  /** The person's local day: it names the month. */
  today: string;
  /** The days of that month on which they played, in order, each once. */
  days: string[];
}

/** One game in the picture: the person's ladder, and what may be said of it. */
export interface GamePicture {
  exercise: string;
  /** The highest step reached out of `levels`, from 1; null before the first round. */
  best_level: number | null;
  levels: number;
  rounds: number;
  /**
   * `true` when the person is stronger at this game than the average of people of
   * their age. It is never `false`: absent or null is "not said", for any reason, and
   * nothing may be shown in its place.
   */
  stronger_for_age?: true | null;
}

/** The positive picture of a person's practice (backend decision V6-0007). */
export interface Picture {
  month: MonthPicture;
  games: GamePicture[];
  /** The backpack the days played fill (`lib/streak.ts`); absent from an older backend. */
  pack?: PackSent | null;
}

/**
 * `GET /me/progress`. `picture` is written by hand from the decision and the phone
 * app's twin: the route that answers it is not in the committed contract yet, and a
 * backend without it leaves the page its words alone.
 */
export type Progress = components["schemas"]["ProgressOut"] & {
  picture?: Picture | null;
};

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
