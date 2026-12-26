import { expect, test } from "vitest";
import type { ExerciseRound } from "@/lib/exercises/rounds";
import type { ExerciseCard } from "@/lib/exercises/catalogue";
import type { MyProgram } from "@/lib/programs";
import { CARDS, PROGRAM } from "@/test/person";
import { bandOffer, latestMessage, programToday, trailToday } from "./today";

const NOW = new Date(2026, 11, 9, 10);
const program = (over: Partial<Record<keyof MyProgram, unknown>> = {}) =>
  ({ ...PROGRAM, ...over }) as unknown as MyProgram;
const round = (slug: string, at: Date): ExerciseRound =>
  ({ slug, id: slug + +at, level: 1, stars: 3, at: at.toISOString() }) as never;
const cards = CARDS as unknown as ExerciseCard[];

test("with a program: its session, its games, its week as the one goal", () => {
  const today = programToday(program(), NOW);
  expect(today).toMatchObject({
    kind: "session",
    minutes: 9,
    goal: { of: "sessions", done: 1, total: 3 },
  });
  expect(
    today.kind === "session" && today.slots.map((s) => s.exercise)
  ).toEqual(["attraversamento", "cucina"]);
});

test("a session interrupted today goes on from the first game not played", () => {
  const whole = programToday(program(), NOW);
  expect(whole).toMatchObject({ resumed: false });
  const slugs =
    whole.kind === "session" ? whole.slots.map((s) => s.exercise) : [];
  expect(programToday(program(), NOW, slugs.slice(0, 1))).toMatchObject({
    resumed: true,
    states: ["done", "next"],
    minutes: 5,
  });
  // nothing left to play: the session is another by now, and is whole
  expect(programToday(program(), NOW, slugs)).toMatchObject({
    resumed: false,
    states: ["next", "ready"],
    minutes: 9,
  });
});

test("a day already done, and a week done, ask for nothing more", () => {
  expect(programToday(program({ trained_today: true }), NOW)).toMatchObject({
    kind: "done",
    more: true,
  });
  expect(
    programToday(
      program({
        today: null,
        week_complete: true,
        rhythm: { due: 3, done: 3, days: [] },
      }),
      NOW
    )
  ).toMatchObject({ kind: "week_done", goal: { done: 3, total: 3 } });
});

test("the headband goes with one more session too, on a day or a week already done", () => {
  const done = { trained_today: true };
  const week = { today: null, week_complete: true };
  for (const over of [done, week]) {
    expect(
      programToday(program({ ...over, headband: null }), NOW)
    ).toMatchObject({
      band: "offered",
    });
    expect(
      programToday(program({ ...over, headband: "tier_required" }), NOW)
    ).toMatchObject({ band: null });
  }
});

test("the day before the start says when; between two periods it is a rest", () => {
  expect(
    programToday(
      program({ today: null, stage: "upcoming", starts_on: "2026-12-10" }),
      NOW
    )
  ).toEqual({ kind: "upcoming", startsOn: "2026-12-10" });
  expect(programToday(program({ today: null, stage: "between" }), NOW)).toEqual(
    { kind: "rest" }
  );
});

test("a session with no game published yet cannot be started", () => {
  const slots = PROGRAM.today.slots.map((s) => ({ ...s, available: false }));
  expect(
    programToday(program({ today: { ...PROGRAM.today, slots } }), NOW).kind
  ).toBe("not_ready");
});

test("without a program: three games of the trail, and the week in days", () => {
  const first = trailToday(cards, [], NOW);
  expect(first.games).toHaveLength(3);
  expect(first.next?.slug).toBe(first.games[0].slug);
  expect(first.goal).toEqual({ of: "days", done: 0, total: 4 });

  const played = first.games.map((g) => round(g.slug, NOW));
  const over = trailToday(cards, played, NOW);
  expect(over.next).toBeNull();
  expect(over.goal.done).toBe(1);
});

test("the headband is offered, or something can be done about it, or it is not said", () => {
  expect(bandOffer(null)).toBe("offered");
  expect(bandOffer("profile_required")).toBe("profile_required");
  expect(bandOffer("acceptance_required")).toBe("acceptance_required");
  for (const bar of ["tier_required", "headband_stopped", undefined] as const)
    expect(bandOffer(bar as never)).toBeNull();
});

test("a carer's message is on Today while it is news", () => {
  const at = (day: number) => new Date(2026, 11, day).toISOString();
  const said = (created_at: string) => ({ created_at }) as never;
  expect(latestMessage([said(at(5)), said(at(8))], NOW)).toEqual({
    created_at: at(8),
  });
  expect(latestMessage([said(at(1))], NOW)).toBeNull();
  expect(latestMessage([], NOW)).toBeNull();
});
