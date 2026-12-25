// Copied from brain-trails-app/src/story/check.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * What a story's data must hold to be shown, as checks that return what is
 * wrong in words. The tests run them on the story as each of the five tells
 * it; `markProblems` reads the text as it is written, with its marks.
 *
 * They hold the structure, not the prose: twelve pages where a notebook is
 * written, each on its own stretch of the notebook's trail, three tasks that
 * are games open at that page, both languages with the same bones, no emoji,
 * and none of the words the story must never use.
 */
import { TELLERS, placesFor, tellText } from "./tell";
import type { CompanionId, Notebook, Page, Story, StoryLocale } from "./types";
import { PAGES_PER_NOTEBOOK, firstPageOf, gameOpensAt, GAME_UNLOCKS } from "./unlocks";
import { stretchId, trailOf } from "./valley";

/**
 * Words the story never says, in either language: it is company and a walk,
 * not a treatment, and it measures nobody.
 */
export const NEVER_SAID =
  /\b(heal\w*|cure\w*|prevent\w*|therap\w*|treat(?:s|ed|ment\w*)?|diagnos\w*|disease\w*|illness\w*|dementia|declin\w*|symptom\w*|patient\w*|forget\w*|forgot\w*|guari\w*|cura(?:re|no)?|preven\w*|previen\w*|terapi\w*|malatti\w*|demenz\w*|sintom\w*|pazient\w*|smemorat\w*|dimentic\w*)\b/i;

/** Pictographs: the story is words and our own drawings. */
const EMOJI = /\p{Extended_Pictographic}/u;

/** Every sentence a person can read in a story, with where it is. */
export function sentences(story: Story): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const add = (where: string, text: string | undefined) => {
    if (text !== undefined) out.push({ where, text });
  };
  for (const [key, text] of Object.entries(story.words)) add(`words.${key}`, text);
  for (const [slug, text] of Object.entries(story.tasks)) add(`tasks.${slug}`, text);
  for (const book of story.notebooks) {
    add(`${book.id}.title`, book.title);
    book.outline.forEach((line, i) => add(`${book.id}.outline.${i}`, line));
    for (const page of book.pages ?? []) {
      add(`${page.id}.place`, page.place);
      add(`${page.id}.hint`, page.hint);
      add(`${page.id}.stretch.from`, page.stretch.from);
      add(`${page.id}.stretch.to`, page.stretch.to);
      add(`${page.id}.stretch.description`, page.stretch.description);
      add(`${page.id}.bridge`, page.bridge);
      page.tasks.forEach((task) => add(`${page.id}.tasks.${task.slug}`, task.reason));
      add(`${page.id}.memory`, page.memory);
      add(`${page.id}.question`, page.question);
    }
    for (const page of book.plan ?? []) {
      add(`${book.id}.plan.${page.number}.place`, page.place);
      add(`${book.id}.plan.${page.number}.line`, page.line);
    }
    add(`${book.id}.ending.thanks`, book.ending?.thanks);
    add(`${book.id}.ending.letter`, book.ending?.letter.text);
  }
  return out;
}

/** The marks of a text (`tell.ts`), taken out of it. */
const MARKS = /\{[^{}]*\}/g;

/** The five by name, wherever no mark says who stands there. */
const NAMED = /(?<!signora )\b(?:Frank|Franco|Paolo|Maria|Rosa|Laura)\b/;

/**
 * Words the hero says of themselves, which belong inside a mark. It is what a
 * pattern can tell: "mi ha detto" agrees with nobody and passes, and what
 * somebody else says of the hero ("gli ha insegnato") is for whoever writes to
 * notice.
 */
const OF_ONESELF: Record<StoryLocale, readonly RegExp[]> = {
  it: [
    /\b(?:sono|ero|sarò|resto|rimango|mi sento) (?:\w+[aiu]t[oa]|rimast[oa]|sol[oa]|stanc[oa]|content[oa]|pront[oa])\b/i,
    /\bmi (?:ha|hanno|aveva|avevano) (?:pres|vist|chiamat|portat|accompagnat|aiutat|guardat|abbracciat|salutat|trovat|aspettat|lasciat|seguit)[oa]\b/i,
    /\bda (?:sol[oa]|bambin[oa]|ragazz[oa]|piccol[oa]|meccanic[oa])\b/i,
    /\bcome un(?:a signora| signore)\b/i,
  ],
  en: [/\b(?:gentleman|lady|grown (?:man|woman)|as a (?:boy|girl)|post(?:man|woman))\b/i],
};

