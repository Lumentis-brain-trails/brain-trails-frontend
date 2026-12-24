/**
 * What Today is about (plan V6, sprint 3): one thing to do, one goal for the week.
 *
 * With a program the day is the program's session and the week is its rhythm; the
 * trail's own three games are never shown beside them as a second goal (gap L3).
 * Without one the day is the trail's games and the week is its four days
 * (`lib/exercises/trail.ts`). Everything here is read, nothing is started.
 */
import type { ExerciseCard } from "@/lib/exercises/catalogue";
import type { ExerciseRound } from "@/lib/exercises/rounds";
import {
  WEEK_DAYS,
  todayPlan,
  trailOrder,
  weekOf,
} from "@/lib/exercises/trail";
import {
  type HeadbandBar,
  type MyProgram,
  type ProgramSlot,
  sessionOffer,
  trainedToday,
} from "@/lib/programs";

/** The week's one goal. `days` counts days played, `sessions` a program's sessions. */
export interface Goal {
  of: "days" | "sessions";
  done: number;
  total: number;
}

export type Today =
  /** The program's session is there to start. `band`: what the headband waits for. */
  | {
      kind: "session";
      slots: ProgramSlot[];
      minutes: number;
      band: BandOffer;
      goal: Goal;
    }
  /** Today is done; another session may be played, never asked for. */
  | { kind: "done"; more: boolean; goal: Goal }
  /** The week is complete; the same. */
  | { kind: "week_done"; more: boolean; goal: Goal }
  /** The path starts on a day still to come. */
  | { kind: "upcoming"; startsOn: string }
  /** The path asks for nothing now. */
  | { kind: "rest" }
  /** There is a session, and none of its games is published yet. */
  | { kind: "not_ready" };

/**
 * The headband beside the session: `offered` as a second, quieter choice; one of the two
 * things the person can do about it; or nothing said at all.
 */
export type BandOffer =
  "offered" | "profile_required" | "acceptance_required" | null;

export function bandOffer(bar: HeadbandBar | null | undefined): BandOffer {
  if (bar === null) return "offered";
  return bar === "profile_required" || bar === "acceptance_required"
    ? bar
    : null;
}

/** The day of a person with a program. */
export function programToday(program: MyProgram, now: Date): Today {
  const goal: Goal = {
    of: "sessions",
    done: program.rhythm.done,
    total: program.rhythm.due,
  };
  const offer = sessionOffer(program);
  if (offer.kind === "session" && !trainedToday(program, now))
    return {
      kind: "session",
      slots: offer.slots,
      minutes: offer.minutes,
      band: bandOffer(program.headband),
      goal,
    };
  if (offer.kind === "session") return { kind: "done", more: true, goal };
  if (offer.kind === "extra") return { kind: "week_done", more: true, goal };
  if (offer.kind === "not_ready") return { kind: "not_ready" };
  if (program.stage === "upcoming")
    return { kind: "upcoming", startsOn: program.starts_on };
  return { kind: "rest" };
}

/** The day of a person without a program: the trail's games, in its order. */
export interface TrailToday {
  games: ExerciseCard[];
  done: ReadonlySet<string>;
  /** The first one still to play; null when the day is done. */
  next: ExerciseCard | null;
  goal: Goal;
}

export function trailToday(
  cards: readonly ExerciseCard[],
  rounds: readonly ExerciseRound[],
  now: Date
): TrailToday {
  const stops = trailOrder(cards.filter((c) => c.base_url !== null));
  const plan = todayPlan(
    stops.map((c) => c.slug),
    rounds,
    now
  );
  const find = (slug: string) => stops.find((c) => c.slug === slug);
  return {
    games: plan.games.flatMap((slug) => find(slug) ?? []),
    done: new Set(plan.done),
    next: (plan.next && find(plan.next)) || null,
    goal: {
      of: "days",
      done: weekOf(rounds, now).days.filter((d) => d.played).length,
      total: WEEK_DAYS,
    },
  };
}

/** How long a carer's message stays on Today; after that it is in the thread. */
const NEWS_MS = 7 * 24 * 3600 * 1000;

/** The most recent message of the carers, while it is news. */
export function latestMessage(
  messages: MyProgram["messages"],
  now: Date
): MyProgram["messages"][number] | null {
  const at = (m: { created_at: string }) => +new Date(m.created_at);
  const last = [...messages].sort((a, b) => at(b) - at(a))[0];
  return last && +now - at(last) < NEWS_MS ? last : null;
}

/** The games played today, in the reader's calendar. */
export function playedToday(
  rounds: readonly ExerciseRound[],
  now: Date
): ReadonlySet<string> {
  const day = now.toDateString();
  return new Set(
    rounds
      .filter((r) => new Date(r.at).toDateString() === day)
      .map((r) => r.slug)
  );
}
