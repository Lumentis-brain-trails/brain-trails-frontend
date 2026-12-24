/**
 * Who speaks, and which line (plan V6, guide 02 §4).
 *
 * A fixed rule on the date and the moment: the same day always looks the same, on every
 * device and on every reload, and nobody's data decides what is said. The words are
 * `cast.lines.<moment>.<who>.<variant>` in the message catalogue, in both languages; a
 * line never states a number, a comparison or anything about health
 * (`voice.test.ts`, `src/i18n/consumerWords.test.ts`).
 */
import { WHO, type Who } from "./shapes";

/** The lines each moment has: the ones met often have more than one. */
export const VARIANTS = {
  /** The group introduces itself, at the first opening. */
  welcome: ["a"],
  /** Today, when the app opens. */
  hello: ["a", "b", "c"],
  /** Before a game: how it is played. */
  before: ["a", "b"],
  /** Between two games. */
  between: ["a", "b"],
  /** The session is finished. */
  done: ["a", "b"],
  /** The person stopped before the end, which is fine. */
  enough: ["a"],
  /** The week's last session is done. */
  week_done: ["a"],
  /** A day the program asks nothing of. */
  rest_day: ["a", "b"],
  /** The monthly round at a fixed level. */
  check: ["a"],
  /** A reminder, by email or notification. */
  message: ["a"],
} as const;

export type Moment = keyof typeof VARIANTS;
export const MOMENTS = Object.keys(VARIANTS) as Moment[];

/** A line's key inside the `cast` namespace: `useTranslations("cast")(key)`. */
export type LineKey = {
  [M in Moment]: `lines.${M}.${Who}.${(typeof VARIANTS)[M][number]}`;
}[Moment];

/** Who the person chose to be accompanied by: one of the five, or all in turn. */
export type Companion = Who | "everyone";

export interface Line {
  who: Who;
  key: LineKey;
}

/**
 * The moments the others take in turn, so a chosen companion is not the only voice; the
 * number keeps two moments of one day from falling to the same person.
 */
const TURNS: Partial<Record<Moment, number>> = {
  between: 0,
  done: 1,
  week_done: 2,
  rest_day: 3,
};

/** Days since 1970 on the reader's own calendar: midnight at home changes the line. */
function dayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );
}

const nth = <T>(list: readonly T[], n: number): T =>
  list[((n % list.length) + list.length) % list.length];

/** What a given person says at a moment: a game's host before their own game. */
export function lineOf(moment: Moment, who: Who, date: Date): Line {
  const variant = nth<string>(VARIANTS[moment], dayNumber(date));
  return { who, key: `lines.${moment}.${who}.${variant}` as LineKey };
}

/**
 * Who speaks at a moment of a day, and the key of what they say.
 *
 * The companion opens the day, explains, and writes; the others take turns between the
 * games, at the end and on rest days. With `everyone`, every moment turns among the five.
 */
export function pick(
  moment: Moment,
  date: Date,
  companion: Companion,
  /**
   * Who can speak beside the companion. In the story (docs/STORY.md) a friend
   * speaks on some days only once the trail has reached them: the ones who
   * have joined. Everybody, where there is no story.
   */
  among: readonly Who[] = WHO
): Line {
  const day = dayNumber(date);
  const turn = TURNS[moment];
  if (companion !== "everyone" && turn === undefined)
    return lineOf(moment, companion, date);
  const others = among.filter((who) => who !== companion);
  // nobody else has joined yet: the companion keeps every moment (and whoever
  // chose all five hears the one whose story it is)
  if (others.length === 0 && companion !== "everyone")
    return lineOf(moment, companion, date);
  const group = others.length > 0 ? others : WHO;
  const who = nth(group, day + (turn ?? MOMENTS.indexOf(moment)));
  // the turn already goes with the day: the variant moves once a round, or it would lock
  const variant = nth<string>(VARIANTS[moment], Math.floor(day / group.length));
  return { who, key: `lines.${moment}.${who}.${variant}` as LineKey };
}
