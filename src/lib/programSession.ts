/**
 * Today's session of a program, started in one tap and run without a headband (backend
 * V5-0007, plan V5 M1).
 *
 * `POST /me/program/today/start` opens a session whose capture is `none`: no recording,
 * no upload, no device. The server builds it from the day's slots and answers with the
 * plan to run **as given**: one `exercise` step per available slot, each with the level
 * it starts at in its config (the carer's target, else where the person left off). The
 * tree is never resolved here, and no plan is posted back (another plan answers 409
 * `plan_fixed`). Because the level is in the config, the exercise block keeps none
 * itself; `finish` keeps, for the person, the level each step's summary ended on.
 *
 * Shapes mirror backend `ProgramSessionOut` (`app/routers/programs.py`); they live here
 * until `api-types.ts` is regenerated with them.
 */
import { ApiRequestError, api } from "@/lib/api";
import { isTierRequired } from "@/lib/entitlements";
import { localized } from "@/lib/exercises/catalogue";
import type { ProgramSlot } from "@/lib/programs";
import { exerciseConfigSchema, exerciseRef } from "@/lib/protocol/blocks";
import type {
  ProtocolDefinition,
  ProtocolStep,
  TaskResult,
} from "@/lib/protocol/types";

/** What the start answers, as far as the run reads it. */
export interface ProgramSessionStart {
  id: string;
  /** `none` for a program session: anything else is not ours to run here. */
  capture: "upload" | "stream" | "none";
  recording_id: string | null;
  seed: number;
  /** The plan to run as given; null only from a server that predates V5-0007. */
  resolved_plan: Record<string, unknown> | null;
  /** The day's slots, the ones not published yet included (`available: false`). */
  today: { index: number; minutes: number; slots: ProgramSlot[] };
  /** True when this week's rhythm was already complete: one more, never asked for. */
  extra: boolean;
}

/** Start today's session of the caller's program. Every tap opens a new session. */
export function startTodaySession(): Promise<ProgramSessionStart> {
  return api.post<ProgramSessionStart>("me/program/today/start");
}

/**
 * Why a start did not give a session to play:
 * - `tier`: Free, with no carer's program (403 `tier_required`): what Pro adds;
 * - `no_session`: the path asks for nothing now (409 `no_session_today`: before the
 *   first day, between boosters, after the last);
 * - `not_ready`: none of the day's exercises is published yet (409 `nothing_to_play`);
 * - `waiting`: the carer's side is not complete (404 `no_program`, 409
 *   `consent_not_attested`): nothing the person can do but ask;
 * - `unplayable`: the server opened a session this app cannot run (its plan is missing
 *   or not exercises only). Asking again would open another just like it, so there is
 *   nothing to retry: only the way home, and an exercise to play freely;
 * - `failed`: anything else (no connection, a server error): worth trying again.
 */
export type StartRefusal =
  "tier" | "no_session" | "not_ready" | "waiting" | "unplayable" | "failed";

const REFUSALS: Record<string, StartRefusal> = {
  no_session_today: "no_session",
  nothing_to_play: "not_ready",
  no_program: "waiting",
  consent_not_attested: "waiting",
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

function isStep(raw: unknown): raw is ProtocolStep {
  if (typeof raw !== "object" || raw === null) return false;
  const step = raw as Record<string, unknown>;
  const config = step.config as Record<string, unknown> | null | undefined;
  return (
    typeof step.id === "string" &&
    step.id !== "" &&
    step.kind === "exercise" &&
    typeof step.label === "string" &&
    // the block reads `round_s` as given: a default filled in here would not reach it
    typeof config?.round_s === "number" &&
    exerciseConfigSchema.safeParse(config).success
  );
}

/**
 * The plan of a started session, checked and returned as given (the same object, not a
 * copy): at least one step, every step an exercise the block can mount. Null for a
 * session with a capture, without a plan, or with any other kind of step: this runner
 * shows exercises on the calm path and nothing else.
 */
export function sessionPlan(
  started: Pick<ProgramSessionStart, "capture" | "resolved_plan">
): ProtocolDefinition | null {
  const plan = started.resolved_plan;
  if (started.capture !== "none" || plan === null) return null;
  const steps = plan.steps;
  if (
    typeof plan.id !== "string" ||
    typeof plan.version !== "number" ||
    !Array.isArray(steps) ||
    steps.length === 0 ||
    !steps.every(isStep)
  )
    return null;
  return plan as unknown as ProtocolDefinition;
}

/**
 * Each step's name in the reader's language: the title of the slot it came from, else
 * the plan's own label (the exercise's English title).
 */
export function stepNames(
  plan: ProtocolDefinition,
  slots: readonly ProgramSlot[],
  locale: string
): string[] {
  return plan.steps.map((step) => {
    const { slug } = exerciseRef(
      (step.config as { exercise: string }).exercise
    );
    const slot = slots.find((s) => s.exercise === slug && s.available);
    return localized(slot?.title, locale) || step.label || slug;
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
