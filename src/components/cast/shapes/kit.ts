/**
 * The drawing language of the cast: a figure is a list of plain shapes, never a file.
 *
 * A character changes pose and expression, so it cannot be an exported picture
 * (docs/DESIGN.md, "The glass look"). Everything here returns data - arrays of `Shape` -
 * that `ShapeTree` turns into SVG. No outline, gloss, gradient or cast shadow exists in
 * the language on purpose: two flat tones parted by an S are all a body may have.
 *
 * Units: x = 0 is the middle of the figure, y = 0 the ground, up is negative; one scale
 * for all five, so their heights compare when they stand together.
 */

/** The dark of eyes, glasses and the phone. */
export const INK = "#17302C";

/** The looping movements a group may have; the keyframes live in `cast.module.css`. */
export type Motion =
  | "wave"
  | "swing"
  | "nod"
  | "bob"
  | "jump"
  | "breath"
  | "walk"
  | "curl"
  | "eye";

export type Shape =
  | { k: "path"; d: string; fill: string; edge?: number }
  | { k: "line"; d: string; stroke: string; w: number }
  | { k: "dots"; d: string; stroke: string; w: number; gap: number }
  | {
      k: "circle";
      x: number;
      y: number;
      r: number;
      fill: string;
      stroke?: string;
      w?: number;
    }
  | {
      k: "oval";
      x: number;
      y: number;
      rx: number;
      ry: number;
      fill: string;
      rot?: number;
    }
  | {
      k: "box";
      x: number;
      y: number;
      width: number;
      height: number;
      r: number;
      fill: string;
      stroke?: string;
      w?: number;
    }
  | {
      k: "group";
      of: Shape[];
      transform?: string;
      motion?: Motion;
      origin?: readonly [number, number];
    }
  | { k: "cut"; shape: string; of: Shape[] };

/** One decimal is a tenth of a unit: below what anybody sees, and a stable string. */
export const n1 = (v: number): number => Math.round(v * 10) / 10;
/** Coordinates as a path writes them. */
export const at = (...v: number[]): string => v.map(n1).join(" ");

export const fill = (d: string, color: string): Shape => ({
  k: "path",
  d,
  fill: color,
});
/** A filled path with its corners rounded by a stroke of the same colour (`edge` wide). */
export const soft = (d: string, color: string, edge = 7): Shape => ({
  k: "path",
  d,
  fill: color,
  edge,
});
export const line = (d: string, stroke: string, w: number): Shape => ({
  k: "line",
  d,
  stroke,
  w,
});
export const disc = (
  x: number,
  y: number,
  r: number,
  color: string
): Shape => ({ k: "circle", x: n1(x), y: n1(y), r: n1(r), fill: color });
export const ring = (
  x: number,
  y: number,
  r: number,
  color: string,
  stroke: string,
  w: number
): Shape => ({ k: "circle", x, y, r, fill: color, stroke, w });
export const oval = (
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  rot?: number
): Shape => ({
  k: "oval",
  x: n1(x),
  y: n1(y),
  rx: n1(rx),
  ry: n1(ry),
  fill: color,
  rot,
});
export const box = (
  x: number,
  y: number,
  width: number,
  height: number,
  r: number,
  color: string
): Shape => ({ k: "box", x, y, width, height, r, fill: color });
/** The dotted trail: everybody wears it (braces, buttons, zip, scarf, strap). */
export const dots = (
  d: string,
  w = 5,
  gap = 10,
  stroke = "#FFFFFF"
): Shape => ({ k: "dots", d, stroke, w, gap });
export const group = (
  of: Shape[],
  more: Omit<Extract<Shape, { k: "group" }>, "k" | "of"> = {}
): Shape => ({ k: "group", of, ...more });
/** Keep `of` inside `shape`. */
export const cut = (shape: string, of: Shape[]): Shape => ({
  k: "cut",
  shape,
  of,
});

/** The S of the mark: everything to the right of it takes the second tone. */
export function sCurve(
  x: number,
  y0: number,
  y1: number,
  bend: number,
  color: string
): Shape {
  const h = y1 - y0;
  return fill(
    `M${at(x, y0)} C${at(x + bend, y0 + h * 0.3, x - bend, y0 + h * 0.62, x, y1)} L200 ${y1} L200 ${y0} Z`,
    color
  );
}

