/**
 * Messages between a patient and their clinic (plan V6, sprint 4, gap L22): short, both
 * ways, answered within the days the clinic chose, never for something urgent.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useFeature } from "@/lib/features";
import { useMe } from "@/lib/me";

export type MyThread = components["schemas"]["MyThreadOut"];
export type SubjectMessage = components["schemas"]["CarerMessageOut"];
export type MessageSettings = components["schemas"]["MessageSettings"];

/** The longest message (backend `app/messages.py`). */
export const MESSAGE_MAX = 500;

export const MY_MESSAGES_KEY = ["me", "messages"] as const;

const noRetryOnAnswer = (count: number, error: unknown) =>
  !(error instanceof ApiRequestError && error.status < 500) && count < 2;

/** The person's thread; asked only of somebody's patient, 404 `no_clinic` elsewhere. */
export function useMyMessages() {
  const programs = useFeature("programs");
  const patient = useMe().data?.is_client === true;
  return useQuery({
    queryKey: MY_MESSAGES_KEY,
    queryFn: () => api.get<MyThread>("me/messages"),
    enabled: programs && patient,
    staleTime: 60_000,
    retry: noRetryOnAnswer,
  });
}

export function useSendMyMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api.post("me/messages", { body }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: MY_MESSAGES_KEY }),
  });
}

// --- the carer's side -----------------------------------------------------------------

export const subjectMessagesKey = (subjectId: string) =>
  ["subject", subjectId, "messages"] as const;

export function useSubjectMessages(subjectId: string, enabled = true) {
  return useQuery({
    queryKey: subjectMessagesKey(subjectId),
    queryFn: () => api.get<SubjectMessage[]>(`subjects/${subjectId}/messages`),
    enabled,
    retry: noRetryOnAnswer,
  });
}

export function useSendSubjectMessage(subjectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api.post<SubjectMessage>(`subjects/${subjectId}/messages`, { body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: subjectMessagesKey(subjectId),
      });
      // the roster says who waits for an answer
      void queryClient.invalidateQueries({ queryKey: ["subjects"] });
    },
  });
}

const settingsKey = (workspaceId: string) =>
  ["workspace", workspaceId, "message-settings"] as const;

export function useMessageSettings(workspaceId: string, enabled = true) {
  return useQuery({
    queryKey: settingsKey(workspaceId),
    queryFn: () =>
      api.get<MessageSettings>(`workspaces/${workspaceId}/message-settings`),
    enabled,
    retry: noRetryOnAnswer,
  });
}

export function useSaveMessageSettings(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: MessageSettings) =>
      api.put<MessageSettings>(
        `workspaces/${workspaceId}/message-settings`,
        settings
      ),
    onSuccess: (saved) =>
      queryClient.setQueryData(settingsKey(workspaceId), saved),
  });
}