/** What the hero is called by Marta, and whoever they married. */
const OF_THE_HERO = [/\bNonn[oa],/, /\bLuci[oa]\b/];

/**
 * What is wrong with the marks of a story as it is written: a mark that means
 * nothing, one of the five named outside a mark, a word that agrees with the
 * hero left bare. Empty when any of the five can tell it.
 */
export function markProblems(source: Story): string[] {
  const problems: string[] = [];
  for (const { where, text } of sentences(source)) {
    for (const hero of Object.keys(TELLERS) as CompanionId[])
      try {
        tellText(text, hero);
      } catch (error) {
        problems.push(`${where}: ${(error as Error).message}`);
        break;
      }
    const bare = text.replace(MARKS, "·");
    // the letter is Marta's: what she says of herself is hers
    const oneself = where.endsWith(".letter") ? [] : OF_ONESELF[source.locale];
    for (const pattern of [NAMED, ...OF_THE_HERO, ...oneself]) {
      const found = bare.match(pattern);
      if (found) problems.push(`${where}: "${found[0]}" is not marked`);
    }
  }
  return problems;
}

function pageProblems(story: Story, book: Notebook, page: Page, index: number): string[] {
  const problems: string[] = [];
  const at = `${page.id}:`;
  const n = index + 1;
  if (page.number !== n) problems.push(`${at} is page ${page.number}, in place ${n}`);
  if (page.id !== `${book.id}-${String(n).padStart(2, "0")}`)
    problems.push(`${at} its id does not say notebook and page`);
  if (book.trail) {
    const stretch = stretchId(book.trail, book.reversed ? PAGES_PER_NOTEBOOK + 1 - n : n);
    if (page.stretch.id !== stretch)
      problems.push(`${at} walks ${page.stretch.id}, not ${stretch}`);
  }
  if (page.tasks.length !== 3)
    problems.push(`${at} has ${page.tasks.length} tasks, not three`);
  const slugs = page.tasks.map((task) => task.slug);
  if (new Set(slugs).size !== slugs.length) problems.push(`${at} plays a game twice`);
  const global = firstPageOf(book.number) + index;
  for (const slug of slugs) {
    if (!GAME_UNLOCKS.some((game) => game.slug === slug))
      problems.push(`${at} ${slug} is not a game the story opens`);
    else if (gameOpensAt(slug) > global)
      problems.push(`${at} ${slug} opens at page ${gameOpensAt(slug)}, after it`);
    if (!(slug in story.tasks))
      problems.push(`${at} ${slug} has no reason of the story's own`);
  }
  if (page.walkers[0] !== story.companion)
    problems.push(`${at} the companion is not the first to walk`);
  const name = `${story.companion}/notebook-${book.number}/rich/page-${String(n).padStart(2, "0")}`;
  if (
    page.drawing.pencil !== `${name}.pencil.svg` ||
    page.drawing.colour !== `${name}.colour.svg`
  )
    problems.push(`${at} its drawings are not ${name}.pencil.svg and .colour.svg`);
  if (page.drawing.parts.join() !== "part-1,part-2,part-3")
    problems.push(`${at} its colour does not come in part-1, part-2, part-3`);
  return problems;
}

