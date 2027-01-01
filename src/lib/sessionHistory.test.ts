import { expect, test } from "vitest";
import {
  type SessionOut,
  exerciseSlug,
  localDay,
  playedDays,
  playedSlugs,
  sessionDays,
} from "./sessionHistory";

const base = {
  id: "s1",
  status: "done",
  capture: "none",
  title: "Today's session",
  recording_id: "",
  subject_id: "u1",
  protocol_id: null,
  protocol_version: null,
  seed: 1,
  n_events: 0,
  summary: {},
  started_at: "2026-12-08T10:00:00Z",
  ended_at: null,
  params: {},
} as SessionOut;

test("an exercise reference loses its version", () => {
  expect(exerciseSlug("garden-gate@1.0.0")).toBe("garden-gate");
  expect(exerciseSlug("garden-gate")).toBe("garden-gate");
});

test("the games of a session: each once, in order, malformed rows skipped", () => {
  const block_scores = [
    { exercise: "cucina@1.0.0", measure: { name: "span", value: 3 } },
    { kind: "go_no_go", exercise: null },
    null,
    { exercise: "pranzo@2.0.0" },
    { exercise: "cucina@1.0.0" },
  ] as SessionOut["block_scores"];
  expect(playedSlugs({ block_scores })).toEqual(["cucina", "pranzo"]);
  expect(playedSlugs({ block_scores: null })).toEqual([]);
});

const games = (...slugs: string[]) =>
  slugs.map((slug) => ({
    exercise: `${slug}@0.4.0`,
  })) as SessionOut["block_scores"];

/** A moment of the person's own calendar, as the API writes it. */
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();

test("a day is the person's own calendar day", () => {
  expect(localDay(at(8, 0, 5))).toBe("2026-12-08");
  expect(localDay(at(8, 23, 55))).toBe("2026-12-08");
  expect(localDay(new Date(2027, 0, 3, 9).toISOString())).toBe("2027-01-03");
  expect(localDay("not a time")).toBeNull();
});

test("days played: one entry a day, the newest first, each game once in the order first played", () => {
  const days = playedDays([
    {
      at: at(9, 18),
      slugs: ["pranzo", "cucina"],
      session: { id: "late", at: at(9, 17) },
    },
    { at: at(8, 23, 50), slugs: ["montaggio"] },
    { at: at(9, 0, 10), slugs: ["cucina"] },
    {
      at: at(9, 9),
      slugs: ["cucina", "attraversamento"],
      session: { id: "early", at: at(9, 8) },
    },
    { at: "", slugs: ["rotonda-amici"] },
  ]);
  expect(days).toEqual([
    {
      day: "2026-12-09",
      at: at(9, 0, 10),
      slugs: ["cucina", "attraversamento", "pranzo"],
      sessions: [
        { id: "early", at: at(9, 8) },
        { id: "late", at: at(9, 17) },
      ],
    },
    {
      day: "2026-12-08",
      at: at(8, 23, 50),
      slugs: ["montaggio"],
      sessions: [],
    },
  ]);
  expect(playedDays([])).toEqual([]);
});

test("a person's days: sessions left early with a game, and games played on their own", () => {
  const sessions = [
    {
      ...base,
      id: "done",
      started_at: at(10, 10),
      block_scores: games("cucina"),
    },
    // left early after one game: a day played all the same
    {
      ...base,
      id: "left",
      status: "aborted",
      started_at: at(7, 17),
      block_scores: games("pranzo"),
    },
    // opened and closed before any game: not a day played
    { ...base, id: "unplayed", status: "aborted", started_at: at(5, 9) },
    { ...base, id: "empty", started_at: at(4, 9) },
    {
      ...base,
      id: "running",
      status: "running",
      started_at: at(3, 9),
      block_scores: games("cucina"),
    },
  ] as SessionOut[];
  const rounds = [
    // the session's own rounds, kept too: the game is still named once
    { slug: "cucina", at: at(10, 10, 4) },
    { slug: "cucina", at: at(10, 10, 9) },
    // a game played on its own, on a day without a session
    { slug: "montaggio", at: at(6, 11) },
    // and one late in the evening of a day with a session
    { slug: "attraversamento", at: at(7, 23, 40) },
  ];
  expect(
    sessionDays(sessions, rounds).map((d) => [
      d.day,
      d.slugs,
      d.sessions.map((x) => x.id),
    ])
  ).toEqual([
    ["2026-12-10", ["cucina"], ["done"]],
    ["2026-12-07", ["pranzo", "attraversamento"], ["left"]],
    ["2026-12-06", ["montaggio"], []],
  ]);
  // without the rounds (they could not be read) the sessions alone are days
  expect(sessionDays(sessions, []).map((d) => d.day)).toEqual([
    "2026-12-10",
    "2026-12-07",
  ]);
});

test("a session belongs to the day it ended on, and is named by when it began", () => {
  const past = {
    ...base,
    id: "midnight",
    started_at: at(11, 23, 55),
    ended_at: at(12, 0, 5),
    block_scores: games("cucina"),
  } as SessionOut;
  expect(sessionDays([past], [])).toEqual([
    {
      day: "2026-12-12",
      at: at(12, 0, 5),
      slugs: ["cucina"],
      sessions: [{ id: "midnight", at: at(11, 23, 55) }],
    },
  ]);
});

test("a session with no game is a day only where there is a result to open", () => {
  const bare = { ...base, id: "bare" } as SessionOut;
  expect(sessionDays([bare], [])).toEqual([]);
  expect(sessionDays([bare], [], () => true)).toHaveLength(1);
});
