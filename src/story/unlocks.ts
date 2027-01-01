// Copied from brain-trails-app/src/story/unlocks.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * What opens as the pages turn, as data (docs/STORY.md, "What opens, and when").
 *
 * An unlock only ever adds. The day's session is always there, whatever the
 * page; a game the person has already played stays open whatever the table
 * says; and a game the table does not know is open, so a new game published
 * tomorrow is never hidden by mistake.
 *
 * `atPage` counts pages from the story's first: something with `atPage` 5 is
 * there when the person stands at page 5, that is once page 4 is turned. Pages
 * turn at most once a day and a few times a week (`PACE` in `progress.ts`), so
 * everything here follows the same pace.
 */
import type { CharacterId, Localized, Story, Unlock } from "./types";
import { STRETCHES_PER_TRAIL } from "./valley";

/** One page a stretch, twelve a notebook. */
export const PAGES_PER_NOTEBOOK = STRETCHES_PER_TRAIL;

/** The first page of notebook `number`, counted from the story's first page. */
export const firstPageOf = (number: number): number =>
  (number - 1) * PAGES_PER_NOTEBOOK + 1;

/**
 * The games and the page each is there from, the same whoever is followed.
 * Three from the first day; the others open at the page of the first notebook
 * whose place is theirs in the design (the roundabout, the Christmas lunch,
 * the workshop).
 */
export const GAME_UNLOCKS: readonly { slug: string; atPage: number }[] = [
  { slug: "attraversamento", atPage: 1 },
  { slug: "banco-del-mercato", atPage: 1 },
  { slug: "cucina", atPage: 1 },
  { slug: "rotonda-amici", atPage: 5 },
  { slug: "pranzo", atPage: 8 },
  { slug: "montaggio", atPage: 9 },
];

/**
 * The games the design names that the app's catalogue does not have: each
 * belongs to a page of the first notebook, and is among the games from that page
 * on, like the others, as a first try-out. When one is published it moves to
 * `GAME_UNLOCKS`.
 */
export const FUTURE_GAMES: readonly {
  /** The name its package will have, and its prototype has (`src/prototypes`). */
  slug: string;
  title: Localized;
  /** What it exercises, in the design's own words for the page (`p54`). */
  area: Localized;
  /** One line of what it will be, in plain words: it promises no date. */
  what: Localized;
  /** The page of the first notebook whose place is the game's. */
  page: number;
  /** `trial`: the design marks it as already in the trial app; `to-build`: not made yet. */
  state: "trial" | "to-build";
}[] = [
  {
    slug: "orologio",
    title: { it: "L'orologio della stazione", en: "The station clock" },
    area: { it: "Orientamento nel tempo", en: "Finding your way in time" },
    what: {
      it: "Si guardano le lancette e si sceglie l’ora giusta, tra quattro.",
      en: "You look at the hands and choose the right time, out of four.",
    },
    page: 1,
    state: "trial",
  },
  {
    slug: "parola-giusta",
    title: { it: "La parola giusta", en: "The right word" },
    area: { it: "Parole", en: "Words" },
    what: {
      it: "Si trova la parola giusta, come alla lavagna.",
      en: "You find the right word, as at the blackboard.",
    },
    page: 4,
    state: "trial",
  },
  {
    slug: "ricordati",
    title: { it: "Ricordati di…", en: "Remember to…" },
    area: { it: "Ricordarsi una cosa da fare", en: "Remembering something to do" },
    what: {
      it: "Si tiene a mente una cosa da fare più tardi, come passare dal forno.",
      en: "You keep in mind something to do later, like calling at the bakery.",
    },
    page: 7,
    state: "to-build",
  },
  {
    slug: "binario",
    title: { it: "Il binario", en: "The platform" },
    area: { it: "Ascoltare e guardare insieme", en: "Listening and looking together" },
    what: {
      it: "Si ascolta e si guarda insieme, come quando arriva un treno.",
      en: "You listen and look at the same time, as when a train comes in.",
    },
    page: 10,
    state: "to-build",
  },
  {
    slug: "festa-in-piazza",
    title: { it: "La festa in piazza", en: "The feast in the square" },
    area: { it: "Memoria del ritmo", en: "Memory for rhythm" },
    what: {
      it: "Si ascolta un ritmo e lo si ritrova, come il valzer della banda.",
      en: "You listen to a rhythm and find it again, like the band’s waltz.",
    },
    page: 11,
    state: "to-build",
  },
  {
    slug: "altra-porta",
    title: { it: "L'altra porta", en: "The other door" },
    area: { it: "Memoria dei luoghi", en: "Memory for places" },
    what: {
      it: "Si guarda dove stanno le cose, e poi si ritrova il posto.",
      en: "You look at where things are, and then find the place again.",
    },
    page: 12,
    state: "to-build",
  },
];

/**
 * The game still to be built that is a page's own in the design, when it has
 * one: the page is counted from the story's first, and these six all belong
 * to the first notebook. Such a page is played with the games the program
 * gives, like every page.
 */
export function futureGameAt(page: number): (typeof FUTURE_GAMES)[number] | null {
  return FUTURE_GAMES.find((game) => game.page === page) ?? null;
}

/**
 * The page a game is there from: a published one's in the table, a first try-out's the
 * page it belongs to, and 1 for a game neither knows.
 */
export function gameOpensAt(slug: string): number {
  return (
    GAME_UNLOCKS.find((game) => game.slug === slug)?.atPage ??
    FUTURE_GAMES.find((game) => game.slug === slug)?.page ??
    1
  );
}

/**
 * The games open at a page, out of the catalogue's slugs and in its order. A
 * game already played is open whatever the page: an unlock never takes away.
 */
export function openGames(
  catalogue: readonly string[],
  page: number,
  played: readonly string[] = []
): string[] {
  const kept = new Set(played);
  return catalogue.filter((slug) => kept.has(slug) || gameOpensAt(slug) <= page);
}

/**
 * Everything a story opens, in the order it opens: the games above (the first
 * try-outs too, each with its page), the
 * companion and whoever the notebooks are written for from the first day, then
 * at each notebook's first page the notebook itself, its trail on the map and
 * the friend the notebook before reached.
 */
export function unlocksOf(story: Story): Unlock[] {
  const characters: { who: CharacterId; atPage: number }[] = [
    { who: story.companion, atPage: 1 },
    { who: story.writesTo, atPage: 1 },
  ];
  const unlocks: Unlock[] = [
    ...GAME_UNLOCKS,
    ...FUTURE_GAMES.map(({ slug, page }) => ({ slug, atPage: page })),
  ].map((game) => ({ kind: "game", ...game }));
  for (const notebook of story.notebooks) {
    const atPage = firstPageOf(notebook.number);
    unlocks.push({ kind: "notebook", atPage, number: notebook.number });
    if (notebook.trail) unlocks.push({ kind: "map", atPage, trail: notebook.trail });
    if (notebook.reaches)
      characters.push({
        who: notebook.reaches,
        atPage: firstPageOf(notebook.number + 1),
      });
  }
  for (const character of characters) unlocks.push({ kind: "character", ...character });
  const order = { notebook: 0, map: 1, character: 2, game: 3 } as const;
  return unlocks.sort((a, b) => a.atPage - b.atPage || order[a.kind] - order[b.kind]);
}
