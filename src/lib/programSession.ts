/**
 * Today's session of a program, with or without the headband, and the monthly check
 * (backend V5-0007; plan V6, sprints 3 and 4).
 *
 * `POST /me/program/today/start` opens the session and answers with the plan to run **as
 * given**: one `exercise` step per game, each with the level it starts at in its config.
 * With the headband two short rests and a round at a fixed level come first, and the
 * answer carries the forms its files go up with. The tree is never resolved here, and no
 * plan is posted back (another plan answers 409 `plan_fixed`). Because the level is in
 * the config, the exercise block keeps none itself; `finish` keeps, for the person, the
 * level each step's summary ended on, except in a round at a fixed level.
 *
 * `POST /me/progress/check/start` opens a session of the same form, every round at its
 * fixed level, without a headband.
 */
import { ApiRequestError, api } from "@/lib/api";
import { isTierRequired } from "@/lib/entitlements";
import { type ExerciseCard, localized } from "@/lib/exercises/catalogue";
import type { ProgramSlot } from "@/lib/programs";
import {
  baselineConfigSchema,
  exerciseConfigSchema,
  exerciseRef,
} from "@/lib/protocol/blocks";
import type { StimulusSessionStart } from "@/lib/protocol/session";
import type {
  ProtocolDefinition,
  ProtocolStep,
  TaskResult,
} from "@/lib/protocol/types";

/** What the start answers, as far as the run reads it. */
export interface ProgramSessionStart {
  id: string;
  /** `upload` with the headband, `none` without: anything else is not run here. */
  capture: "upload" | "stream" | "none";
  recording_id: string | null;
  seed: number;
  /** The plan to run as given; null only from a server that predates V5-0007. */
  resolved_plan: Record<string, unknown> | null;
  /** Where the headband's files go; null without one. */
  upload?: StimulusSessionStart["upload"] | null;
  /** The day's slots, the ones not published yet included. The check has none. */
  today?: { index: number; minutes: number; slots: ProgramSlot[] };
  /** True when this week's rhythm was already complete: one more, never asked for. */
  extra?: boolean;
}

/** Start today's session of the caller's program. Every tap opens a new session. */
export function startTodaySession(
  headband = false
): Promise<ProgramSessionStart> {
  return api.post<ProgramSessionStart>("me/program/today/start", { headband });
}

/** Start the monthly check: one round per area, each at its fixed level. */
export function startCheck(): Promise<ProgramSessionStart> {
  return api.post<ProgramSessionStart>("me/progress/check/start");
}

/**
 * Why a start did not give a session to play:
 * - `tier`: Free, with no carer's program (403 `tier_required`): what Pro adds;
 * - `no_session`: the path asks for nothing now (409 `no_session_today`: before the
 *   first day, between boosters, after the last);
 * - `not_ready`: none of the day's exercises is published yet (409 `nothing_to_play`);
 * - `waiting`: the carer's side is not complete (404 `no_program`, 409
 *   `consent_not_attested`): nothing the person can do but ask;
 * - `profile`, `acceptance`: the headband waits for something the person can do (422
 *   `profile_required`, 409 `acceptance_required`);
 * - `no_band`: the headband is stopped for now (409 `headband_stopped`): the same
 *   session is there without it;
 * - `unplayable`: the server opened a session this app cannot run (its plan is missing
 *   or not exercises only). Asking again would open another just like it, so there is
 *   nothing to retry: only the way home, and an exercise to play freely;
 * - `failed`: anything else (no connection, a server error): worth trying again.
 */
export type StartRefusal =
  | "tier"
  | "no_session"
  | "not_ready"
  | "waiting"
  | "profile"
  | "acceptance"
  | "no_band"
  | "unplayable"
  | "failed";

const REFUSALS: Record<string, StartRefusal> = {
  no_session_today: "no_session",
  nothing_to_play: "not_ready",
  no_program: "waiting",
  consent_not_attested: "waiting",
  profile_required: "profile",
  acceptance_required: "acceptance",
  headband_stopped: "no_band",
};

