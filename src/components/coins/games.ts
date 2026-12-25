/**
 * The six picture-book games as the look knows them: a colour, somebody who comes along,
 * how the coin moves. The games themselves, their titles and levels stay the
 * catalogue's (`lib/exercises`); a slug that is not here simply has no coin.
 */
import type { Who } from "@/components/cast/shapes";

export const GAME_SLUGS = [
  "attraversamento",
  "rotonda-amici",
  "banco-del-mercato",
  "cucina",
  "pranzo",
  "montaggio",
] as const;
export type GameSlug = (typeof GAME_SLUGS)[number];

export function isGameSlug(slug: string): slug is GameSlug {
  return (GAME_SLUGS as readonly string[]).includes(slug);
}

/** The story's games that are first try-outs: they have a coin too, and no level. */
export const TRIAL_SLUGS = [
  "orologio",
  "parola-giusta",
  "ricordati",
  "binario",
  "festa-in-piazza",
  "altra-porta",
] as const;
export type TrialSlug = (typeof TRIAL_SLUGS)[number];
export type CoinSlug = GameSlug | TrialSlug;

export function hasCoin(slug: string): slug is CoinSlug {
  return isGameSlug(slug) || (TRIAL_SLUGS as readonly string[]).includes(slug);
}

/** One colour per ability, in four flat tones and two papers, with the ink that reads. */
export interface Hue {
  main: string;
  dark: string;
  light: string;
  shade: string;
  /** A pale paper in this colour, and the ink for a figure written on it. */
  tint: string;
  ink: string;
  /** What is written on `main`. */
  on: string;
}

const INK = "#17302C";

export const HUES = {
  coral: {
    main: "#F27A6E",
    dark: "#9E3336",
    light: "#FCC9BE",
    shade: "#D9574F",
    tint: "#FCDCD4",
    ink: "#7A2226",
    on: INK,
  },
  water: {
    main: "#5BB8AC",
    dark: "#155A52",
    light: "#BFE6DF",
    shade: "#3A978C",
    tint: "#D3EDE7",
    ink: "#0F4F48",
    on: INK,
  },
  leaf: {
    main: "#A9D16B",
    dark: "#44691D",
    light: "#DDF0B8",
    shade: "#7FAE3F",
    tint: "#E4F1CB",
    ink: "#335014",
    on: INK,
  },
  violet: {
    main: "#6C58AE",
    dark: "#30235F",
    light: "#BDB0E8",
    shade: "#53418F",
    tint: "#DDD6F0",
    ink: "#3E2D79",
    on: "#FFFFFF",
  },
  sun: {
    main: "#F9CB46",
    dark: "#8A5A08",
    light: "#FEEBAE",
    shade: "#E3A51F",
    tint: "#FCEBB4",
    ink: "#664103",
    on: INK,
  },
  pine: {
    main: "#12695F",
    dark: "#053A34",
    light: "#8FCABF",
    shade: "#0A5048",
    tint: "#C5DFD9",
    ink: "#084038",
    on: "#FFFFFF",
  },
  sky: {
    main: "#83A7E3",
    dark: "#2F4A86",
    light: "#CFE0F8",
    shade: "#5F86CB",
    tint: "#DCE8FA",
    ink: "#26407A",
    on: "#17302C",
  },
  clay: {
    main: "#DE9A6E",
    dark: "#7A3F1C",
    light: "#F6D6BF",
    shade: "#C27B4E",
    tint: "#F8E2D2",
    ink: "#6B3514",
    on: "#17302C",
  },
  dawn: {
    main: "#F6B3A6",
    dark: "#8C3F4A",
    light: "#FDE0D9",
    shade: "#E58F86",
    tint: "#FBE1DB",
    ink: "#74303B",
    on: "#17302C",
  },
  mint: {
    main: "#97D6BE",
    dark: "#22604D",
    light: "#D5F0E5",
    shade: "#69B699",
    tint: "#DAF1E7",
    ink: "#1A5242",
    on: "#17302C",
  },
  plum: {
    main: "#B67BB0",
    dark: "#532552",
    light: "#E9CDE6",
    shade: "#965B90",
    tint: "#EFDCED",
    ink: "#4F214E",
    on: "#17302C",
  },
  sand: {
    main: "#E8CF9E",
    dark: "#77572A",
    light: "#F8ECD2",
    shade: "#CFAE72",
    tint: "#F6EAD0",
    ink: "#624519",
    on: "#17302C",
  },
} as const satisfies Record<string, Hue>;
export type HueName = keyof typeof HUES;

export interface Game {
  hue: HueName;
  /** Who comes along in this game. */
  host: Who;
  move?: "bob" | "roll" | "hop" | "sway";
  /** Where the object sits on the coin: x, y, scale. */
  place: readonly [number, number, number];
}

export const GAMES: Record<GameSlug, Game> = {
  attraversamento: {
    hue: "coral",
    host: "paolo",
    move: "bob",
    place: [4, 8, 0.94],
  },
  "rotonda-amici": {
    hue: "water",
    host: "laura",
    move: "roll",
    place: [5, 8, 0.95],
  },
  "banco-del-mercato": {
    hue: "leaf",
    host: "maria",
    move: "hop",
    place: [5, 6, 0.95],
  },
  cucina: {
    hue: "violet",
    host: "frank",
    move: "sway",
    place: [9, 4, 0.93],
  },
  pranzo: { hue: "sun", host: "paolo", place: [4, 2, 0.97] },
  montaggio: {
    hue: "pine",
    host: "rosa",
    move: "hop",
    place: [5, 2, 0.96],
  },
};

/** The try-outs' coins: a colour each, and where the object sits. */
export const TRIALS: Record<TrialSlug, Pick<Game, "hue" | "place">> = {
  orologio: { hue: "sky", place: [4, 6, 0.95] },
  "parola-giusta": { hue: "clay", place: [4, 6, 0.95] },
  ricordati: { hue: "dawn", place: [3, 4, 0.96] },
  binario: { hue: "mint", place: [6, 10, 0.92] },
  "festa-in-piazza": { hue: "plum", place: [10, 8, 0.89] },
  "altra-porta": { hue: "sand", place: [12, 10, 0.88] },
};

/** The colour and the place of any coin. */
export const coinOf = (slug: CoinSlug): Pick<Game, "hue" | "place"> =>
  isGameSlug(slug) ? GAMES[slug] : TRIALS[slug];

/** The colour of a game, its own or the water's for one the look does not know. */
export const hueOf = (slug: string): Hue =>
  HUES[hasCoin(slug) ? coinOf(slug).hue : "water"];
