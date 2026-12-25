import { expect, test } from "vitest";
import {
  type PersonRow,
  activeStrip,
  matches,
  notStarted,
  peopleSummary,
  personLabel,
  sessionWeeks,
  sorted,
  storyPoint,
} from "./people";

const NOW = new Date(2026, 11, 25, 12);
const ago = (days: number) => new Date(+NOW - days * 86_400_000).toISOString();

function person(more: Partial<PersonRow> = {}): PersonRow {
  return {
    user_id: "u",
    email: "ada@example.com",
    name: null,
    status: "active",
    tier: "free",
    clinic: null,
    member_since: ago(90),
    last_active_at: ago(0),
    sessions_done: 3,
    sessions_28d: 1,
    active_days: [],
    rounds: 9,
    games_played: 2,
    recordings: 0,
    eeg_minutes: 0,
    landscape: null,
    open: true,
    ...more,
  };
}
const NEW = { sessions_done: 0, rounds: 0, recordings: 0 };

test("this week, quiet for two weeks, not started: each a date or a count", () => {
  const is = (p: PersonRow) =>
    (["week", "quiet", "notStarted", "landscape"] as const).filter((f) =>
      matches(p, f, NOW)
    );
  expect(is(person())).toEqual(["week"]);
  expect(is(person({ last_active_at: ago(6) }))).toEqual(["week"]);
  // between the two: in neither
  expect(is(person({ last_active_at: ago(7) }))).toEqual([]);
  expect(is(person({ last_active_at: ago(13) }))).toEqual([]);
  expect(is(person({ last_active_at: ago(14) }))).toEqual(["quiet"]);
  // whoever has not started is not also called quiet
  expect(is(person({ ...NEW, last_active_at: null }))).toEqual(["notStarted"]);
  expect(notStarted(person({ ...NEW, rounds: 1 }))).toBe(false);
  const landscape = { built_at: ago(1), n_recordings: 2, epoch: 1 };
  expect(is(person({ landscape }))).toEqual(["week", "landscape"]);
  expect(matches(person(NEW), "all", NOW)).toBe(true);
});

test("the figures above the list", () => {
  const landscape = { built_at: ago(1), n_recordings: 2, epoch: 1 };
  expect(
    peopleSummary(
      [
        person({ landscape }),
        person({ last_active_at: ago(20) }),
        person({ last_active_at: ago(28) }),
        person({ last_active_at: null }),
      ],
      NOW
    )
  ).toEqual({ week: 1, month: 2, landscape: 1 });
});

test("the order: latest or most first, no date last, ties by email", () => {
  const rows = [
    person({ email: "c", last_active_at: null, member_since: ago(1) }),
    person({ email: "b", last_active_at: ago(3), sessions_done: 9 }),
    person({ email: "a", last_active_at: ago(1), member_since: ago(50) }),
    person({ email: "d", last_active_at: null, member_since: ago(2) }),
  ];
  const order = (by: Parameters<typeof sorted>[1]) =>
    sorted(rows, by)
      .map((p) => p.email)
      .join("");
  expect(order("active")).toBe("abcd");
  expect(order("sessions")).toBe("bacd");
  expect(order("joined")).toBe("cdab");
});

test("the strip is the 28 days up to today, and loses no day of the backend's", () => {
  const strip = activeStrip(["2026-12-25", "2026-11-28", "2026-11-27"], NOW);
  expect(strip).toHaveLength(28);
  expect(strip[0]).toEqual({ day: "2026-11-28", active: true });
  expect(strip.at(-1)).toEqual({ day: "2026-12-25", active: true });
  expect(strip.filter((d) => d.active)).toHaveLength(2);
  // the server is already on the 26th
  expect(activeStrip(["2026-12-26"], NOW).at(-1)).toEqual({
    day: "2026-12-26",
    active: true,
  });
});

test("the page of the story comes from the finished sessions, in the teller's words", () => {
  const program = {
    week: 2,
    weeks_total: 52,
    stage: "core",
    due_this_week: 3,
    done_this_week: 1,
    adherence: 1,
  };
  const at = (more: Partial<PersonRow>) => storyPoint(person(more), "en", NOW);
  // nothing to tell it from, or no story at all
  expect(at({ program })).toBeNull();
  expect(at({ program: null, finished: [] })).toBeNull();
  // on a program and at the start
  expect(at({ program, finished: [] })?.progress.here).toMatchObject({
    notebook: 1,
    pageInNotebook: 1,
  });
  const told = at({
    program,
    companion: "maria",
    // one page a day: the second session of a day turns none
    finished: [ago(8), ago(6), ago(6)],
  })!;
  expect(told.progress.pagesTurned).toBe(2);
  expect(told.progress.here.pageInNotebook).toBe(3);
  expect(told.story.companion).toBe("maria");
  // a program that ended keeps the story walked
  expect(at({ finished: [ago(8)] })?.progress.pagesTurned).toBe(1);
});

test("the sessions by week: finished, left before the end, none lost at the edges", () => {
  const weeks = sessionWeeks({
    until: NOW.toISOString(),
    weeks: 2,
    sessions: [
      { started_at: ago(20), status: "done" }, // before the period
      { started_at: ago(13), status: "done" },
      { started_at: ago(3), status: "aborted" },
      { started_at: ago(0), status: "done" },
      { started_at: ago(0), status: "running" },
    ],
  });
  expect(weeks.map(({ done, left }) => [done, left])).toEqual([
    [1, 0],
    [1, 1],
  ]);
  expect(weeks[1].from.slice(0, 10)).toBe("2026-12-19");
});

test("a name, or the email while there is none", () => {
  expect(personLabel(person())).toBe("ada@example.com");
  expect(personLabel(person({ name: " Ada " }))).toBe("Ada");
});
