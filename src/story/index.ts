// Copied from brain-trails-app/src/story/index.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * The story layer's door: the stories written so far and the one a person
 * follows (docs/STORY.md).
 *
 * Content and pure rules only. Nothing here draws, stores or asks the
 * backend: a screen gives `progressOf` the person's finished sessions and
 * draws what comes back.
 */
import en from "./frank.en.json";
import it from "./frank.it.json";
import type { CompanionId, Story, StoryLocale } from "./types";

export * from "./types";
export * from "./valley";
export * from "./unlocks";
export * from "./progress";

/** The stories that are written, in both languages. */
export const STORIES: Partial<Record<CompanionId, Record<StoryLocale, Story>>> = {
  // the files hold plain JSON: `check.ts` and the tests hold them to the shape
  frank: { it: it as unknown as Story, en: en as unknown as Story },
};

/** Whether a companion's own life is written yet. */
export function hasOwnStory(companion: string): companion is CompanionId {
  return companion in STORIES;
}

/** Italian for any Italian locale, English for everything else. */
export function storyLocale(locale: string): StoryLocale {
  return locale.toLowerCase().startsWith("it") ? "it" : "en";
}

/**
 * The story a person follows, in their language. Until the other four are
 * written, and for whoever chose to be accompanied by everyone, it is Frank's:
 * the valley's first story.
 */
export function storyFor(companion: string, locale: string): Story {
  const stories = (hasOwnStory(companion) && STORIES[companion]) || STORIES.frank;
  if (!stories) throw new Error("no story is written");
  return stories[storyLocale(locale)];
}
