/**
 * A person's own sessions as their history (backend `GET /sessions?mine=true`, V5-0004
 * amendment of 2026-12-09): history is Pro's, recordings are Premium's, so the list is
 * of sessions - when, and which games - and never opens a recording.
 *
 * Below Pro the backend answers an empty list (kept, not shown), never a 403. The list
 * is keyset-paged; the page asks for the latest one.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { inWorkspace } from "@/lib/workspace";

export type SessionOut = components["schemas"]["SessionOut"];

/** How many sessions are asked for: the latest page, no more. */
export const HISTORY_LIMIT = 30;

export const MY_SESSIONS_QUERY_KEY = ["sessions", "mine"] as const;

/** The caller's latest own sessions in `workspace`; asks nothing while disabled. */
export function useMySessions(
  workspace: { id: string } | undefined,
  enabled = true
) {
  return useQuery({
    queryKey: [...MY_SESSIONS_QUERY_KEY, workspace?.id],
    queryFn: () =>
      api.get<SessionOut[]>(
        inWorkspace(`sessions?mine=true&limit=${HISTORY_LIMIT}`, workspace)
      ),
    enabled: enabled && workspace !== undefined,
    staleTime: 60_000,
  });
}

/** `slug@version` -> `slug`; a bare slug stays as it is. */
export function exerciseSlug(ref: string): string {
  const at = ref.indexOf("@");
  return at === -1 ? ref : ref.slice(0, at);
}

/**
 * The games of a session, in the order they ran, each once. Rows that are not an
 * exercise (a task block of a headband protocol) are left out, and so is a malformed one.
 */
export function playedSlugs(
  session: Pick<SessionOut, "block_scores">
): string[] {
  const rows: unknown[] = Array.isArray(session.block_scores)
    ? session.block_scores
    : [];
  const slugs = rows.flatMap((row) => {
    const ref = (row as { exercise?: unknown } | null)?.exercise;
    return typeof ref === "string" && ref ? [exerciseSlug(ref)] : [];
  });
  return [...new Set(slugs)];
}

/** The sessions worth showing as history: finished ones, newest first as listed. */
export function finished(sessions: SessionOut[]): SessionOut[] {
  return sessions.filter((s) => s.status === "done");
}