/** A shape in its two flat tones, parted by the S. */
export const twoTone = (
  shape: string,
  [light, dark]: Tones,
  x: number,
  y0: number,
  y1: number,
  bend: number
): Shape =>
  cut(shape, [
    box(-300, -320, 600, 640, 0, light),
    sCurve(x, y0, y1, bend, dark),
  ]);

/** The lit tone and the shaded one. */
export type Tones = readonly [string, string];

export type Eyes = "open" | "happy" | "closed" | "wink";
export type Mouth = "smile" | "smirk" | "open" | "big" | "o";

/** What a face is doing. */
export interface Face {
  eyes: Eyes;
  mouth: Mouth;
  /** How far the brows are raised. */
  brow: number;
  /** Where the pupils look, in units to the right. */
  look: number;
  /** Wearing the headband. */
  band: boolean;
}

/** The coins' dark eyes: one point of light, or a line when they smile or rest. */
export function eyes(
  points: readonly (readonly [number, number])[],
  mode: Eyes,
  rx: number,
  ry: number,
  look = 0,
  lid?: string,
  w = 4.4
): Shape[] {
  return points.map(([x, y], i) => {
    const m = mode === "wink" ? (i === 1 ? "happy" : "open") : mode;
    if (m === "happy")
      return line(
        `M${at(x - rx - 1.5, y + 2.5)} Q${at(x, y - ry - 1.5)} ${at(x + rx + 1.5, y + 2.5)}`,
        INK,
        w
      );
    if (m === "closed")
      return line(
        `M${at(x - rx - 1.5, y - 1)} Q${at(x, y + ry)} ${at(x + rx + 1.5, y - 1)}`,
        INK,
        w
      );
    const c = x + look;
    const eye = [
      oval(c, y, rx, ry, INK),
      disc(c + rx * 0.36, y - ry * 0.36, rx * 0.38, "#FFFFFF"),
    ];
    if (lid)
      eye.push(
        fill(
          `M${at(c - rx - 2, y - ry - 3)} H${n1(c + rx + 2)} V${n1(y - ry * 0.5)} H${n1(c - rx - 2)} Z`,
          lid
        ),
        line(
          `M${at(c - rx - 1.5, y - ry * 0.5)} H${n1(c + rx + 1.5)}`,
          INK,
          3.2
        )
      );
    return group(eye, { motion: "eye" });
  });
}

/** A mouth centred on `x`, its upper line on `y`. */
export function mouth(
  x: number,
  y: number,
  mode: Mouth,
  w = 10,
  color = INK,
  stroke = 4.4
): Shape[] {
  if (mode === "open" || mode === "big") {
    const W = w * (mode === "open" ? 1 : 1.3);
    const H = W * (mode === "open" ? 1.05 : 1.2);
    const d = `M${at(x - W, y)} H${n1(x + W)} C${at(x + W, y + H * 0.75, x + W * 0.55, y + H, x, y + H)} C${at(x - W * 0.55, y + H, x - W, y + H * 0.75, x - W, y)} Z`;
    return [
      fill(d, "#7E2530"),
      cut(d, [
        box(n1(x - W), y - 2, n1(2 * W), n1(H * 0.32 + 2), 0, "#FFFFFF"),
        oval(x, y + H * 1.02, W * 0.62, H * 0.36, "#F2685C"),
      ]),
    ];
  }
  if (mode === "o") return [oval(x, y + 5, 5, 6, "#7E2530")];
  if (mode === "smirk")
    return [
      line(
        `M${at(x - w * 0.9, y + 1)} C${at(x - w * 0.3, y + 8, x + w * 0.7, y + 7, x + w * 1.1, y - 3)}`,
        color,
        stroke
      ),
    ];
  return [
    line(
      `M${at(x - w, y)} Q${at(x, y + w * 0.95)} ${at(x + w, y)}`,
      color,
      stroke
    ),
  ];
}

/** An eyebrow: a short ribbon of half length `l`, turned by `rot`. */
export const brow = (
  x: number,
  y: number,
  l: number,
  rot: number,
  color: string,
  w: number
): Shape =>
  group([line(`M${x - l} ${y} H${x + l}`, color, w)], {
    transform: `rotate(${rot} ${x} ${y})`,
  });

