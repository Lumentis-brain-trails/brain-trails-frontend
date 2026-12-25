/**
 * The clinic that follows the person (plan V6, sprint 4): who the carers are, what they
 * see, and the three things the person decides about it.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useFeature } from "@/lib/features";
import { useMe } from "@/lib/me";

export type MyClinic = components["schemas"]["MyClinicOut"];

/**
 * What a clinic can see, in the order it is said. A key the app has no words for (a
 * newer backend) must not be agreed to unread: see `unknownSees`.
 */
export const SEES = [
  "games",
  "eeg",
  "context",
  "progress",
  "messages",
] as const;
export type Sees = (typeof SEES)[number];

export const isSees = (key: string): key is Sees =>
  (SEES as readonly string[]).includes(key);

/** Whether the list holds something this app cannot put into words. */
export function unknownSees(sees: readonly string[]): boolean {
  return sees.some((key) => !isSees(key));
}

export const CLINIC_QUERY_KEY = ["me", "clinic"] as const;

/** The caller's clinic; asked only of somebody's patient. 404 `no_clinic` is an answer. */
export function useMyClinic() {
  const multi = useFeature("workspaces_multi");
  const patient = useMe().data?.is_client === true;
  return useQuery({
    queryKey: CLINIC_QUERY_KEY,
    queryFn: () => api.get<MyClinic>("me/clinic"),
    enabled: multi && patient,
    staleTime: 60_000,
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status < 500) && count < 2,
  });
}

/** Everything about the person asks again: the program, the headband, the messages. */
function useRefreshMe() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["me"] });
}

/** Agree to the list as it was shown (`version`); 409 `outdated_version` if it moved. */
export function useAcceptSees() {
  const refresh = useRefreshMe();
  return useMutation({
    mutationFn: (version: string) =>
      api.post<MyClinic>("me/clinic/accept", { version }),
    onSettled: refresh,
  });
}

/** Stop the headband for the clinic, or take it up again. */
export function useStopHeadband() {
  const refresh = useRefreshMe();
  return useMutation({
    mutationFn: (stopped: boolean) =>
      api.post<MyClinic>("me/clinic/headband", { stopped }),
    onSuccess: refresh,
  });
}

/** Stop being followed. What the person did comes home with them (gap L20). */
export function useLeaveClinic() {
  return useMutation({ mutationFn: () => api.post("me/clinic/leave") });
}

const LATER = "bt-sees-later";

/** Whether the list of this version was put off since this tab was opened. */
export function isPutOff(version: string): boolean {
  try {
    return window.sessionStorage.getItem(LATER) === version;
  } catch {
    return false;
  }
}

/** Ask about this version again at the next opening, not before. */
export function putOff(version: string): void {
  try {
    window.sessionStorage.setItem(LATER, version);
  } catch {
    // storage blocked: put off for as long as the screen that asked lives
  }
}

/** Forget what was put off: the next person on this browser is asked afresh. */
export function forgetPutOff(): void {
  try {
    window.sessionStorage.removeItem(LATER);
  } catch {
    // storage blocked: nothing was kept
  }
}