/** Which refusal an error of the start is. */
export function startRefusal(error: unknown): StartRefusal {
  if (error instanceof UnplayableSessionError) return "unplayable";
  if (isTierRequired(error)) return "tier";
  if (error instanceof ApiRequestError)
    return REFUSALS[error.error.code] ?? "failed";
  return "failed";
}

/** A session started but not playable here: its plan is missing or not exercises only. */
export class UnplayableSessionError extends Error {
  constructor() {
    super("the session's plan cannot be run here");
  }
}

/** A rest with the headband, eyes open or closed. */
export function isRest(step: ProtocolStep): boolean {
  return step.kind === "baseline";
}

/** One round at a fixed level: no "another round", no level kept (backend L6). */
export function isMeasurement(step: ProtocolStep): boolean {
  return step.block?.condition === "measurement";
}

function isStep(raw: unknown, band: boolean): raw is ProtocolStep {
  if (typeof raw !== "object" || raw === null) return false;
  const step = raw as Record<string, unknown>;
  const config = step.config as Record<string, unknown> | null | undefined;
  if (typeof step.id !== "string" || step.id === "") return false;
  if (typeof step.label !== "string") return false;
  if (step.kind === "baseline")
    return band && baselineConfigSchema.safeParse(config).success;
  return (
    step.kind === "exercise" &&
    // the block reads `round_s` as given: a default filled in here would not reach it
    typeof config?.round_s === "number" &&
    exerciseConfigSchema.safeParse(config).success
  );
}

/**
 * The plan of a started session, checked and returned as given (the same object, not a
 * copy): at least one exercise, and rests only where a headband records. Null for a
 * session without a plan, or with any other kind of step: this runner shows games, and
 * the two rests of a session with the headband, and nothing else.
 */
export function sessionPlan(
  started: Pick<ProgramSessionStart, "capture" | "resolved_plan">
): ProtocolDefinition | null {
  const plan = started.resolved_plan;
  if (started.capture === "stream" || !plan) return null;
  const band = started.capture === "upload";
  const steps = plan.steps;
  if (
    typeof plan.id !== "string" ||
    typeof plan.version !== "number" ||
    !Array.isArray(steps) ||
    !steps.every((step) => isStep(step, band)) ||
    steps.every(isRest)
  )
    return null;
  return plan as unknown as ProtocolDefinition;
}

/** The exercise a step plays, by its slug; null for a rest. */
export function stepSlug(step: ProtocolStep): string | null {
  return isRest(step)
    ? null
    : exerciseRef((step.config as { exercise: string }).exercise).slug;
}

/**
 * Each step's name in the reader's language: the title of the slot it came from, or of
 * the exercise's card where there are no slots, else the plan's own label (the
 * exercise's English title).
 */
export function stepNames(
  plan: ProtocolDefinition,
  slots: readonly ProgramSlot[],
  locale: string,
  cards: readonly Pick<ExerciseCard, "slug" | "title">[] = []
): string[] {
  return plan.steps.map((step) => {
    const slug = stepSlug(step);
    const slot = slots.find((s) => s.exercise === slug && s.available);
    const card = cards.find((c) => c.slug === slug);
    return (
      localized(slot?.title ?? card?.title, locale) || step.label || slug || ""
    );
  });
}

/** The session's summary for `finish`: each step's own, by step id (its `level` included). */
export function sessionSummary(
  results: readonly TaskResult[]
): Record<string, Record<string, unknown>> {
  return Object.fromEntries(results.map((r) => [r.stepId, r.summary]));
}

/**
 * Whether any exercise of the run was really played to its end: it reported the level
 * it ended on. A step that could not be opened, timed out or was left reports none.
 */
export function playedSomething(results: readonly TaskResult[]): boolean {
  return results.some((r) => typeof r.summary.level === "number");
}