/** The headband: one white ribbon, its sensor and two contacts. */
export const headband = (half: number, y: number, f: number): Shape[] => [
  line(
    `M${-half} ${y + 9} C${Math.round(-half * 0.6)} ${y - 6} ${Math.round(half * 0.6)} ${y - 6} ${half} ${y + 9}`,
    "#FFFFFF",
    11
  ),
  box(f - 9, y - 6, 18, 8, 4, "#4C7FE0"),
  disc(f - 19, y - 1, 2.6, "#FBC02D"),
  disc(f + 19, y - 1, 2.6, "#FBC02D"),
];

export type HandShape = "fist" | "open" | "point" | "thumb";
export type PropName = "cup" | "book" | "phone";

/** Where an arm goes: data, so a pose can be read and corrected without drawing. */
export interface Arm {
  /** The hand from the shoulder, in arm lengths: outwards, then down. */
  to: readonly [number, number];
  /** The side the elbow bends to (its sign); the length decides how much. */
  bend: number;
  hand: HandShape;
  /** The hand's own angle in degrees; the forearm's when absent. */
  angle?: number;
  /** What it holds, with an offset from the hand and a turn. */
  holds?: { what: PropName; dx?: number; dy?: number; rot?: number };
}

export type Stance = "stand" | "step" | "leap" | "sit";

/** One leg of a stance: where the foot is, how it bends, how the shoe is turned. */
export interface Leg {
  /** -1 the left hip, 1 the right one. */
  hip: -1 | 1;
  foot: readonly [number, number];
  bend: -1 | 1;
  /** The shoe's turn in degrees. */
  turn: number;
  /** In the shaded tone (the leg behind). */
  shaded?: boolean;
  /** The way the shoe points. */
  way: -1 | 1;
}

/** A pose: two arms, a stance, a lean, and the face that goes with it. */
export interface PoseShape {
  left: Arm;
  right: Arm;
  lean?: number;
  tilt?: number;
  stance?: Stance;
  /** How far the body sinks (sitting). */
  sink?: number;
  move?: "bob" | "jump" | "breath" | "walk";
  /** The movement of the right arm. */
  arm?: "wave" | "swing";
  /** Which arms are drawn over the head: the right one behind by default. */
  front?: "both" | "none";
  extra?: "openBook" | "confetti";
  face?: Partial<Face>;
}

/** Everything that makes one person: proportions, colours, body, head, poses. */
export interface Person {
  name: string;
  skin: Tones;
  top: Tones;
  low: Tones;
  shoe: string;
  sole: string;
  cuff: string;
  /** The sock, or the bare leg under a skirt. */
  sock: string;
  shoulder: readonly [number, number];
  /** Arm reach; the ribbon itself is a tenth longer, so it always bends. */
  reach: number;
  /** Arm width at the shoulder and at the wrist. */
  armWidth: readonly [number, number];
  hand: number;
  hip: readonly [number, number];
  /** Leg width at the thigh and at the ankle. */
  legWidth: readonly [number, number];
  /** The head's centre. */
  headAt: readonly [number, number];
  /** How far the body is lifted off its hips. */
  lift: number;
  shoeSize: number;
  /** How far down the arm the sleeve goes (0 to 1). */
  sleeve: number;
  /** Bare legs under a skirt instead of trousers. */
  bareLegs?: boolean;
  body: Shape[];
  head: (face: Face) => Shape[];
  /** Mouth when nothing else is asked. */
  rest: Partial<Face>;
  legs: Partial<Record<Stance, Leg[]>>;
  poses: Record<BasePose, PoseShape> & Partial<Record<ExtraPose, PoseShape>>;
  /** The round portrait: the disc's two tones, where the head sits, how large. */
  portrait: { tones: Tones; at: readonly [number, number]; scale: number };
}

/** The poses everybody has. */
export type BasePose =
  "intro" | "wave" | "explain" | "encourage" | "rest" | "celebrate";
/** The poses only some have; `poseOf` answers with the nearest base pose otherwise. */
export type ExtraPose = "walk" | "stop" | "breathe";
