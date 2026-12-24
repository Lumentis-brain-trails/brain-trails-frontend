// Copied from brain-trails-app/src/story/progress.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * Where the person is in the story, from the program sessions they finished
 * and nothing else (docs/STORY.md, "The pace").
 *
 * A finished session turns a page, within two limits: one page a day and a
 * few a week. The story is paced like walks, not read in one sitting, and a
 * day of rest is part of training. A session beyond a limit still trains, and
 * turns no page; nothing is ever taken back, and a long pause loses nothing.
 *
 * Everything here is pure: the same sessions, time zone and moment always give
 * the same answer, so two devices agree and nothing has to be stored. Days
 * are the person's own days (their time zone), weeks run Monday to Sunday.
 */
import type {
  CharacterId,
  Notebook,
  Page,
  PageTask,
  PlaceId,
  Point,
  Story,
  StretchId,
  StretchState,
  Unlock,
} from "./types";
import {
  PAGES_PER_NOTEBOOK,
  firstPageOf,
  gameOpensAt,
  openGames,
  unlocksOf,
} from "./unlocks";
import { STRETCHES, placeOf, stretchId, trailOf } from "./valley";

/** What the owner can tune without touching a rule. */
export interface Pace {
  /** Pages a day at most: a second session the same day trains and turns none. */
  pagesPerDay: number;
  /** Pages from Monday to Sunday at most; beyond it the story waits for Monday. */
  pagesPerWeek: number;
  /** Days without a finished session after which the first stretch back has brambles. */
  bramblesAfterDays: number;
}

/**
 * The pace as decided on 2026-12-24: one page a day; four a week (the program
 * asks three sessions a week, and one more is welcome for whoever is keen); a
 * week away before the story speaks of brambles.
 */
export const PACE: Pace = { pagesPerDay: 1, pagesPerWeek: 4, bramblesAfterDays: 7 };

const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat | null>();

function formatterOf(timeZone: string): Intl.DateTimeFormat | null {
  if (!formatters.has(timeZone)) {
    let formatter: Intl.DateTimeFormat | null = null;
    try {
      formatter = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
        timeZone,
        year: "numeric",
        month: "numeric",
        day: "numeric",
      });
    } catch {
      // a zone this engine does not know: the days are then UTC's
    }
    formatters.set(timeZone, formatter);
  }
  return formatters.get(timeZone) ?? null;
}

/** The calendar day a moment falls on in a time zone, as days since 1970-01-01. */
function dayOf(ms: number, timeZone: string): number {
  const formatter = formatterOf(timeZone);
  if (!formatter) return Math.floor(ms / DAY_MS);
  const parts = formatter.formatToParts(new Date(ms));
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / DAY_MS;
}

/** The Monday of a day's week (1970-01-01 was a Thursday). */
const mondayOf = (day: number): number => day - ((((day + 3) % 7) + 7) % 7);

/** A day as `YYYY-MM-DD`. */
const dayKey = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

function moments(finished: readonly (string | number | Date)[]): number[] {
  return finished
    .map((moment) =>
      moment instanceof Date ? moment.getTime() : new Date(moment).getTime()
    )
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
}

/** The pages turned so far, and what the counting needs to say about today. */
export interface Turns {
  /** Pages turned: sessions finished, within the limits. */
  pages: number;
  /** The day each page was turned, in order, as `YYYY-MM-DD` in the person's zone. */
  days: string[];
  /** The day of the last finished session, whether it turned a page or not. */
  lastSessionDay: string | null;
}

interface Counted extends Turns {
  perDay: Map<number, number>;
  perWeek: Map<number, number>;
  lastMoment: number | null;
  lastDay: number | null;
}

function count(
  finished: readonly (string | number | Date)[],
  timeZone: string,
  pace: Pace
): Counted {
  const perDay = new Map<number, number>();
  const perWeek = new Map<number, number>();
  const days: string[] = [];
  const all = moments(finished);
  for (const ms of all) {
    const day = dayOf(ms, timeZone);
    const week = mondayOf(day);
    const today = perDay.get(day) ?? 0;
    const thisWeek = perWeek.get(week) ?? 0;
    if (today >= pace.pagesPerDay || thisWeek >= pace.pagesPerWeek) continue;
    perDay.set(day, today + 1);
    perWeek.set(week, thisWeek + 1);
    days.push(dayKey(day));
  }
  const lastMoment = all.length > 0 ? all[all.length - 1] : null;
  const lastDay = lastMoment === null ? null : dayOf(lastMoment, timeZone);
  return {
    pages: days.length,
    days,
    lastSessionDay: lastDay === null ? null : dayKey(lastDay),
    perDay,
    perWeek,
    lastMoment,
    lastDay,
  };
}

