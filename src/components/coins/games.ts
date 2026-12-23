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
} as const satisfies Record<string, Hue>;
export type HueName = keyof typeof HUES;

export interface Game {
  hue: HueName;
  /** Who comes along in this game. */
  host: Who;
  move?: "bob" | "roll" | "hop" | "sway";
  /** Where the object sits on the coin: x, y, scale. */
  place: readonly [number, number, number];
  /** How the object is nudged on the game's page. */
  page: readonly [number, number];
}

export const GAMES: Record<GameSlug, Game> = {
  attraversamento: {
    hue: "coral",
    host: "paolo",
    move: "bob",
    place: [4, 8, 0.94],
    page: [-4, 18],
  },
  "rotonda-amici": {
    hue: "water",
    host: "laura",
    move: "roll",
    place: [5, 8, 0.95],
    page: [0, 14],
  },
  "banco-del-mercato": {
    hue: "leaf",
    host: "maria",
    move: "hop",
    place: [5, 6, 0.95],
    page: [0, 26],
  },
  cucina: {
    hue: "violet",
    host: "frank",
    move: "sway",
    place: [9, 4, 0.93],
    page: [2, 8],
  },
  pranzo: { hue: "sun", host: "paolo", place: [4, 2, 0.97], page: [0, 12] },
  montaggio: {
    hue: "pine",
    host: "rosa",
    move: "hop",
    place: [5, 2, 0.96],
    page: [0, 16],
  },
};

/** The colour of a game, its own or the water's for one the look does not know. */
export const hueOf = (slug: string): Hue =>
  HUES[isGameSlug(slug) ? GAMES[slug].hue : "water"];
