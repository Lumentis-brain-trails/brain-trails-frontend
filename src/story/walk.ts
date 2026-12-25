// Copied from brain-trails-app/src/features/story/walk.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * A session as a walk of the story (docs/STORY.md, "A session: two threads"):
 * which page it turns, what is told along it and at its end. Pure, and taken
 * once when the session opens: what the person is shown at the end is the page
 * they set out to colour, whatever the story says once the session is counted.
 */
import type { Who } from "@/components/cast/shapes";
import type { StoryView } from "@/lib/story";
import {
  type Page,
  type Position,
  type Story,
  type Unlock,
  FUTURE_GAMES,
  futureGameAt,
} from "@/story";

export interface PageWalk {
  story: Story;
  /** Whose story it is: who walks and who tells. */
  teller: Who;
  /** The page a session finished now turns. */
  position: Position;
  /** The page's words and drawings; null where the story has none written yet. */
  page: Page | null;
  /** Whether a session finished now turns the page: not beyond the day's or the week's. */
  turns: boolean;
  /** Why not, when it does not: `tomorrow`, or `monday`. */
  waitsFor: "tomorrow" | "monday" | null;
  /**
   * What turning the page opens that the person does not have yet. A game the
   * program has already played is not news.
   */
  opens: Unlock[];
}

/** The walk a session opened now would be. */
export function walkOf(view: Extract<StoryView, { kind: "story" }>): PageWalk {
  const { story, progress, teller } = view;
  // a first try-out is no game of the catalogue: its page is always the first of it
  const waiting = new Set([
    ...progress.games.waiting.map((game) => game.slug),
    ...FUTURE_GAMES.map((game) => game.slug),
  ]);
  return {
    story,
    teller,
    position: progress.here,
    page: progress.here.content,
    turns: progress.pace.turnsPage,
    waitsFor: progress.pace.waitsFor,
    opens: progress.opens.filter(
      (unlock) => unlock.kind !== "game" || waiting.has(unlock.slug)
    ),
  };
}

/**
 * The screens that close a page, in order, before the session's own ending:
 * the page whole with what brought the memory back, the memory, the
 * question; and on a notebook's last page the companion's thanks, the letter
 * that answers the notebook, and who joins and what opens.
 */
export type EndStep = "page" | "memory" | "question" | "thanks" | "letter" | "opens";

export function endSteps(walk: PageWalk | null): EndStep[] {
  if (!walk || !walk.turns || !walk.page) return [];
  const steps: EndStep[] = ["page", "memory", "question"];
  if (!walk.position.lastOfNotebook) return steps;
  if (walk.position.book?.ending) steps.push("thanks", "letter");
  if (walk.opens.some((unlock) => unlock.kind !== "game")) steps.push("opens");
  return steps;
}

/** The games a page opens, for the session's last word. */
export function gamesOpened(walk: PageWalk | null): string[] {
  if (!walk || !walk.turns) return [];
  return walk.opens.flatMap((unlock) => (unlock.kind === "game" ? [unlock.slug] : []));
}

/**
 * Why the story asks for a game, said before every one a session plays: the
 * page's own reason where the walk colours a page that planned the game, else
 * the story's reason for it, good anywhere (a page nobody planned it for, a
 * notebook not written yet, a session that turns no page today). Null for a
 * game the story has never met, and where there is no story.
 */
export function reasonFor(walk: PageWalk | null, slug: string): string | null {
  if (!walk) return null;
  const planned = walk.turns
    ? walk.page?.tasks.find((task) => task.slug === slug)?.reason
    : undefined;
  return planned ?? walk.story.tasks[slug] ?? null;
}

/**
 * The companion's thanks, said to the person by name. The app does not know
 * everybody's name: without one the sentence is said without it, never with a
 * gap or a placeholder in its place.
 */
export function thanksOf(text: string, name: string | null | undefined): string {
  const known = name?.trim();
  if (known) return text.replace(/\{name\}/g, known);
  return text
    .replace(/,\s*\{name\}/g, "")
    .replace(/\s*\{name\}\s*,?/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * The three sentences read at the story's opening, out of the companion's own
 * words on why they set out: where they live, what became of the paths, and
 * the invitation. The first, the third and the last of what they say.
 */
export function openingLines(opening: string): string[] {
  const sentences = opening
    .split(/(?<=[.?!])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  if (sentences.length <= 3) return sentences;
  return [sentences[0], sentences[2], sentences[sentences.length - 1]];
}

/**
 * The game still to be built that is this walk's page's own in the design
 * (docs/STORY.md): it has its place in the session, said before the games,
 * and is skipped by hand. Null on any other page, and on a walk that turns no
 * page or has no written page.
 */
export function buildingOn(walk: PageWalk | null) {
  if (!walk || !walk.turns || !walk.page) return null;
  return futureGameAt(walk.position.page);
}

/**
 * A game's place in the story, for whoever opens it outside a session: the
 * story's own reason for it, and the stretch of the valley where the story
 * first meets it. Null for a game the story has never met.
 */
export function gameContext(
  story: Story,
  slug: string
): { reason: string; stretch: { from: string; to: string } | null } | null {
  const reason = story.tasks[slug];
  if (!reason) return null;
  for (const book of story.notebooks)
    for (const page of book.pages ?? [])
      if (page.tasks.some((task) => task.slug === slug))
        return { reason, stretch: { from: page.stretch.from, to: page.stretch.to } };
  return { reason, stretch: null };
}
