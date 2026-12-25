"use client";

/**
 * Where the person is in the story, for every screen (the phone app's `docs/STORY.md`;
 * twin of its `src/lib/story.ts`).
 *
 * The story layer (`src/story`) is content and pure rules: it is given the
 * moments the person's program sessions ended and answers the page, the
 * valley, the notebook, the games that are open and the pace. This is the one
 * place that feeds it: the person's finished sessions as the backend lists
 * them (the same two doors as "Your sessions", read to their last page), the
 * device's time zone and the present moment. Nothing is stored: the same
 * sessions give the same page on every device.
 *
 * The story is for whoever has a program (Pro, Premium, a clinic's patient).
 * For a Free person, where the training screens are off, and where the
 * sessions cannot be read (an older backend), there is no story and every
 * screen stays as it was.
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useLocale } from "next-intl";

import type { Who } from "@/components/cast/shapes";
import { ApiRequestError, api } from "@/lib/api";
import { atLeast, useEntitlements } from "@/lib/entitlements";
import { useExercises } from "@/lib/exercises/catalogue";
import { type ExerciseRound, useExerciseRounds } from "@/lib/exercises/rounds";
import { useCompanion, useMe } from "@/lib/me";
import { useTrainingScreens, useTrainingView } from "@/lib/programs";
import { type Story, type StoryProgress, progressOf, storyFor } from "@/story";

/** A session that ended, as either of the backend's two lists gives it. */
export interface EndedSession {
  id: string;
  /** `done`, or `aborted` when the person left before the end. */
  status: string;
  started_at: string;
  ended_at: string | null;
  /** `Program session`, or `Monthly check` for the monthly round. */
  title?: string | null;
  /** The protocol's slug, where the list says it (`me/sessions`). */
  slug?: string | null;
  /** What started it, where the list says it (`sessions`): `program` or `check`. */
  params?: Record<string, unknown> | null;
  block_scores?: { exercise?: string | null }[] | null;
}

interface Workspace {
  id: string;
  kind: string;
}

/** The backend's largest page (`le=100` on both lists). */
const PAGE = 100;
/** A list that never ends is given up: far more pages than the story has sessions. */
const MAX_PAGES = 20;

/** A paged list read to its end, a page after the other. */
async function everyPage<T>(path: string): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const answer: { items: T[]; next: string | null } = await api.page<T>(
      cursor ? `${path}&cursor=${encodeURIComponent(cursor)}` : path
    );
    all.push(...answer.items);
    if (!answer.next) break;
    cursor = answer.next;
  }
  return all;
}

/** What the story needs of the person's sessions, and nothing else of them. */
export interface StoryPast {
  /** When each finished program session ended (ISO), in any order. */
  finished: string[];
  /** The slugs of the games played in any session that ended. */
  played: string[];
}

/** What the story reads in a list of ended sessions. */
export function storyPast(sessions: readonly EndedSession[]): StoryPast {
  return {
    finished: storyMoments(sessions),
    played: playedSlugs(sessions, []),
  };
}

/**
 * The person's sessions as the story reads them. A clinic's patient has a
 * door of their own; anybody else's are in their personal space (the same two
 * doors as `usePastSessions`, here read to the last page: the story counts
 * every session, not the latest thirty).
 *
 * Only the moments and the games are kept of the answer, so it is small
 * enough to be kept for as long as the app is open.
 */
export function useStoryPast(enabled = true) {
  const me = useMe().data;
  return useQuery({
    ...storyPastQuery(me?.is_client === true),
    enabled: enabled && me !== undefined,
  });
}

/**
 * The question itself, one for whoever asks and for whoever only listens
 * (`useStoryJoined`): a query keeps the last function any of its readers gave it, so
 * a listener must hold the real one or it would be asked again with the wrong one.
 */
function storyPastQuery(patient: boolean) {
  return {
    queryKey: ["me", "story", patient] as const,
    queryFn: async (): Promise<StoryPast> => {
      if (patient)
        return storyPast(
          await everyPage<EndedSession>(`me/sessions?limit=${PAGE}`)
        );
      const own = (await api.get<Workspace[]>("workspaces")).find(
        (w) => w.kind === "personal"
      );
      return storyPast(
        own
          ? await everyPage<EndedSession>(
              `sessions?mine=true&limit=${PAGE}&workspace=${own.id}`
            )
          : []
      );
    },
    // it changes when a session ends, and that asks again by itself (`["me"]`)
    staleTime: 5 * 60_000,
    retry: (count: number, error: Error) =>
      !(error instanceof ApiRequestError && error.status < 500) && count < 2,
  };
}