/**
 * The pages the finished sessions turned. `finished` is when each program
 * session ended, in any order (ISO times as `GET me/sessions` gives them);
 * what cannot be read as a time is left out.
 */
export function pagesTurned(
  finished: readonly (string | number | Date)[],
  timeZone: string,
  pace: Pace = PACE
): Turns {
  const { pages, days, lastSessionDay } = count(finished, timeZone, pace);
  return { pages, days, lastSessionDay };
}

/** Whether a session played now would turn a page, and if not, when the next one opens. */
export interface Pacing {
  /** Today in the person's zone, `YYYY-MM-DD`. */
  today: string;
  pagesToday: number;
  pagesThisWeek: number;
  /** A session finished now turns a page. */
  turnsPage: boolean;
  /** Why not: today's page is turned (`tomorrow`), or the week's are (`monday`). */
  waitsFor: "tomorrow" | "monday" | null;
  /** The day the next page opens, `YYYY-MM-DD`; null when it is open now. */
  opensOn: string | null;
}

function pacingOf(counted: Counted, timeZone: string, now: Date, pace: Pace): Pacing {
  // a session cannot have ended after now: a clock that is behind is brought up to it
  const moment = Math.max(now.getTime(), counted.lastMoment ?? -Infinity);
  const today = dayOf(moment, timeZone);
  const monday = mondayOf(today);
  const pagesToday = counted.perDay.get(today) ?? 0;
  const pagesThisWeek = counted.perWeek.get(monday) ?? 0;
  const weekFull = pagesThisWeek >= pace.pagesPerWeek;
  const dayFull = pagesToday >= pace.pagesPerDay;
  const waitsFor = weekFull ? "monday" : dayFull ? "tomorrow" : null;
  return {
    today: dayKey(today),
    pagesToday,
    pagesThisWeek,
    turnsPage: waitsFor === null,
    waitsFor,
    opensOn:
      waitsFor === "monday"
        ? dayKey(monday + 7)
        : waitsFor === "tomorrow"
          ? dayKey(today + 1)
          : null,
  };
}

/**
 * How much of a page the story has: `told` when the page is written, `outlined`
 * when its notebook is known and its pages are still to be written, `open`
 * beyond the last notebook. Only `told` has words to show; the walk and the
 * training go on in all three.
 */
export type Telling = "told" | "outlined" | "open";

/** A page's place in the story. */
export interface Position {
  /** Counted from the story's first page, from 1. */
  page: number;
  /** The notebook's number, from 1; it can be beyond the notebooks the story has. */
  notebook: number;
  /** 1 to 12. */
  pageInNotebook: number;
  /** The notebook's last page: turning it brings the thanks, the letter and what opens. */
  lastOfNotebook: boolean;
  telling: Telling;
  book: Notebook | null;
  content: Page | null;
  /** The stretch of the valley this page treads; null where no trail is left to tread. */
  stretch: StretchId | null;
}

/** The stretch a notebook's page treads: the trail's own order, or backwards. */
function stretchOf(book: Notebook | null, pageInNotebook: number): StretchId | null {
  if (!book?.trail || !trailOf(book.trail)) return null;
  const n = book.reversed ? PAGES_PER_NOTEBOOK + 1 - pageInNotebook : pageInNotebook;
  return stretchId(book.trail, n);
}

/** Where a page stands in a story; any whole number from 1 up has an answer. */
export function positionAt(story: Story, page: number): Position {
  const at = Math.max(1, Math.floor(page));
  const notebook = Math.floor((at - 1) / PAGES_PER_NOTEBOOK) + 1;
  const pageInNotebook = ((at - 1) % PAGES_PER_NOTEBOOK) + 1;
  const book = story.notebooks.find((one) => one.number === notebook) ?? null;
  const content = book?.pages?.find((one) => one.number === pageInNotebook) ?? null;
  return {
    page: at,
    notebook,
    pageInNotebook,
    lastOfNotebook: pageInNotebook === PAGES_PER_NOTEBOOK,
    telling: content ? "told" : book ? "outlined" : "open",
    book,
    content,
    stretch: stretchOf(book, pageInNotebook),
  };
}

