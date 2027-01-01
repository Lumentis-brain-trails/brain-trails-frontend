// Copied from brain-trails-app/src/story/tell.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * One text, five tellers (docs/STORY.md, "Whoever is followed").
 *
 * The notebooks are written once, in `frank.it.json` and `frank.en.json`.
 * When the person follows somebody else, that friend and Frank change places
 * everywhere: the friend tells the story and lived it, and where the friend
 * stood in it stands Frank. Nobody else moves, and neither does the ground:
 * the trails, the pages and their ids are the same for all five.
 *
 * A name is not enough for that: a sentence agrees with whoever it speaks of.
 * So the text holds marks where it depends on who is who, and this module
 * reads them:
 *
 *     {hero}                the one followed, by name
 *     {hero:tornato|tornata}  a man's word | a woman's, for the one followed
 *     {child}               the one followed, as they were called as a child
 *     {paolo}               whoever stands in Paolo's place: Paolo, or Frank
 *                           when Paolo is the one followed; so for {maria},
 *                           {rosa} and {laura}
 *     {maria:lui|lei}       a man's word | a woman's, for whoever stands there
 *     {who:frank=…|rosa=…|*=…}  words of one's own, `*` for all the others
 *
 * Marks do not go inside one another. `{name}` is not one of them: it is the
 * person's own name, and stays for the screen that knows it.
 */
import type { CharacterId, CompanionId, Localized, Place, Story } from "./types";
import { PLACES } from "./valley";

interface Teller {
  name: string;
  /** What they were called as a child in the valley. */
  child: string;
  woman: boolean;
}

/** The five, as the text calls them. */
export const TELLERS: Readonly<Record<CompanionId, Teller>> = {
  frank: { name: "Frank", child: "Franco", woman: false },
  maria: { name: "Maria", child: "Maria", woman: true },
  paolo: { name: "Paolo", child: "Paolo", woman: false },
  rosa: { name: "Rosa", child: "Rosa", woman: true },
  laura: { name: "Laura", child: "Laura", woman: true },
};

export const isTeller = (who: string): who is CompanionId => Object.hasOwn(TELLERS, who);

/** Who stands where `who` stood, when `hero` is followed. Twice is as before. */
export function exchanged<Who extends CharacterId>(
  who: Who,
  hero: CompanionId
): Who | CompanionId {
  if (who === hero) return "frank";
  return who === "frank" ? hero : who;
}

const MARK = /\{([a-z]+)(?::([^{}]*))?\}/g;

/** One mark, read for a hero; it throws on a mark that means nothing. */
function read(mark: string, key: string, said: string | undefined, hero: CompanionId) {
  if (key === "name" && said === undefined) return mark;
  if (key === "child" && said === undefined) return TELLERS[hero].child;
  if (key === "who" && said !== undefined) {
    const own = new Map(
      said.split("|").map((one) => {
        const cut = one.indexOf("=");
        return [one.slice(0, cut), one.slice(cut + 1)] as const;
      })
    );
    const text = own.get(hero) ?? own.get("*");
    const known = [...own.keys()].every((who) => who === "*" || isTeller(who));
    if (text !== undefined && known) return text;
  } else if (key === "hero" || (isTeller(key) && key !== "frank")) {
    const who = TELLERS[key === "hero" ? hero : exchanged(key as CompanionId, hero)];
    if (said === undefined) return who.name;
    const forms = said.split("|");
    if (forms.length === 2) return forms[who.woman ? 1 : 0];
  }
  throw new Error(`the story does not know the mark ${mark}`);
}

/** A sentence, as `hero` tells it. */
export const tellText = (text: string, hero: CompanionId): string =>
  text.replace(MARK, (mark, key: string, said: string | undefined) =>
    read(mark, key, said, hero)
  );

/** Every string in a piece of the story, told by `hero`; the rest as it is. */
function tellAll<T>(value: T, hero: CompanionId): T {
  if (typeof value === "string") return tellText(value, hero) as T;
  if (Array.isArray(value)) return value.map((one) => tellAll(one, hero)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, one]) => [key, tellAll(one, hero)])
    ) as T;
  return value;
}

/**
 * The story as `hero` tells it: every sentence, who walks and who is met, and
 * the drawings with the same two people exchanged. Ids, trails, places on the
 * map and the games stay as they are written.
 */
export function tell(source: Story, hero: CompanionId): Story {
  const told = tellAll(source, hero);
  const drawn = (path: string) => path.replace(/^frank\//, `${hero}/`);
  return {
    ...told,
    companion: hero,
    notebooks: told.notebooks.map((book) => ({
      ...book,
      reaches: book.reaches && exchanged(book.reaches, hero),
      ...(book.pages && {
        pages: book.pages.map((page) => ({
          ...page,
          walkers: page.walkers.map((who) => exchanged(who, hero)),
          ...(page.meets && { meets: exchanged(page.meets, hero) }),
          drawing: {
            ...page.drawing,
            pencil: drawn(page.drawing.pencil),
            colour: drawn(page.drawing.colour),
          },
        })),
      }),
    })),
  };
}

/**
 * The valley's places with who lives there when `hero` is followed: the hero
 * in the house on the terrace, where every story starts, and Frank in the
 * hero's. A place's id is the spot on the map and does not change.
 */
export function placesFor(hero: CompanionId): readonly Place[] {
  return PLACES.map((place) => {
    const who = place.who && exchanged(place.who, hero);
    if (!place.who || !who || who === place.who) return place;
    const [from, to] = [TELLERS[place.who].name, TELLERS[who].name];
    const name: Localized = {
      it: place.name.it.replace(from, to),
      en: place.name.en.replace(from, to),
    };
    return { ...place, who, name };
  });
}
