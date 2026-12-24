/**
 * The path's stages as a person reads them: where I have been, where I am, what comes
 * next (plan V6, guide 02 §3). The stages and their games are the trail's
 * (`lib/exercises/trail.ts`); nothing on the path is closed, every game can be played
 * from the games' page whenever the person likes.
 */
import type { ExerciseCard } from "@/lib/exercises/catalogue";
import type { ExerciseRound } from "@/lib/exercises/rounds";
import { TRAIL } from "@/lib/exercises/trail";

export type StageState = "done" | "here" | "next" | "later";

export interface Stage {
  stage: number;
  games: ExerciseCard[];
  /** The games of the stage already played at least once. */
  played: ReadonlySet<string>;
  state: StageState;
}

/**
 * Every stage with a game published here, in order. A stage is behind the person once
 * each of its games was played; the first one that is not is where they are, and with
 * all of them behind, the last.
 */
export function stages(
  cards: readonly ExerciseCard[],
  rounds: readonly ExerciseRound[]
): Stage[] {
  const all = new Set(rounds.map((r) => r.slug));
  const numbers = [...new Set(TRAIL.map((s) => s.stage))];
  const rows = numbers
    .map((stage) => {
      const slugs = TRAIL.filter((s) => s.stage === stage).map((s) => s.slug);
      const games = slugs.flatMap(
        (slug) => cards.find((c) => c.slug === slug && c.base_url) ?? []
      );
      const played = new Set(
        games.map((g) => g.slug).filter((slug) => all.has(slug))
      );
      return { stage, games, played };
    })
    .filter((row) => row.games.length > 0);
  const open = rows.findIndex((row) => row.played.size < row.games.length);
  const here = open === -1 ? rows.length - 1 : open;
  return rows.map((row, i) => ({
    ...row,
    state:
      i < here
        ? "done"
        : i === here
          ? "here"
          : i === here + 1
            ? "next"
            : "later",
  }));
}