/**
 * Whether a session is one of the program's own: the monthly round counts as a
 * day of training and turns no page, and a protocol a clinic assigned is not
 * the program's. A list that says nothing of what a session was (an older
 * backend) is believed: its sessions are the program's.
 */
export function isProgramSession(session: EndedSession): boolean {
  if (session.params && "check" in session.params) return false;
  if (typeof session.slug === "string")
    return session.slug === "_program-session";
  return session.title !== "Monthly check";
}

/**
 * The moments the story counts: when each program session that was finished
 * ended. A session left before its end turns no page.
 */
export function storyMoments(sessions: readonly EndedSession[]): string[] {
  return sessions
    .filter((session) => session.status === "done" && isProgramSession(session))
    .map((session) => session.ended_at ?? session.started_at);
}

/**
 * The games the person has already played, in a session or on their own: the
 * story keeps them open whatever the page (an unlock never takes away, and a
 * game the program played counts as opened from then on).
 */
export function playedSlugs(
  sessions: readonly EndedSession[],
  rounds: readonly Pick<ExerciseRound, "slug">[]
): string[] {
  const played = new Set<string>(rounds.map((round) => round.slug));
  for (const session of sessions)
    for (const score of session.block_scores ?? []) {
      const slug = score.exercise?.split("@")[0];
      if (slug) played.add(slug);
    }
  return [...played];
}

/** The device's time zone as `Intl` names it; UTC where it cannot be told. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * The present, as the story reads it. Read when the app starts, when it comes
 * back to the front and whenever the sessions are read again: a page turned,
 * or a night gone by with the app put away, is seen without anything being
 * asked on a timer. A number kept outside the screens, so that drawing one
 * twice gives the same answer twice.
 */
const clock = { at: 0, listeners: new Set<() => void>() };

function readClock(): void {
  clock.at = Date.now();
  for (const listener of clock.listeners) listener();
}

if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) readClock();
  });

/** The moment the story last read the clock at; read now by whoever asks first. */
function clockAt(): number {
  if (clock.at === 0) clock.at = Date.now();
  return clock.at;
}

function useStoryClock(): number {
  return useSyncExternalStore(
    (listener) => {
      clock.listeners.add(listener);
      return () => clock.listeners.delete(listener);
    },
    clockAt,
    clockAt
  );
}

/** The clock not read yet, as when the app starts (tests: one app per test). */
export function resetStoryClockForTests(): void {
  clock.at = 0;
}

export type StoryView =
  /** Not known yet: a screen waits instead of showing one page and then another. */
  | { kind: "loading" }
  /**
   * No story here. `free`: the person has no program, and may be told quietly
   * that the story comes with one. `closed`: the training screens are off, the
   * clinic has not given a program yet, or the sessions cannot be read.
   */
  | { kind: "none"; why: "free" | "closed" }
  | {
      kind: "story";
      story: Story;
      progress: StoryProgress;
      /** Whose story it is: who walks, and who tells it. */
      teller: Who;
      /** The moment `progress` was worked out at. */
      now: Date;
    };

/**
 * Where the signed-in person is in the story they follow. One hook for every
 * screen: they all read the same sessions (one query), so they all agree.
 */
