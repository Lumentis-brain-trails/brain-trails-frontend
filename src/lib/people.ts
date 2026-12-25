/**
 * Everybody who signed up, as an admin follows them (backend flag `people_overview`):
 * who plays, how far each person is and whether they have a map. Read-only: nothing here
 * writes to anybody or changes a plan.
 *
 * The backend answers with counts and dates; this module has the figures above the list,
 * the filters, the order and the place in the story. Somebody quiet is described by a
 * date, never by a judgement. A clinic's patient (`open: false`) is counted like anybody
 * else, and what they did is their clinic's to read.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, ApiRequestError } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useFeature } from "@/lib/features";
import { daysSince } from "@/lib/roster";
import { deviceTimeZone } from "@/lib/story";
import { type Story, type StoryProgress, progressOf, storyFor } from "@/story";

type Schemas = components["schemas"];

/** One person's own page: the row, their program and what their story counts from. */
export type Person = Schemas["PersonOut"];

/**
 * A line of the list. The backend's rows do not say how far somebody is in the story or
 * the program (only `Person` does); the list has that column as soon as they do.
 */
export type PersonRow = Schemas["PersonRow"] &
  Partial<Pick<Person, "program" | "finished" | "companion">>;

export type People = Omit<Schemas["PeopleOut"], "people"> & {
  people: PersonRow[];
};

/** The most rows the backend gives at once: beyond them, one searches. */
export const PEOPLE_LIMIT = 500;

/** Everybody, or whom a search finds; what was on screen stays while a new one is read. */
export function usePeople(q = "") {
  const enabled = useFeature("people_overview");
  const wanted = q.trim();
  return useQuery({
    queryKey: ["admin-people", wanted],
    queryFn: () =>
      api.get<People>(
        `admin/people?limit=${PEOPLE_LIMIT}${wanted && `&q=${encodeURIComponent(wanted)}`}`
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function usePerson(userId: string) {
  const enabled = useFeature("people_overview");
  return useQuery({
    queryKey: ["admin-person", userId],
    queryFn: () => api.get<Person>(`admin/people/${userId}`),
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status < 500) && count < 1,
    enabled,
  });
}

/** What the list can be narrowed to. */
export const PEOPLE_FILTERS = [
  "all",
  "week",
  "quiet",
  "notStarted",
  "landscape",
] as const;
export type PeopleFilter = (typeof PEOPLE_FILTERS)[number];

/** Two weeks with nothing done: the same span after which a clinic's roster says so. */
const QUIET_DAYS = 14;

/** Signed up and has not played, trained or recorded yet. */
export function notStarted(
  p: Pick<PersonRow, "sessions_done" | "rounds" | "recordings">
): boolean {
  return p.sessions_done === 0 && p.rounds === 0 && p.recordings === 0;
}

/** Whether they were active in the last `days` days, today being the first of them. */
export function activeWithin(
  p: Pick<PersonRow, "last_active_at">,
  days: number,
  now?: Date
): boolean {
  return p.last_active_at !== null && daysSince(p.last_active_at, now) < days;
}

/** Whether a row belongs to a filter. Who has not started is not also called quiet. */
export function matches(
  p: PersonRow,
  filter: PeopleFilter,
  now?: Date
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "week":
      return activeWithin(p, 7, now);
    case "quiet":
      return !notStarted(p) && !activeWithin(p, QUIET_DAYS, now);
    case "notStarted":
      return notStarted(p);
    case "landscape":
      return p.landscape !== null;
  }
}

export const PEOPLE_ORDERS = ["active", "sessions", "joined"] as const;
export type PeopleOrder = (typeof PEOPLE_ORDERS)[number];

/** The latest or the most first; whoever has no date comes last, then by email. */
export function sorted(
  rows: readonly PersonRow[],
  order: PeopleOrder
): PersonRow[] {
  const value = (p: PersonRow): number =>
    order === "sessions"
      ? p.sessions_done
      : order === "joined"
        ? +new Date(p.member_since)
        : p.last_active_at
          ? +new Date(p.last_active_at)
          : -Infinity;
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return x === y ? a.email.localeCompare(b.email) : y > x ? 1 : -1;
  });
}

/** The figures above the list. */
export function peopleSummary(rows: readonly PersonRow[], now?: Date) {
  return {
    week: rows.filter((p) => activeWithin(p, 7, now)).length,
    month: rows.filter((p) => activeWithin(p, 28, now)).length,
    landscape: rows.filter((p) => p.landscape !== null).length,
  };
}

const DAY_MS = 86_400_000;

/**
 * The 28 days up to today, oldest first, and whether the person was active on each. The
 * backend names the days; where its day is already the reader's tomorrow, the strip ends
 * on it, so that nothing somebody did falls off its end.
 */
export function activeStrip(
  days: readonly string[],
  now: Date = new Date()
): { day: string; active: boolean }[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const last = Math.max(today, ...days.map((d) => Date.parse(d)));
  const on = new Set(days);
  return Array.from({ length: 28 }, (_, i) => {
    const day = new Date(last - (27 - i) * DAY_MS).toISOString().slice(0, 10);
    return { day, active: on.has(day) };
  });
}

/**
 * The page of the story a person stands at, by the rules their own screens follow
 * (`progressOf`), told by whoever they chose. Null where there is no story: no program
 * and no program session ever finished, or an answer that does not say (the list's).
 *
 * The days are counted in the reader's time zone, the person's not being known here: a
 * session around midnight can put the page one off from what they see.
 */
export function storyPoint(
  p: Pick<PersonRow, "program" | "finished" | "companion">,
  locale: string,
  now: Date = new Date()
): { story: Story; progress: StoryProgress } | null {
  if (!p.finished || (!p.program && p.finished.length === 0)) return null;
  const story = storyFor(p.companion ?? "frank", locale);
  return {
    story,
    progress: progressOf(story, {
      finished: p.finished,
      timeZone: deviceTimeZone(),
      now,
    }),
  };
}

/** Somebody's name, or their email while they have not given one. */
export const personLabel = (p: Pick<PersonRow, "name" | "email">): string =>
  p.name?.trim() || p.email;

/**
 * The sessions of a timeline by week, oldest first, for the weeks the period covers:
 * how many were finished and how many were left before their end. Weeks are counted back
 * from the period's last day, so the last one is always a whole week.
 */
export function sessionWeeks(timeline: {
  until: string;
  weeks: number;
  sessions: readonly { started_at: string; status: string }[];
}): { from: string; done: number; left: number }[] {
  const end = +new Date(timeline.until);
  const out = Array.from({ length: timeline.weeks }, (_, i) => ({
    from: new Date(
      end - (timeline.weeks - i) * 7 * DAY_MS + DAY_MS
    ).toISOString(),
    done: 0,
    left: 0,
  }));
  for (const s of timeline.sessions) {
    const back = Math.floor((end - +new Date(s.started_at)) / (7 * DAY_MS));
    const week = out[timeline.weeks - 1 - Math.max(0, back)];
    if (!week) continue;
    if (s.status === "done") week.done += 1;
    else if (s.status === "aborted") week.left += 1;
  }
  return out;
}