/**
 * The page at which a story treads each stretch of the valley. Frank's are the
 * ones `valley.ts` writes; another companion walks the same stretches in
 * another order, and some of them backwards.
 */
export function stretchPages(story: Story): Map<StretchId, number> {
  const pages = new Map<StretchId, number>();
  for (const book of story.notebooks)
    for (let k = 1; k <= PAGES_PER_NOTEBOOK; k++) {
      const stretch = stretchOf(book, k);
      if (stretch) pages.set(stretch, firstPageOf(book.number) + k - 1);
    }
  return pages;
}

/** The valley as the Path page draws it. */
export interface TrailView {
  /** Every stretch of the valley with its state, in the valley's order. */
  stretches: { id: StretchId; state: StretchState }[];
  /** The stretches walked: solid. */
  trodden: StretchId[];
  /** The stretch a session now would tread; null when no page can turn now. */
  today: StretchId | null;
  /** The stretches of the open notebooks still to walk. */
  unmarked: StretchId[];
  /** Where the companion stands: the end of what is trodden. */
  walkerAt: Point;
  /** The places the trodden trails join, the companion's home first. */
  reached: PlaceId[];
}

function trailView(
  story: Story,
  turned: number,
  here: Position,
  turnsPage: boolean
): TrailView {
  const pages = stretchPages(story);
  const stretches = STRETCHES.map((stretch) => {
    const page = pages.get(stretch.id);
    let state: StretchState = "hidden";
    if (page !== undefined) {
      const opened =
        firstPageOf(Math.floor((page - 1) / PAGES_PER_NOTEBOOK) + 1) <= here.page;
      if (page <= turned) state = "trodden";
      else if (page === here.page && turnsPage) state = "today";
      else if (opened) state = "unmarked";
    }
    return { id: stretch.id, state };
  });
  const ids = (state: StretchState) =>
    stretches.filter((stretch) => stretch.state === state).map((stretch) => stretch.id);

  // the end of the last page turned, in the direction it was walked
  let walkerAt = placeOf(story.home).at;
  if (turned > 0) {
    const last = positionAt(story, turned);
    const points = STRETCHES.find((stretch) => stretch.id === last.stretch)?.points;
    if (points) walkerAt = last.book?.reversed ? points[0] : points[points.length - 1];
    else {
      // beyond the trails: the last place a trail led to
      const led = [...story.notebooks].reverse().find((book) => book.to && book.trail);
      if (led?.to) walkerAt = placeOf(led.to).at;
    }
  }
  const reached: PlaceId[] = [story.home];
  for (const book of story.notebooks)
    if (
      book.to &&
      turned >= book.number * PAGES_PER_NOTEBOOK &&
      !reached.includes(book.to)
    )
      reached.push(book.to);
  return {
    stretches,
    trodden: ids("trodden"),
    today: ids("today")[0] ?? null,
    unmarked: ids("unmarked"),
    walkerAt,
    reached,
  };
}

/** How a page of the notebook is drawn: in colour once turned, in pencil until then. */
export type PageState = "coloured" | "today" | "pencil";

export interface PageView {
  /** Counted from the story's first page. */
  page: number;
  /** 1 to 12 in its notebook. */
  number: number;
  state: PageState;
  /** The page's words and drawings; null where the story has none written yet. */
  content: Page | null;
}

/**
 * The twelve pages of a notebook as the Path page shows them: the ones turned
 * in colour, the one a session now would colour as today's, the others in
 * pencil. Any notebook number has twelve, written or not.
 */
export function notebookPages(
  story: Story,
  notebook: number,
  turned: number,
  turnsPage: boolean
): PageView[] {
  return Array.from({ length: PAGES_PER_NOTEBOOK }, (_, i) => {
    const position = positionAt(story, firstPageOf(notebook) + i);
    const state: PageState =
      position.page <= turned
        ? "coloured"
        : position.page === turned + 1 && turnsPage
          ? "today"
          : "pencil";
    return { page: position.page, number: i + 1, state, content: position.content };
  });
}

export interface StoryInput {
  /** When each finished program session ended (ISO times), in any order. */
  finished: readonly (string | number | Date)[];
  /** The person's time zone, as `Intl` names it (`Europe/Rome`). */
  timeZone: string;
  now: Date;
  /** The slugs of the games the catalogue has, to say which are open. */
  catalogue?: readonly string[];
  /** The slugs the person has already played: they stay open whatever the page. */
  played?: readonly string[];
}

