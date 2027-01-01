/**
 * The prototypes: simple stand-ins for the six games of the first notebook that are
 * still to be made, so that the whole path can be walked today (the phone app's
 * `src/prototypes` is the source; `npm run prototypes` copies them).
 *
 * Each is a page of this site's own (`public/prototypes/<slug>/index.html`), mounted in
 * the same sandboxed frame as a published game, and no server knows them: nothing
 * played here is a round, a level or a statistic. When a real game is published it gets
 * its line in the story's `GAME_UNLOCKS`, and its prototype is removed in the app and
 * copied away from here.
 */
import type { ExerciseDetail } from "@/lib/exercises/host";
import games from "./games.json";

interface Listed {
  version: string;
  manifest: ExerciseDetail["manifest"] & { difficulty: { start?: number } };
}

const LISTED = games as Record<string, Listed>;

export function isPrototype(slug: string): boolean {
  return Object.hasOwn(LISTED, slug);
}

/** A prototype's pinned version, as a block names a game (`slug@version`). */
export function prototypeVersion(slug: string): string | null {
  return isPrototype(slug) ? LISTED[slug].version : null;
}

/**
 * A prototype as the stage mounts any game; null when there is none. `origin` is this
 * site's own (the page is a file of ours): the frame is sandboxed all the same.
 */
export function prototypeGame(
  slug: string,
  origin: string = window.location.origin
): ExerciseDetail | null {
  if (!isPrototype(slug)) return null;
  const { version, manifest } = LISTED[slug];
  return {
    slug,
    version,
    state: "prototype",
    base_url: `${origin}/prototypes/${slug}/`,
    entry: "index.html",
    level: manifest.difficulty.start ?? manifest.difficulty.min,
    manifest,
  };
}
