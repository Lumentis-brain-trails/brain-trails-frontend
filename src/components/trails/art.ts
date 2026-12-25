/**
 * The six small pictures of "Why trails", as data: a mountain and two hills,
 * the sun, the trail drawn in dots, brambles, and the marks people leave on a trail. No renderer here, so
 * the webapp and the phone app draw the very same shapes (this file is copied
 * as it is between the two; change it in both).
 *
 * Every picture is 320 by 170. A `clear` trail is one people walk; a `faint`
 * one is closing. Colours belong to whoever draws.
 */
export const TRAIL_ART_SIZE = { width: 320, height: 170 } as const;

export type TrailCard =
  "walked" | "preferred" | "brambles" | "upkeep" | "often" | "honest";

/** The cards in the order they are read. */
export const TRAIL_CARDS: readonly TrailCard[] = [
  "walked",
  "preferred",
  "brambles",
  "upkeep",
  "often",
  "honest",
];

export interface TrailScene {
  /** Whether the sun is up over the far hill. */
  sun: boolean;
  /** Dotted lines, as SVG path data. */
  trails: { d: string; kind: "clear" | "faint" }[];
  /** Where a tuft of brambles grows, and how large (1 is the usual size). */
  brambles: { x: number; y: number; size: number }[];
  /** A waymark post, a cairn of three stones, or a signpost at a fork. */
  marks: { x: number; y: number; kind: "post" | "cairn" | "sign" }[];
}

/**
 * The ground every picture shares, back to front: the mountain the trail
 * climbs (every trail's end lies on it), a far hill and a near one.
 */
export const TRAIL_HILLS = {
  mountain: "M30 170 C90 60 170 18 250 22 S310 30 320 36 V170 Z",
  far: "M0 112 C60 72 122 62 190 86 S290 72 320 60 V170 H0 Z",
  near: "M0 142 C80 112 150 152 220 126 S300 120 320 132 V170 H0 Z",
} as const;

/** Where the sun stands when it is up: over the open sky, clear of the mountain. */
export const TRAIL_SUN = { cx: 52, cy: 52, r: 19 } as const;

const START = "M20 160 C70 150 80 120 130 118";
const MIDDLE = "M130 118 C165 116 200 110 215 85";
const END = "M215 85 C232 68 270 60 300 52";
const WHOLE = `${START} C165 116 200 110 215 85 C232 68 270 60 300 52`;
const LOW_BRANCH = "M130 118 C150 135 190 140 230 132 S285 118 305 112";
const HIGH_BRANCH = "M215 85 C200 70 170 62 140 58";

export const TRAIL_SCENES: Record<TrailCard, TrailScene> = {
  walked: {
    sun: true,
    trails: [{ d: WHOLE, kind: "clear" }],
    brambles: [],
    marks: [],
  },
  preferred: {
    sun: false,
    trails: [
      { d: WHOLE, kind: "clear" },
      { d: LOW_BRANCH, kind: "clear" },
      { d: HIGH_BRANCH, kind: "clear" },
    ],
    brambles: [],
    marks: [{ x: 130, y: 118, kind: "cairn" }],
  },
  brambles: {
    sun: false,
    trails: [
      { d: START, kind: "clear" },
      { d: MIDDLE, kind: "faint" },
      { d: END, kind: "faint" },
      { d: LOW_BRANCH, kind: "faint" },
    ],
    brambles: [
      { x: 168, y: 118, size: 1 },
      { x: 204, y: 100, size: 1.2 },
      { x: 246, y: 70, size: 1 },
      { x: 188, y: 142, size: 0.9 },
      { x: 262, y: 128, size: 1.1 },
    ],
    marks: [],
  },
  upkeep: {
    sun: true,
    trails: [{ d: WHOLE, kind: "clear" }],
    brambles: [{ x: 250, y: 132, size: 0.8 }],
    marks: [
      { x: 78, y: 132, kind: "post" },
      { x: 152, y: 116, kind: "post" },
      { x: 226, y: 74, kind: "post" },
    ],
  },
  often: {
    sun: false,
    trails: [{ d: WHOLE, kind: "clear" }],
    brambles: [],
    marks: [
      { x: 58, y: 150, kind: "cairn" },
      { x: 150, y: 114, kind: "cairn" },
      { x: 250, y: 62, kind: "cairn" },
    ],
  },
  honest: {
    sun: true,
    trails: [
      { d: START, kind: "clear" },
      { d: MIDDLE, kind: "clear" },
      { d: END, kind: "faint" },
      { d: "M215 85 C238 96 272 100 302 98", kind: "faint" },
    ],
    brambles: [],
    marks: [{ x: 215, y: 85, kind: "sign" }],
  },
};

/** The three strokes of a tuft of brambles rooted at (x, y), as path data. */
export function brambleStrokes(x: number, y: number, size: number): string[] {
  const s = (n: number) => Math.round(n * size * 10) / 10;
  return [
    `M${x - s(6)} ${y} q${-s(3)} ${-s(9)} ${-s(9)} ${-s(13)}`,
    `M${x} ${y} q${-s(1)} ${-s(11)} ${s(2)} ${-s(18)}`,
    `M${x + s(6)} ${y} q${s(4)} ${-s(8)} ${s(10)} ${-s(12)}`,
    `M${x - s(2)} ${y - s(8)} q${s(5)} ${-s(3)} ${s(9)} ${s(1)}`,
  ];
}
