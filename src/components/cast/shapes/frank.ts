/** Frank: an oval. A large head full of ideas, braces, a moustache. */
import {
  INK,
  type Arm,
  type Face,
  type Person,
  type Shape,
  box,
  brow,
  cut,
  disc,
  dots,
  eyes,
  fill,
  group,
  headband,
  line,
  mouth,
  oval,
  ring,
  sCurve,
  twoTone,
} from "./kit";

const skin = ["#F8C9A6", "#EDA985"] as const;
const top = ["#F5803E", "#D9602A"] as const;
const low = ["#24507A", "#183A5C"] as const;
const HEAD =
  "M-47 -16 C-47 -44 -27 -55 0 -55 C27 -55 47 -44 47 -16 C47 16 34 48 0 48 C-34 48 -47 16 -47 -16 Z";
const BODY =
  "M-20 -112 H20 C28 -112 30 -98 30 -84 C31 -74 28 -64 25 -58 H-25 C-28 -64 -31 -74 -30 -84 C-30 -98 -28 -112 -20 -112 Z";
/** The way the head is turned. */
const F = 5;

const onHip: Arm = { to: [0.3, 0.66], bend: -0.8, hand: "fist" };
const onKnee: Arm = { to: [0.55, 0.62], bend: -0.4, hand: "fist" };
const high: Arm = { to: [1.02, -0.42], bend: 0.42, hand: "open" };

const TRUNK: Shape[] = [
  cut(BODY, [
    box(-90, -130, 180, 64, 0, top[0]),
    sCurve(10, -114, -62, 9, top[1]),
    box(-90, -63, 180, 40, 0, low[0]),
    sCurve(4, -63, -40, 1, low[1]),
  ]),
  dots(
    "M-14 -109 C-19 -92 -10 -80 -14 -66 M14 -109 C19 -92 10 -80 14 -66",
    5,
    9.5
  ),
];

/** `F` is how far the head is turned: 0 looks straight at you. */
const head = (face: Face, F: number): Shape[] => [
  oval(49, -6, 13, 21, "#D5DFE2", -12),
  group([line("M2 -53 C-8 -66 10 -78 16 -66", "#FFFFFF", 7)], {
    motion: "curl",
    origin: [4, -52],
  }),
  disc(46, 14, 9, skin[1]),
  twoTone(HEAD, skin, 27, -60, 52, 16),
  ...(face.band ? headband(47, -30, F) : []),
  oval(-49, -6, 14, 22, "#FFFFFF", 12),
  disc(-45, 15, 10, skin[0]),
  brow(F - 19, -25 - face.brow, 8, -12, "#FFFFFF", 8),
  brow(F + 19, -26 - face.brow, 8, 10, "#FFFFFF", 8),
  ring(F - 18, -4, 15, "#FFFFFF", INK, 4.5),
  ring(F + 18, -4, 15, "#FFFFFF", INK, 4.5),
  line(`M${F - 3} -5 H${F + 3} M${F - 33} -6 L-43 -9`, INK, 4.5),
  ...eyes(
    [
      [F - 18, -3],
      [F + 18, -3],
    ],
    face.eyes,
    5.4,
    6.8,
    face.look
  ),
  // the moustache smiles for him
  ...(face.mouth === "smile" ? [] : mouth(F, 27, face.mouth, 11)),
  fill(
    `M${F} 17 C${F - 9} 8 ${F - 31} 9 ${F - 41} 29 C${F - 29} 40 ${F - 9} 37 ${F} 28 C${F + 9} 37 ${F + 29} 40 ${F + 41} 29 C${F + 31} 9 ${F + 9} 8 ${F} 17 Z`,
    "#FFFFFF"
  ),
  disc(F + 1, 11, 9.5, "#EF8A66"),
];

