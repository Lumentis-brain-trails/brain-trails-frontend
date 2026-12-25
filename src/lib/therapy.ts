/**
 * The therapy edition (backend `app/therapy.py`, V4-0006, sprint T6): a patient's
 * timeline, their landscape with every trail, what they may see of their results, the
 * sessions waiting for review, and the patient's own after-session summaries.
 *
 * The named measures are the backend's registry (QUESTIONS C1, option B); this module
 * only fetches; how each one is named and written is `lib/measures.ts`.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiRequestError } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useResultsSource } from "@/lib/resultsSource";
import { subjectQueryKey } from "@/lib/subjects";

export type Timeline = components["schemas"]["TimelineOut"];
export type TimelineSession = components["schemas"]["TimelineSessionOut"];
export type Measure = components["schemas"]["MeasureOut"];
/** A game played on its own, outside a session, in the timeline's window. */
export type TimelineRound = components["schemas"]["TimelineRoundOut"];
/** One game in the window: its level now, when last played, how many rounds and how. */
export type TimelineGame = components["schemas"]["TimelineGameOut"];
export type Change = components["schemas"]["ChangeOut"];
export type ReviewItem = components["schemas"]["ReviewItemOut"];
export type SubjectLandscape = components["schemas"]["SubjectLandscapeOut"];
export type Summary = components["schemas"]["SummaryOut"];
export type ShareLevel = "nothing" | "summary" | "full";

/** The title the backend gives every session of a path; the pages have their own word. */
export const PROGRAM_TITLE = "Program session";

export const SHARE_LEVELS: ShareLevel[] = ["nothing", "summary", "full"];

export function useTimeline(subjectId: string, enabled = true, weeks = 8) {
  const source = useResultsSource();
  return useQuery({
    queryKey: ["timeline", source.key(subjectId), weeks],
    queryFn: () =>
      api.get<Timeline>(`${source.path(subjectId)}/timeline?weeks=${weeks}`),
    enabled,
    staleTime: source.staleTime,
  });
}

export function useSubjectLandscape(subjectId: string, enabled = true) {
  const source = useResultsSource();
  return useQuery({
    queryKey: ["subject-landscape", source.key(subjectId)],
    queryFn: () =>
      api.get<SubjectLandscape>(`${source.path(subjectId)}/landscape`),
    enabled,
    staleTime: source.staleTime,
    retry: false,
  });
}

export function useShare(subjectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (level: ShareLevel) =>
      api.put<{ share_results: ShareLevel }>(`subjects/${subjectId}/share`, {
        level,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["timeline", subjectId] });
      // the patient page reads `share_results` from the subject itself
      void queryClient.invalidateQueries({
        queryKey: subjectQueryKey(subjectId),
      });
    },
  });
}

export function useReviewQueue(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["review", workspaceId],
    queryFn: () => api.get<ReviewItem[]>(`workspaces/${workspaceId}/review`),
    enabled: workspaceId !== undefined,
  });
}

/**
 * Why a patient's results page has nothing to draw, as a key of `therapy.results`:
 * a 403/404 is the API's answer while the carer shares less than everything
 * (`notShared`), a 409 is a recording whose analysis is not done yet (`notReady`), and
 * anything else - a 5xx, the network - is a failure worth trying again (`loadFailed`).
 */
export function resultsUnavailable(
  error: unknown
): "notShared" | "notReady" | "loadFailed" {
  if (error instanceof ApiRequestError) {
    if (error.status === 403 || error.status === 404) return "notShared";
    if (error.status === 409) return "notReady";
  }
  return "loadFailed";
}

export function useMySummaries(enabled = true) {
  return useQuery({
    queryKey: ["me", "summaries"],
    queryFn: () => api.get<Summary[]>("me/summaries?limit=10"),
    enabled,
  });
}
