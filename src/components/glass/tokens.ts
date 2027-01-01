/**
 * The Lumentis palette and the three moments of the day (docs/DESIGN.md, "The palette").
 *
 * Every colour the person's room paints with is one of these or a transparency of one;
 * `src/app/glass.css` declares them as `--p-*` and a test holds the two together
 * (`palette.test.ts`). The values are the phone app's (`brain-trails-app`,
 * `docs/PALETTE.md` and `src/components/glass/tokens.ts`): change them in both or in
 * neither. The six games' coins and the five people keep their own colours, on purpose.
 */

export const TEXT_SIZES = ["normal", "large", "xlarge"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** The text scale a game is told (`init.text_scale`), per text size. */
export const GAME_TEXT_SCALE: Record<TextSize, number> = {
  normal: 1,
  large: 1.15,
  xlarge: 1.3,
};

export const PALETTE = {
  // the logo
  navy: "#435191",
  blue: "#83a7e3",
  sky: "#bad7f0",
  orange: "#eba651",
  cream: "#f5f1e5",
  night: "#10201c",
  // drawn from it
  ink: "#1c2548",
  navyDeep: "#343f78",
  slate: "#56608a",
  mist: "#dfeaf8",
  paper: "#fcf9f1",
  orangeLight: "#f6c877",
  // morning and day: a clear sky, the distance in blue, a green meadow, a pale sun
  clear: "#cfe6fa",
  haze: "#9fc3ec",
  meadow: "#c4e8b0",
  hill: "#93d0a0",
  sunPale: "#f9dc7a",
  wood: "#2f5f47",
  // on the land in our own drawings: a wood seen from afar, bare rock, trodden earth
  grove: "#74b98c",
  pine: "#3f7a5c",
  rock: "#e2cba6",
  rockDeep: "#c6a577",
  earth: "#9c7248",
  // sunset, kept soft: a peach sky, the land gone to lavender, a low sun
  peach: "#fde7c9",
  glow: "#f6c98f",
  lavender: "#b3c3f0",
  lavenderDeep: "#8ea6e6",
  sunLow: "#f4a261",
  // night: the same land with the light out, and a moon
  dusk: "#17223f",
  duskFar: "#22305a",
  duskHill: "#1c3a4a",
  duskMeadow: "#24485a",
  duskPaper: "#111a33",
  moon: "#f3e6b8",
  star: "#fff8ea",
  // said, never decorated with. No red: red beside green is lost on many eyes, so a
  // problem is told by its mark and its words, in a deep amber
  warm: "#8a4b12",
  alarm: "#d98a2b",
  // the phone app paints with these too (its `COLOURS`) without a name of their own
  white: "#ffffff",
  inkSoft: "#333f6b",
  starSoft: "#e0e6f2",
  slateLight: "#a9b8d6",
  warmLight: "#ffe0d8",
  shadow: "#000614",
} as const;
export type PaletteName = keyof typeof PALETTE;

/** The three moments of the day the landscape is painted in. */
export const SCENES_ORDER = ["morning", "sunset", "night"] as const;
export type Scene = (typeof SCENES_ORDER)[number];

/** What one landscape is painted with, as names of the palette. */
export interface SceneColours {
  sky: PaletteName;
  far: PaletteName;
  hill: PaletteName;
  meadow: PaletteName;
  sun: PaletteName;
  onSky: PaletteName;
}

// One landscape for every place, so that moving between them changes nothing but the
// words; it changes with the hour instead, three times a day.
export const SCENES: Record<Scene, SceneColours> = {
  morning: {
    sky: "clear",
    far: "haze",
    hill: "hill",
    meadow: "meadow",
    sun: "sunPale",
    onSky: "ink",
  },
  sunset: {
    sky: "peach",
    far: "glow",
    hill: "lavenderDeep",
    meadow: "lavender",
    sun: "sunLow",
    onSky: "ink",
  },
  night: {
    sky: "dusk",
    far: "duskFar",
    hill: "duskHill",
    meadow: "duskMeadow",
    sun: "moon",
    onSky: "star",
  },
};

/** The moment an hour (0 to 23) belongs to. */
export function sceneAt(hour: number): Scene {
  if (hour < 5 || hour >= 21) return "night";
  return hour >= 17 ? "sunset" : "morning";
}
