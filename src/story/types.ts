// Copied from brain-trails-app/src/story/types.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * The story layer's shapes (docs/STORY.md): a companion's life told in
 * notebooks, the valley they walk, and what opens as the pages turn.
 *
 * The path IS the story: there is no other path beside it. A session is one
 * stretch of an unmarked trail, its three tasks (the session's games) and one
 * page of the notebook. Everything a screen needs to draw the Path page (the
 * valley with what was trodden, today's stretch, the notebook's pages) and
 * Today's card (where the companion walks to, the three tasks and why) is
 * here, so no screen has to invent a sentence or a number.
 *
 * Nothing in these shapes is about the person's health or ability, and no
 * text held in them may promise an effect of the games.
 */

/** The five a person can choose to follow (`WHO` in `components/cast/shapes`). */
export type CompanionId = "frank" | "maria" | "paolo" | "rosa" | "laura";

/** Everybody who can walk along or speak: the five, and Marta, the young one. */
export type CharacterId = CompanionId | "marta";

/** The languages every reader-facing line exists in. */
export type StoryLocale = "it" | "en";

/** A short name that belongs to the map, the same whoever is followed. */
export type Localized = Record<StoryLocale, string>;

/** A point on the valley's square: x from west to east, y from north to south, 0 to 1. */
export type Point = readonly [x: number, y: number];

/**
 * Where a trail can begin or end: the five houses, the village and the pass.
 * A house's id is its spot on the map, named after who lives there in Frank's
 * telling: `frank` is the terrace where every story starts, whoever tells it
 * (`placesFor` in `tell.ts` says who lives where).
 */
export type PlaceId = CompanionId | "village" | "pass";

export interface Place {
  id: PlaceId;
  kind: "house" | "village" | "pass";
  /** Who lives there, as Frank tells it; nobody's house for the village and the pass. */
  who: CompanionId | null;
  at: Point;
  /** The place's name on the map. */
  name: Localized;
  /** One line on where it stands in the valley. */
  where: Localized;
}

/** A trail's id: its two ends in the direction it is first walked. */
export type TrailId = `trail-${PlaceId}-${PlaceId}`;

/**
 * A stretch's id, `trail-<from>-<to>-<n>` with n from 1 to 12: the id the
 * valley's drawing gives the same stretch (`assets/story/valley/valley.svg`).
 */
export type StretchId = `${TrailId}-${number}`;

/**
 * How a stretch is drawn. The valley's drawing has the last three; `hidden` is
 * a stretch of a trail whose notebook has not opened yet, which is not drawn.
 */
export type StretchState = "hidden" | "unmarked" | "today" | "trodden";

export interface Stretch {
  id: StretchId;
  trail: TrailId;
  /** Its place along the trail as it is first walked, 1 to 12. */
  n: number;
  /**
   * The page at which it is trodden, counted from the start: the same whoever
   * is followed (`stretchPages` in `progress.ts` works it out from a story).
   */
  page: number;
  /** The stretch as a polyline, from its start to its end as it is first walked. */
  points: readonly Point[];
}

export interface Trail {
  id: TrailId;
  from: PlaceId;
  to: PlaceId;
  /** Its notebook, 1 to 8. */
  notebook: number;
  name: Localized;
  /** The whole trail as a polyline, `from` first. */
  points: readonly Point[];
  /** Twelve stretches of the same length, in order. */
  stretches: readonly Stretch[];
}

/** What the land is made of, for whoever draws it: not a rule of the story. */
export interface ValleyFeature {
  id: string;
  kind: "stream" | "lake" | "wood" | "terraces" | "road" | "ridge";
  name: Localized;
  /** A line (stream, road, ridge) or the outline's centre line. */
  points?: readonly Point[];
  /** A round feature: its centre and its two radii. */
  centre?: Point;
  radii?: readonly [rx: number, ry: number];
}

export interface ValleyMap {
  places: readonly Place[];
  trails: readonly Trail[];
  features: readonly ValleyFeature[];
  /** Marta's city, far beyond the ridge: a mark on the map's edge, never a place to walk to. */
  far: { id: "toronto"; at: Point; name: Localized };
}

/** One of the session's three tasks: a game, and why the story asks for it here. */
export interface PageTask {
  /** The game's slug in the exercises' catalogue. */
  slug: string;
  /** One sentence in the companion's voice: what on the trail calls for this game. */
  reason: string;
}

/** The two drawings of a page and the three parts the colour comes in. */
export interface PageDrawing {
  /** The page as the companion drew it, under `assets/story/`. */
  pencil: string;
  /** The same page in colour, under `assets/story/`. */
  colour: string;
  /**
   * The ids of the colour drawing's three groups: the first is shown when the
   * session's first game is done, and so on, over the pencil drawing.
   */
  parts: readonly [string, string, string];
}

export interface PageStretch {
  /** The stretch's id in the valley. */
  id: StretchId;
  /** Where the walk starts and ends, as the companion names the spots. */
  from: string;
  to: string;
  /** One line on the ground walked today. */
  description: string;
}

/** One session of the story: a stretch, three tasks, a memory, a question. */
export interface Page {
  /** Stable across languages and tellers, e.g. `frank-1-05`. */
  id: string;
  /** Its number in the notebook, 1 to 12. */
  number: number;
  /** The place of the companion's life the page shows, and its year. */
  place: string;
  year: number;
  /** What the companion says on Today before the walk: where to, and a hint. */
  hint: string;
  /** The present: the stretch of unmarked trail walked today. */
  stretch: PageStretch;
  /** Why this spot of the trail brings the memory back: the hinge of the two threads. */
  bridge: string;
  /** The session's three tasks, in the order the story meets them. */
  tasks: readonly [PageTask, PageTask, PageTask];
  /** The past: the memory the companion tells once the page has its colour. */
  memory: string;
  /** "And you?": what the companion asks the person, never about health. */
  question: string;
  /** Who walks today; the companion followed is always the first. */
  walkers: readonly CharacterId[];
  /** Somebody met at the end of the stretch, when the walk reaches them. */
  meets?: CharacterId;
  drawing: PageDrawing;
}

/** What closes a notebook: the companion's thanks, then Marta's answer. */
export interface NotebookEnding {
  /** Said to the person by name: `{name}` is theirs. */
  thanks: string;
  letter: { from: CharacterId; text: string; signature: string };
}

/**
 * A page that is planned and not written yet: its place and the one line it
 * will tell. No screen shows it; it is kept with the story, in both languages,
 * so that whoever writes the page starts from the same promise.
 */
export interface PlannedPage {
  /** Its number in the notebook, 1 to 12. */
  number: number;
  place: string;
  line: string;
  /** The pages of the first notebook that planted what comes back here. */
  bringsBack: readonly number[];
}

export interface Notebook {
  /** Stable across languages and tellers, e.g. `frank-1`. */
  id: string;
  /** 1 to 8, and the one that comes after. */
  number: number;
  title: string;
  /** The years it tells, as its cover writes them. */
  years: string;
  /** The trail it walks, and whether in the direction the valley names it. */
  trail: TrailId | null;
  reversed: boolean;
  /** Where the trail leads. */
  to: PlaceId | null;
  /** The friend reached at its end, who joins the story from the next notebook. */
  reaches: CompanionId | null;
  /** Three lines: the walk, the life, why this friend or place belongs with it. */
  outline: readonly [string, string, string];
  /** Its twelve pages when they are written; absent for an outline. */
  pages?: readonly Page[];
  /** Its twelve pages as they are planned, while they are not written. */
  plan?: readonly PlannedPage[];
  ending?: NotebookEnding;
}

/** The sentences the story says around the pages, each in the companion's voice. */
export interface StoryWords {
  /** Where the companion lives and why they set out, read once at the start. */
  opening: string;
  /** After a long pause: the first stretch back is clearing the brambles. */
  brambles: string;
  /** A second session in a day trained, and tomorrow's page is waiting. */
  tomorrow: string;
  /** The week's pages are all turned: the story waits for Monday. */
  nextWeek: string;
  /** Beyond the pages written so far: the story goes on. */
  continues: string;
  /** The valley's trails are all walked. */
  allWalked: string;
}

/**
 * A companion's whole story in one language. `frank.it.json` and
 * `frank.en.json` are two of these with the same structure, written with the
 * marks `tell.ts` reads for each of the five.
 */
export interface Story {
  companion: CompanionId;
  locale: StoryLocale;
  /** The companion's house, as a place on the map: where every walk starts. */
  home: PlaceId;
  /** Who the notebooks are written for. */
  writesTo: CharacterId;
  words: StoryWords;
  /**
   * A reason for each game wherever a page names none, so a session that plays
   * another game than the page planned still has its place in the story.
   */
  tasks: Readonly<Record<string, string>>;
  notebooks: readonly Notebook[];
}

/**
 * Something that opens as the pages turn. `atPage` is the page, counted from
 * the story's first, at which it is there: it opens when the page before is
 * turned, and what is there from the first day has `atPage` 1.
 */
export type Unlock =
  | { kind: "game"; atPage: number; slug: string }
  | { kind: "character"; atPage: number; who: CharacterId }
  | { kind: "notebook"; atPage: number; number: number }
  | { kind: "map"; atPage: number; trail: TrailId };

export type UnlockKind = Unlock["kind"];
