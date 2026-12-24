/**
 * A person's own sessions as their history (backend `GET /sessions?mine=true`, V5-0004
 * amendment of 2026-12-09): history is Pro's, recordings are Premium's, so the list is
 * of sessions - when, and which games - and never opens a recording. The page shows it
 * by day (`sessionDays`), together with the rounds kept for the person, so a game played
 * on its own and a session left early are days played too.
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
export function playedSlugs(session: { block_scores?: unknown }): string[] {
  const rows: unknown[] = Array.isArray(session.block_scores)
    ? session.block_scores
    : [];
  const slugs = rows.flatMap((row) => {
    const ref = (row as { exercise?: unknown } | null)?.exercise;
    return typeof ref === "string" && ref ? [exerciseSlug(ref)] : [];
  });
  return [...new Set(slugs)];
}

/**
 * The sessions worth showing as history, in the order listed: the ones finished, and the
 * ones the person left early after playing something. The backend scores the blocks of
 * a session that was stopped too, so its games are known; one stopped before any game
 * was played is nothing the person did, and one still running is not history yet.
 */
export function finished<S extends { status: string; block_scores?: unknown }>(
  sessions: readonly S[]
): S[] {
  return sessions.filter(
    (s) =>
      s.status === "done" ||
      (s.status === "aborted" && playedSlugs(s).length > 0)
  );
}

/** Something the person played at a moment: a session, or one round kept for them. */
export interface Played {
  /** ISO time: a session's start, a round's end. */
  at: string;
  /** The games, in the order they ran. */
  slugs: readonly string[];
  /** The session it was, when it was one. */
  session?: string;
}

/** A calendar day on which the person played. */
export interface PlayedDay {
  /** The day in the person's own calendar, `YYYY-MM-DD`. */
  day: string;
  /** Its latest moment (ISO), for the date written on screen. */
  at: string;
  /** The games played that day, each once, in the order first played. */
  slugs: string[];
  /** The sessions of the day, the latest first. */
  sessions: string[];
}

/**
 * The calendar day of a moment where the person is: their evening is not tomorrow
 * because it already is in Greenwich. Null for a time that cannot be read.
 */
export function localDay(iso: string): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/**
 * What was played, by day: one entry per local calendar day, the newest day first. A
 * game played twice in a day, or in a session and again on its own, is named once,
 * where it was first played. A moment without a readable time is left out.
 */
export function playedDays(played: readonly Played[]): PlayedDay[] {
  const timed = played
    .map((p) => ({ ...p, day: localDay(p.at), ms: Date.parse(p.at) }))
    .filter((p): p is typeof p & { day: string } => p.day !== null)
    .sort((a, b) => a.ms - b.ms);
  const days = new Map<string, PlayedDay>();
  for (const p of timed) {
    const day = days.get(p.day) ?? {
      day: p.day,
      at: p.at,
      slugs: [],
      sessions: [],
    };
    day.at = p.at;
    for (const slug of p.slugs)
      if (!day.slugs.includes(slug)) day.slugs.push(slug);
    if (p.session !== undefined) day.sessions.unshift(p.session);
    days.set(p.day, day);
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}

/**
 * A person's own days of play, from both places they are kept: their sessions
 * (`finished`: left early too, once a game was played) and the rounds kept for them, which
 * is where a game played on its own is found. The same for whoever trains alone
 * (`GET /sessions?mine=true`) and for a clinic's patient (`GET /me/sessions`): both lists
 * name the games finished in each session (`block_scores`), a stopped one included.
 */
export function sessionDays(
  sessions: readonly {
    id: string;
    status: string;
    started_at: string;
    block_scores?: unknown;
  }[],
  rounds: readonly { slug: string; at: string }[]
): PlayedDay[] {
  return playedDays([
    ...finished(sessions).map((s) => ({
      at: s.started_at,
      slugs: playedSlugs(s),
      session: s.id,
    })),
    ...rounds.map((r) => ({ at: r.at, slugs: [r.slug] })),
  ]);
}
