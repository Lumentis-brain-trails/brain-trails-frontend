/**
 * A person's program (backend V5-0006): today's session, this week's rhythm, the path.
 *
 * Programs are for Pro and for a clinic's patients (decision of 2026-12-07): a carer's
 * enrolment whatever the person's tier, else the default plan for Pro, which the first
 * `GET /me/program` enrols them in. Free gets 403 `tier_required`; a clinic's client
 * whose carer has not enrolled them yet gets 404 `no_program`.
 *
 * Shapes mirror backend `MyProgramOut` (`app/routers/programs.py`); they live here until
 * `api-types.ts` is regenerated with them.
 */
import { useQuery } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import { atLeast, isTierRequired, useEntitlements } from "@/lib/entitlements";
import type { MyEntitlements } from "@/lib/entitlements";
import { useAppConfig } from "@/lib/features";
import { useOutboxDelivery } from "@/lib/sessionOutbox";

/** One exercise of today's session, resolved for the player. */
export interface ProgramSlot {
  exercise: string;
  role: string;
  minutes: number;
  /** False while the exercise has no published version: the session plays the rest. */
  available: boolean;
  version: string | null;
  title: Record<string, string> | null;
  level: number | null;
  /**
   * `target`: the carer chose where it starts; `staircase`: where the person left off;
   * `fixed`: the measurement round of a session with the headband.
   */
  level_source: "target" | "staircase" | "fixed" | null;
  /**
   * How the level stands against the one this game started at the last time a session
   * played it: `up`, `down`, or null for the same. Absent from an older backend.
   */
  moved?: "up" | "down" | null;
}

export interface ProgramWeek {
  week: number;
  stage: string;
  starts_on: string;
  due: number;
  done: number;
}

/** Why the headband is not offered: the person can do something about the middle two. */
export type HeadbandBar =
  | "tier_required"
  | "profile_required"
  | "acceptance_required"
  | "headband_stopped";

export interface ProgramTargets {
  sessions_per_week?: number | null;
  /** Exercise slug -> the level the carer chose. */
  levels?: Record<string, number>;
  checkin_domain?: string | null;
  updated_at?: string | null;
}

export interface MyProgram {
  enrolment_id: string;
  program: string;
  program_title: Record<string, string>;
  source: string;
  starts_on: string;
  /** `upcoming`, `core`, `between`, `booster`... as the path names it. */
  stage: string;
  week: number;
  weeks_total: number;
  rhythm: { due: number; done: number; days: string[] };
  week_complete: boolean;
  /** Weeks with at least one session: it only grows. */
  weeks_trained: number;
  sessions_done: number;
  last_session_on: string | null;
  /**
   * Whether a session was finished today, by the server's own calendar (the time zone
   * `last_session_on` is in). Absent from a backend older than the field.
   */
  trained_today?: boolean;
  next_booster_week: number | null;
  path: ProgramWeek[];
  /** The clinic's name when a carer enrolled the person, else null. */
  organisation: string | null;
  /**
   * Whether today's session may be done with the headband (plan V6, sprint 4): null when
   * it may, else what stands in the way. Absent from an older backend: not offered.
   */
  headband?: HeadbandBar | null;
  /** What the carer asks for; empty without a carer. */
  targets?: ProgramTargets;
  /** Null once this week's rhythm is complete (more is never refused, only not asked). */
  today: { index: number; minutes: number; slots: ProgramSlot[] } | null;
  messages: {
    id: string;
    organisation: string;
    body: string;
    created_at: string;
  }[];
}

export const PROGRAM_QUERY_KEY = ["me", "program"] as const;

/**
 * The caller's program; errors are the caller's to read (403, 404 are answers here).
 *
 * A session's ending still held on this device (`sessionOutbox`) is sent first: the
 * program is read once that attempt is over, so it already counts the session.
 */
export function useMyProgram(enabled = true) {
  const delivered = useOutboxDelivery(enabled);
  return useQuery({
    queryKey: PROGRAM_QUERY_KEY,
    queryFn: () => api.get<MyProgram>("me/program"),
    staleTime: 60_000,
    enabled: enabled && delivered,
    // a 403 or 404 is the answer (Free, not enrolled yet): asking again changes nothing
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status < 500) && count < 2,
  });
}

/** Whether an error is a clinic's client waiting for their carer to enrol them. */
export function isNoProgram(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 404 &&
    error.error.code === "no_program"
  );
}

/**
 * Whether the Free and Pro screens are on: the flags `exercises`, `entitlements` and
 * `programs` together. With any of them off every screen stays as it was before V5.
 * Null while the flags are being asked, so a page can wait instead of asking for what
 * a Free person must never see; a failed `GET /config` counts as off.
 */
