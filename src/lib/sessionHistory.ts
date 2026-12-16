/**
 * A person's own sessions as their history (backend `GET /sessions?mine=true`, V5-0004
 * amendment of 2026-12-09): history is Pro's, recordings are Premium's, so Pro's home
 * lists the sessions themselves - when, which week of the program, which exercises,
 * their measure and where the level went - and never opens a recording.
 *
 * Below Pro the backend answers an empty list (kept, not shown), never a 403. The list
 * is keyset-paged (`limit`, `cursor`, `X-Next-Cursor`); home asks for the latest page.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { inWorkspace } from "@/lib/workspace";

export type SessionOut = components["schemas"]["SessionOut"];

/** How many sessions home asks for: the latest page, no more. */
export const HISTORY_LIMIT = 10;

/** One exercise block of a finished session, as `app.scores` stores it. */
export interface ExerciseScore {
  /** The exercise's slug, without the version the block ran. */
  slug: string;
  domains: string[];
  /** The manifest's measure and its value in this block (null when not computed). */
  measure: {
    name: string;
    higherIsBetter: boolean;
    value: number | null;
  } | null;
  levelStart: number | null;
  levelEnd: number | null;
}

/** Where a session sits in a program (`params.program`), when it ran one. */
export interface ProgramPlace {
  program: string;
  week: number;
  index: number;
  /** A session beyond the week's rhythm: more is never refused. */
  extra: boolean;
}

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

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/**
 * The exercise blocks of a session, in the order they ran. Rows that are not an
 * exercise (a task block of a headband protocol) are left out; a malformed row is
 * skipped rather than failing the whole list.
 */
export function exerciseScores(session: SessionOut): ExerciseScore[] {
  const rows = Array.isArray(session.block_scores) ? session.block_scores : [];
  const scores: ExerciseScore[] = [];
  for (const row of rows) {
    if (!isRecord(row) || typeof row.exercise !== "string" || !row.exercise)
      continue;
    const m = row.measure;
    scores.push({
      slug: exerciseSlug(row.exercise),
      domains: Array.isArray(row.domains)
        ? row.domains.filter((d): d is string => typeof d === "string")
        : [],
      measure:
        isRecord(m) && typeof m.name === "string"
          ? {
              name: m.name,
              higherIsBetter: m.higher_is_better !== false,
              value: num(m.value),
            }
          : null,
      levelStart: num(row.level_start),
      levelEnd: num(row.level_end),
    });
  }
  return scores;
}

/** The program a session ran in, from `params.program`; null outside a program. */
export function programPlace(session: SessionOut): ProgramPlace | null {
  const p = session.params?.program;
  if (!isRecord(p) || typeof p.program !== "string") return null;
  const week = num(p.week);
  if (week === null) return null;
  return {
    program: p.program,
    week,
    index: num(p.index) ?? 0,
    extra: p.extra === true,
  };
}

/** Where the level went in a block: up, down, the same, or unknown. */
export function levelMove(
  score: Pick<ExerciseScore, "levelStart" | "levelEnd">
): "up" | "down" | "same" | null {
  const { levelStart: from, levelEnd: to } = score;
  if (from === null || to === null) return null;
  return to > from ? "up" : to < from ? "down" : "same";
}

/** The sessions worth showing as history: finished ones, newest first as listed. */
export function finished(sessions: SessionOut[]): SessionOut[] {
  return sessions.filter((s) => s.status === "done");
}
