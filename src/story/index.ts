// Copied from brain-trails-app/src/story/index.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * The story layer's door: the story as the companion a person follows tells it
 * (docs/STORY.md).
 *
 * Content and pure rules only. Nothing here draws, stores or asks the
 * backend: a screen gives `progressOf` the person's finished sessions and
 * draws what comes back.
 */
import en from "./frank.en.json";
import it from "./frank.it.json";
import { isTeller, tell } from "./tell";
import type { Story, StoryLocale } from "./types";

export * from "./types";
export { exchanged, placesFor } from "./tell";
export * from "./valley";
export * from "./unlocks";
export * from "./progress";

/**
 * The story as it is written, once in each language, with the marks `tell.ts`
 * reads. Only a check has a use for it: a screen asks `storyFor`.
 */
export const WRITTEN: Readonly<Record<StoryLocale, Story>> = {
  // the files hold plain JSON: `check.ts` and the tests hold them to the shape
  it: it as unknown as Story,
  en: en as unknown as Story,
};

const told = new Map<string, Story>();

/** Italian for any Italian locale, English for everything else. */
export function storyLocale(locale: string): StoryLocale {
  return locale.toLowerCase().startsWith("it") ? "it" : "en";
}

/**
 * The story a person follows, in their language, told by the companion they
 * chose: the same notebooks, with that friend and Frank in each other's place.
 * For whoever chose to be accompanied by everyone it is Frank who tells it.
 * The same two arguments give the same object, so a screen can depend on it.
 */
export function storyFor(companion: string, locale: string): Story {
  const hero = isTeller(companion) ? companion : "frank";
  const language = storyLocale(locale);
  const key = `${hero}.${language}`;
  let story = told.get(key);
  if (!story) told.set(key, (story = tell(WRITTEN[language], hero)));
  return story;
}