/** What is wrong with a story's data; empty when it can be shown. */
export function storyProblems(story: Story): string[] {
  const problems: string[] = [];
  const lives = new Map(
    placesFor(story.companion).map((place) => [place.id, place.who] as const)
  );
  if (!lives.has(story.home)) problems.push(`home ${story.home} is not a place`);
  else if (lives.get(story.home) !== story.companion)
    problems.push("the story does not start at the companion's house");

  const reached = new Set<string>([story.home]);
  const trails = new Set<string>();
  story.notebooks.forEach((book, index) => {
    const at = `${book.id}:`;
    if (book.number !== index + 1)
      problems.push(`${at} is notebook ${book.number}, in place ${index + 1}`);
    // the ids are the places': the same whoever tells the story
    if (book.id !== `${story.home}-${book.number}`)
      problems.push(`${at} its id is not the story's`);
    if (book.outline.length !== 3) problems.push(`${at} its outline is not three lines`);
    if (book.trail) {
      const trail = trailOf(book.trail);
      if (!trail) problems.push(`${at} ${book.trail} is not a trail of the valley`);
      else {
        const [from, to] = book.reversed
          ? [trail.to, trail.from]
          : [trail.from, trail.to];
        if (!reached.has(from))
          problems.push(`${at} starts from ${from}, not reached yet`);
        if (book.to !== to)
          problems.push(`${at} leads to ${String(book.to)}, its trail to ${to}`);
        reached.add(to);
      }
      if (trails.has(book.trail)) problems.push(`${at} ${book.trail} is walked twice`);
      trails.add(book.trail);
    }
    if (book.reaches && (!book.to || book.reaches !== lives.get(book.to)))
      problems.push(`${at} reaches ${book.reaches} at ${String(book.to)}`);
    if (book.pages) {
      if (book.pages.length !== PAGES_PER_NOTEBOOK)
        problems.push(`${at} has ${book.pages.length} pages, not ${PAGES_PER_NOTEBOOK}`);
      if (!book.ending) problems.push(`${at} is written and has no ending`);
      book.pages.forEach((page, i) =>
        problems.push(...pageProblems(story, book, page, i))
      );
    }
    if (book.plan) {
      const numbers = book.plan.map((page) => page.number).join();
      const all = Array.from({ length: PAGES_PER_NOTEBOOK }, (_, i) => i + 1);
      if (numbers !== all.join()) problems.push(`${at} its plan is not twelve pages`);
      for (const page of book.plan)
        if (page.bringsBack.some((n) => !all.includes(n)))
          problems.push(`${at} planned page ${page.number} brings back no page`);
    }
    if (book.ending && !book.ending.thanks.includes("{name}"))
      problems.push(`${at} the thanks does not name the person`);
  });

  for (const { where, text } of sentences(story)) {
    if (/[{}]/.test(text.replaceAll("{name}", "")))
      problems.push(`${where}: a mark is left in it`);
    if (EMOJI.test(text)) problems.push(`${where}: has a pictograph`);
    const said = text.match(NEVER_SAID);
    if (said) problems.push(`${where}: says "${said[0]}"`);
    if (text !== text.trim()) problems.push(`${where}: has a space at its end`);
  }
  return problems;
}

/** A story's bones: everything but the words, which is what two languages must share. */
function bones(story: Story): unknown {
  return {
    companion: story.companion,
    home: story.home,
    writesTo: story.writesTo,
    words: Object.keys(story.words).sort(),
    tasks: Object.keys(story.tasks).sort(),
    notebooks: story.notebooks.map((book) => ({
      id: book.id,
      number: book.number,
      years: book.years,
      trail: book.trail,
      reversed: book.reversed,
      to: book.to,
      reaches: book.reaches,
      outline: book.outline.length,
      ending: book.ending
        ? { from: book.ending.letter.from, signature: book.ending.letter.signature }
        : null,
      plan: (book.plan ?? []).map((page) => [page.number, page.bringsBack]),
      pages: (book.pages ?? []).map((page) => ({
        id: page.id,
        number: page.number,
        year: page.year,
        stretch: page.stretch.id,
        tasks: page.tasks.map((task) => task.slug),
        walkers: page.walkers,
        meets: page.meets ?? null,
        drawing: page.drawing,
      })),
    })),
  };
}

/** The `{arguments}` of a sentence, sorted. */
const args = (text: string): string =>
  [...text.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join();

/** Where two languages of one story differ in anything but the words. */
export function pairProblems(a: Story, b: Story): string[] {
  const problems: string[] = [];
  if (a.locale === b.locale) problems.push(`both are in ${a.locale}`);
  if (JSON.stringify(bones(a)) !== JSON.stringify(bones(b)))
    problems.push("the two languages do not have the same structure");
  const [left, right] = [sentences(a), sentences(b)];
  if (left.map((s) => s.where).join() !== right.map((s) => s.where).join())
    problems.push("the two languages do not have the same sentences");
  else
    left.forEach((sentence, i) => {
      if (args(sentence.text) !== args(right[i].text))
        problems.push(`${sentence.where}: the arguments differ`);
      if (sentence.text.trim() === "" || right[i].text.trim() === "")
        problems.push(`${sentence.where}: is empty in a language`);
    });
  return problems;
}