export function useStory(): StoryView {
  const screens = useTrainingScreens();
  const me = useMe();
  const plan = useEntitlements(screens === true);
  // Who may have a program: only they ask for it from here. A refusal is Free's answer,
  // and each new asker of a refused query asks it again (`Today.tsx`, "the bell").
  const may =
    me.data?.is_client === true ||
    (plan.data !== undefined && atLeast(plan.data.tier, "pro"));
  const view = useTrainingView(screens === true && may);
  const on = screens === true && view.kind === "program";
  const past = useStoryPast(on);
  const cards = useExercises(on).data;
  const rounds = useExerciseRounds(on).data;
  const companion = useCompanion();
  const locale = useLocale();
  const story = useMemo(() => storyFor(companion, locale), [companion, locale]);
  const known = past.data;
  const slots = view.kind === "program" ? view.program.today?.slots : undefined;
  const asked = useMemo(
    () => (slots ?? []).map((slot) => slot.exercise),
    [slots]
  );
  // the present is read again whenever the sessions are: a page turned is seen at once
  const read = past.dataUpdatedAt;
  useEffect(() => {
    if (read > clockAt()) readClock();
  }, [read]);
  const at = useStoryClock();
  const progress = useMemo(() => {
    if (!known) return null;
    const now = new Date(Math.max(at, read));
    // what the day asks for is never closed in the list of games beside it: a program
    // that does not follow the pages (a clinic's) may ask for a game before its page
    const played = new Set([
      ...known.played,
      ...(rounds ?? []).map((r) => r.slug),
      ...asked,
    ]);
    return {
      now,
      progress: progressOf(story, {
        finished: known.finished,
        timeZone: deviceTimeZone(),
        now,
        catalogue: (cards ?? []).map((card) => card.slug),
        played: [...played],
      }),
    };
  }, [story, known, at, read, cards, rounds, asked]);

  if (screens === null) return { kind: "loading" };
  // off, or an account or a plan that could never be read: no story, and nobody waits
  // for one. What is known stands when asking again failed, as in `trainingView`.
  if (!screens || (me.isError && !me.data) || (plan.isError && !plan.data))
    return { kind: "none", why: "closed" };
  if (!me.data || !plan.data) return { kind: "loading" };
  if (!may && view.kind !== "program") return { kind: "none", why: "free" };
  if (view.kind === "loading") return { kind: "loading" };
  if (view.kind === "free") return { kind: "none", why: "free" };
  if (view.kind !== "program") return { kind: "none", why: "closed" };
  if (!progress)
    // sessions that cannot be read: the path as it was, and no word about it
    return past.isError ? { kind: "none", why: "closed" } : { kind: "loading" };
  return {
    kind: "story",
    story,
    progress: progress.progress,
    teller: story.companion,
    now: progress.now,
  };
}

/** The story as a screen draws it, or null where there is none (or not yet). */
export function useStoryOrNull(): Extract<StoryView, { kind: "story" }> | null {
  const view = useStory();
  return view.kind === "story" ? view : null;
}

/**
 * The friends who have joined the story so far, for whoever only needs to know
 * who may speak (`useLine`); undefined where there is no story to tell it from.
 *
 * It reads what the story's own askers already know and asks for nothing
 * itself. A voice is drawn on screens that come and go with the program's
 * answer (Today's greeting): if it asked for the program too, a refusal that
 * is an answer (Free: 403) would be asked again every time it is drawn.
 */
export function useStoryJoined(): string[] | undefined {
  const me = useMe().data;
  const companion = useCompanion();
  const locale = useLocale();
  const past = useQuery({
    ...storyPastQuery(me?.is_client === true),
    // never asked from here: whoever shows the story asks, and this hears the answer
    enabled: false,
  }).data;
  const at = useStoryClock();
  return useMemo(() => {
    if (!past) return undefined;
    const story = storyFor(companion, locale);
    return progressOf(story, {
      finished: past.finished,
      timeZone: deviceTimeZone(),
      now: new Date(at),
    }).joined;
  }, [past, companion, locale, at]);
}

const OPENED = "bt-story-opened";
const openedListeners = new Set<() => void>();

function opened(): boolean {
  try {
    return window.localStorage.getItem(OPENED) !== null;
  } catch {
    return true; // storage blocked: an opening that could never be put away is not shown
  }
}

/** The story's opening was read on this browser: it is not shown again here. */
export function setStoryOpened(): void {
  try {
    window.localStorage.setItem(OPENED, "1");
  } catch {
    // see `opened`
  }
  for (const listener of openedListeners) listener();
}

/**
 * Whether the story's opening is still to be read on this browser: `first` the first
 * time a person with a program opens the app, `seen` after, null while it is not known
 * whether there is a story at all.
 */
export function useStoryOpening(): "first" | "seen" | null {
  const view = useStory();
  const read = useSyncExternalStore(
    (listener) => {
      openedListeners.add(listener);
      return () => openedListeners.delete(listener);
    },
    opened,
    () => true
  );
  if (view.kind === "loading") return null;
  return view.kind === "story" && !read ? "first" : "seen";
}