export interface StoryProgress {
  /** Pages turned so far. */
  pagesTurned: number;
  /** The page the person stands at: the next one to turn. */
  here: Position;
  /** The page turned today, when one was: Today shows it as done. */
  turnedToday: Position | null;
  /**
   * What Today's card is drawn from: the page turned today, done, or else the
   * page the person stands at, still to walk.
   */
  today: { position: Position; done: boolean };
  /** The twelve pages of the notebook the person stands in, for the Path page. */
  pages: PageView[];
  pace: Pacing;
  trail: TrailView;
  /** Who walks the next stretch; the companion first. */
  walkers: CharacterId[];
  /** Everybody who has joined the story so far. */
  joined: CharacterId[];
  games: {
    /** The catalogue's games that are open, in the catalogue's order. */
    open: string[];
    /** The others, with the page each opens at. */
    waiting: { slug: string; atPage: number }[];
  };
  /** What opened with the page the person stands at. */
  newHere: Unlock[];
  /** What turning this page opens. */
  opens: Unlock[];
  /** What a session played now opens: `opens` when it turns the page, else nothing. */
  opensNow: Unlock[];
  pause: {
    /** Whole days since the last finished session; null before the first. */
    daysAway: number | null;
    /** The first stretch back is told as clearing the brambles. */
    brambles: boolean;
  };
  /** The story has no written page here: the walk and the training go on. */
  continues: boolean;
  /** Every trail of the story is trodden. */
  allWalked: boolean;
}

/** Where the person is in a story. */
export function progressOf(
  story: Story,
  input: StoryInput,
  pace: Pace = PACE
): StoryProgress {
  const counted = count(input.finished, input.timeZone, pace);
  const pacing = pacingOf(counted, input.timeZone, input.now, pace);
  const turned = counted.pages;
  const here = positionAt(story, turned + 1);
  const turnedToday =
    turned > 0 && pacing.pagesToday > 0 ? positionAt(story, turned) : null;
  const trail = trailView(story, turned, here, pacing.turnsPage);

  const unlocks = unlocksOf(story);
  const joined = unlocks
    .filter((unlock) => unlock.kind === "character" && unlock.atPage <= here.page)
    .map((unlock) => (unlock as Extract<Unlock, { kind: "character" }>).who);
  const catalogue = input.catalogue ?? [];
  const open = openGames(catalogue, here.page, input.played);
  const opens = unlocks.filter((unlock) => unlock.atPage === here.page + 1);

  const today = Date.parse(`${pacing.today}T00:00:00Z`) / DAY_MS;
  const daysAway = counted.lastDay === null ? null : Math.max(0, today - counted.lastDay);
  const used = stretchPages(story).size;

  return {
    pagesTurned: turned,
    here,
    turnedToday,
    today: { position: turnedToday ?? here, done: turnedToday !== null },
    pages: notebookPages(story, here.notebook, turned, pacing.turnsPage),
    pace: pacing,
    trail,
    walkers: [...(here.content?.walkers ?? [story.companion])],
    joined: [...new Set(joined)],
    games: {
      open,
      waiting: catalogue
        .filter((slug) => !open.includes(slug))
        .map((slug) => ({ slug, atPage: gameOpensAt(slug) })),
    },
    newHere: unlocks.filter((unlock) => unlock.atPage === here.page),
    opens,
    opensNow: pacing.turnsPage ? opens : [],
    pause: {
      daysAway,
      brambles: daysAway !== null && daysAway >= pace.bramblesAfterDays,
    },
    continues: here.telling !== "told",
    allWalked: used > 0 && trail.trodden.length >= used,
  };
}

/**
 * Why the story asks for each game of a session: the page's own reason where
 * it planned the game, else the story's reason for it, and none for a game
 * the story has never met. The program decides what a session plays; the
 * story only gives it a place.
 */
export function tasksFor(
  story: Story,
  page: Page | null,
  slugs: readonly string[]
): { slug: string; reason: string | null }[] {
  return slugs.map((slug) => ({
    slug,
    reason:
      page?.tasks.find((task: PageTask) => task.slug === slug)?.reason ??
      story.tasks[slug] ??
      null,
  }));
}