export function useTrainingScreens(): boolean | null {
  const config = useAppConfig();
  if (config.isPending) return null;
  const flags = config.data?.features;
  return (
    flags?.exercises === true &&
    flags?.entitlements === true &&
    flags?.programs === true
  );
}

/**
 * Which screen a person gets (plan V5 C3):
 * - `loading` while the tier or the program is being asked;
 * - `program`: Pro or above, or a clinic's patient whatever their tier: the path;
 * - `free`: Free and no carer's program: the catalogue and today's suggestion;
 * - `waiting`: a clinic's client whose carer has not enrolled them yet;
 * - `error`: something else went wrong.
 *
 * `history` says whether the person may see their own past sessions: Pro or above only.
 * Free never sees history, even a clinic's patient on Free (their sessions are kept,
 * not shown; the backend hides them too).
 */
export type TrainingView =
  | { kind: "loading" }
  | {
      kind: "program";
      program: MyProgram;
      entitlements: MyEntitlements;
      history: boolean;
    }
  | { kind: "free"; entitlements: MyEntitlements }
  | { kind: "waiting"; entitlements: MyEntitlements; history: boolean }
  | { kind: "error"; error: unknown };

/** The view for the signed-in person; asks nothing while `enabled` is false. */
export function useTrainingView(enabled: boolean): TrainingView {
  const entitlements = useEntitlements(enabled);
  const program = useMyProgram(enabled);
  return trainingView(entitlements, program);
}

/** `useTrainingView`'s decision, pure for the tests. */
export function trainingView(
  entitlements: { data?: MyEntitlements; error: unknown; isError: boolean },
  program: { data?: MyProgram; error: unknown; isError: boolean }
): TrainingView {
  // what is known stands when asking again failed (no connection): only a first ask
  // that failed is an error
  if (entitlements.isError && !entitlements.data)
    return { kind: "error", error: entitlements.error };
  if (!entitlements.data) return { kind: "loading" };
  const ent = entitlements.data;
  const history = atLeast(ent.tier, "pro");
  // The backend's latest word wins over what was shown before: a trial that ended or a
  // clinic that was left answers 403 or 404 while the old program is still in memory,
  // and the person must not go on seeing a path they no longer have.
  if (program.isError && isTierRequired(program.error))
    return { kind: "free", entitlements: ent };
  if (program.isError && isNoProgram(program.error))
    return { kind: "waiting", entitlements: ent, history };
  if (program.data)
    return {
      kind: "program",
      program: program.data,
      entitlements: ent,
      history,
    };
  if (!program.isError) return { kind: "loading" };
  return { kind: "error", error: program.error };
}

/**
 * What the program has to start right now, read from `GET /me/program` so that nothing
 * is started just to find out:
 * - `session`: today's session, with the slots that will be played (the published ones)
 *   and about how long their rounds take;
 * - `extra`: the week's rhythm is complete, so one more may be played, never asked for
 *   (which session of the rotation it is, only its start says);
 * - `not_ready`: today has a session but none of its exercises is published yet;
 * - `none`: nothing to play now (before the first day, between boosters, after the last).
 *
 * The start is the server's to refuse all the same (`startRefusal` in
 * `programSession.ts`): this only decides what the card and the first screen say.
 */
export type SessionOffer =
  | { kind: "session"; slots: ProgramSlot[]; minutes: number }
  | { kind: "extra" }
  | { kind: "not_ready" }
  | { kind: "none" };

/** The offer of a program as it stands. */
export function sessionOffer(
  program: Pick<MyProgram, "today" | "week_complete">
): SessionOffer {
  if (program.today === null)
    return { kind: program.week_complete ? "extra" : "none" };
  const slots = program.today.slots.filter((slot) => slot.available);
  if (slots.length === 0) return { kind: "not_ready" };
  const minutes = slots.reduce((total, slot) => total + slot.minutes, 0);
  return { kind: "session", slots, minutes: Math.max(1, minutes) };
}

/**
 * Whether the person already finished a session today. The backend names the week's
 * next session as "today" whatever was done today (the rotation never refuses more);
 * the path reads this to say that today is done instead of asking again.
 *
 * The server's own verdict when it gives one (`trained_today`, in the time zone its
 * days are counted in). From a backend without the field, the day of the last session
 * (`last_session_on`, `YYYY-MM-DD`) against this browser's calendar, which can be a few
 * hours off around midnight when the two time zones differ.
 */
export function trainedToday(
  program: Pick<MyProgram, "last_session_on" | "trained_today">,
  now: Date
): boolean {
  if (typeof program.trained_today === "boolean") return program.trained_today;
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return program.last_session_on === day;
}