export const frank: Person = {
  name: "Frank",
  skin,
  top,
  low,
  shoe: "#FFFFFF",
  sole: "#C9D5D8",
  cuff: "#FFFFFF",
  sock: "#F2685C",
  shoulder: [20, -101],
  reach: 62,
  armWidth: [16, 11.5],
  hand: 8.2,
  hip: [12, -66],
  legWidth: [27, 14],
  headAt: [3, -155],
  lift: 12,
  shoeSize: 1,
  sleeve: 0.46,
  body: TRUNK,
  rest: { mouth: "open" },
  head: (face) => head(face, F),
  legs: {
    stand: [
      { hip: 1, foot: [20, 0], bend: -1, turn: 0, shaded: true, way: 1 },
      { hip: -1, foot: [-17, 0], bend: 1, turn: 0, way: -1 },
    ],
    step: [
      { hip: -1, foot: [-34, -8], bend: -1, turn: 34, shaded: true, way: 1 },
      { hip: 1, foot: [32, -1], bend: -1, turn: -8, way: 1 },
    ],
    leap: [
      { hip: 1, foot: [50, -38], bend: -1, turn: -34, shaded: true, way: 1 },
      { hip: -1, foot: [-36, -10], bend: -1, turn: 30, way: 1 },
    ],
  },
  poses: {
    intro: {
      left: onHip,
      right: { to: [1, -0.42], bend: 0.42, hand: "open" },
      arm: "swing",
      lean: -3,
      tilt: -7,
      face: { mouth: "open" },
    },
    wave: {
      left: onHip,
      right: { to: [1, -0.5], bend: 0.42, hand: "open" },
      arm: "wave",
      lean: -3,
      tilt: -8,
      face: { mouth: "open" },
    },
    explain: {
      left: onHip,
      right: { to: [1, -0.12], bend: 0.22, hand: "point" },
      arm: "swing",
      lean: 3,
      tilt: 5,
      face: { mouth: "open", look: 3 },
    },
    encourage: {
      left: { to: [0.86, -0.02], bend: 0.45, hand: "open", angle: 205 },
      right: { to: [0.86, -0.02], bend: 0.45, hand: "open", angle: -25 },
      tilt: -10,
      face: { eyes: "wink", mouth: "smile", brow: 3 },
    },
    rest: {
      left: onKnee,
      right: onKnee,
      stance: "sit",
      sink: 54,
      move: "breath",
      face: { eyes: "closed", mouth: "smile" },
    },
    celebrate: {
      left: high,
      right: high,
      stance: "leap",
      move: "jump",
      lean: -4,
      tilt: 6,
      extra: "confetti",
      face: { eyes: "happy", mouth: "big", brow: 4 },
    },
    walk: {
      left: { to: [0.62, 0.52], bend: -0.4, hand: "fist" },
      right: { to: [0.72, 0.28], bend: -0.5, hand: "fist" },
      stance: "step",
      move: "walk",
      lean: 4,
      tilt: -3,
      face: { mouth: "open" },
    },
    stop: {
      left: onHip,
      right: { to: [0.98, -0.3], bend: 0.4, hand: "open", angle: -84 },
      lean: -3,
      tilt: -4,
      face: { brow: 3, mouth: "smile", look: 2, band: true },
    },
    breathe: {
      left: onKnee,
      right: onKnee,
      stance: "sit",
      sink: 54,
      move: "breath",
      face: { eyes: "closed", mouth: "smile", band: true },
    },
  },
  portrait: { tones: ["#9ED8E6", "#6FBFD3"], at: [64, 73], scale: 0.98 },
};

/** An upper arm at rest, seen from the front: the sleeve, its white cuff, the skin. */
const sleeve = (side: -1 | 1): Shape[] => {
  const x = (v: number) => side * v;
  const tone = side === -1 ? 0 : 1;
  return [
    fill(
      `M${x(43.5)} -78.4 C${x(47.2)} -67.5 ${x(48.1)} -54.6 ${x(44.8)} -44.5 L${x(35.2)} -47.5 C${x(37.5)} -55.6 ${x(36.4)} -65.1 ${x(32.6)} -74.5 Z`,
      skin[0]
    ),
    disc(x(20), -101, 8.5, top[tone]),
    fill(
      `M${x(24.6)} -108.1 C${x(33.7)} -101.5 ${x(41.2)} -90.2 ${x(44.9)} -78.9 L${x(31.3)} -74 C${x(27.6)} -83.1 ${x(22.3)} -90.1 ${x(15.4)} -93.9 Z`,
      top[tone]
    ),
    line(`M${x(44.2)} -78.7 L${x(32)} -74.2`, "#FFFFFF", 4.3),
  ];
};

/**
 * Frank straight on, down to the waist, wearing the headband: where its four points
 * touch (`components/moments/HeadbandFit.tsx`). Same units as every figure.
 */
export const FRANK_FRONT: Shape[] = [
  ...sleeve(-1),
  ...sleeve(1),
  ...TRUNK,
  group(
    head({ eyes: "open", mouth: "smile", brow: 0, look: 0, band: true }, 0),
    { transform: "translate(0 -155)" }
  ),
];
