/** Laura: a triangle. Well planted, straight to the point, a bag across the shoulder. */
import {
  type Arm,
  type Person,
  box,
  brow,
  cut,
  disc,
  dots,
  eyes,
  fill,
  headband,
  line,
  mouth,
  sCurve,
  soft,
  twoTone,
} from "./kit";

const skin = ["#F2BC90", "#DB9767"] as const;
const top = ["#FBC02D", "#E09A12"] as const;
const low = ["#3C74AE", "#285685"] as const;
const hair = ["#9A4A24", "#743215"] as const;
const HEAD =
  "M-33 -26 C-33 -44 33 -44 33 -26 C35 4 24 28 7 39 C2 42 -4 41 -9 37 C-27 23 -35 2 -33 -26 Z";
const HAIR =
  "M-41 14 C-46 -30 -34 -58 4 -58 C34 -58 46 -34 44 -4 C40 -14 34 -20 26 -23 C10 -24 -4 -30 -12 -42 C-15 -20 -28 -2 -41 14 Z";
const BODY =
  "M-18 -134 H18 C24 -134 26 -128 27 -120 L40 -74 C41 -66 40 -62 37 -62 H-37 C-40 -62 -41 -66 -40 -74 L-27 -120 C-26 -128 -24 -134 -18 -134 Z";
const STRAP = "M15 -130 C10 -104 -14 -92 -36 -72";
const F = 5;

const onBag: Arm = { to: [0.3, 0.66], bend: -0.8, hand: "fist" };

export const laura: Person = {
  name: "Laura",
  skin,
  top,
  low,
  shoe: "#FFFFFF",
  sole: "#D5DDE0",
  cuff: "#FFFFFF",
  sock: "#F2BC90",
  shoulder: [17, -123],
  reach: 64,
  armWidth: [18, 11.5],
  hand: 8.2,
  hip: [19, -72],
  legWidth: [41, 17],
  headAt: [3, -168],
  lift: 8,
  shoeSize: 1.08,
  sleeve: 0.8,
  body: [
    box(-7, -142, 14, 14, 5, skin[1]),
    cut(BODY, [
      box(-90, -150, 180, 80, 0, top[0]),
      sCurve(8, -136, -70, 10, top[1]),
      sCurve(8, -70, -46, 3, top[1]),
    ]),
    line(STRAP, hair[1], 9),
    dots(STRAP, 4.4, 9.5),
    box(-56, -80, 34, 27, 9, hair[1]),
    box(-56, -80, 34, 13, 6, hair[0]),
    disc(-39, -66, 3.2, "#FFFFFF"),
  ],
  rest: { mouth: "smirk" },
  head: (face) => [
    soft("M30 -40 L52 26 L16 32 Z", hair[1]),
    soft("M-34 -34 L-54 46 L-8 34 Z", hair[0]),
    twoTone(HEAD, skin, 20, -44, 42, 8),
    twoTone(HAIR, hair, 24, -60, 16, 4),
    ...(face.band ? headband(42, -33, F) : []),
    brow(F - 15, -14, 6.5, -6, hair[1], 4.6),
    brow(F + 15, -19 - face.brow, 6.5, 6, hair[1], 4.6),
    disc(F - 22, 14, 6.5, "#EE9F78"),
    disc(F + 23, 14, 5.5, "#CF8456"),
    ...eyes(
      [
        [F - 14, 0],
        [F + 14, 0],
      ],
      face.eyes,
      5.4,
      7.2,
      face.look + 1,
      skin[0]
    ),
    fill(`M${F - 1} 5 L${F + 9} 15 L${F - 2} 15 Z`, "#DB8B5C"),
    ...mouth(F, 23, face.mouth, 9, "#7E2530"),
  ],
  legs: {
    stand: [
      { hip: 1, foot: [31, 0], bend: -1, turn: 0, shaded: true, way: 1 },
      { hip: -1, foot: [-22, 0], bend: 1, turn: 0, way: -1 },
    ],
    step: [
      { hip: -1, foot: [-46, -9], bend: -1, turn: 34, shaded: true, way: 1 },
      { hip: 1, foot: [44, -1], bend: -1, turn: -8, way: 1 },
    ],
    leap: [
      { hip: 1, foot: [52, -18], bend: -1, turn: -26, shaded: true, way: 1 },
      { hip: -1, foot: [-34, -3], bend: -1, turn: 10, way: 1 },
    ],
  },
  poses: {
    intro: {
      left: onBag,
      right: {
        to: [0.6, -0.3],
        bend: 0.6,
        hand: "fist",
        holds: { what: "phone" },
      },
      lean: -3,
      tilt: -6,
      face: { look: 3 },
    },
    wave: {
      left: onBag,
      right: { to: [0.95, -0.52], bend: 0.42, hand: "open" },
      arm: "wave",
      lean: 5,
      tilt: 4,
      face: { mouth: "open" },
    },
    explain: {
      left: onBag,
      right: { to: [0.98, 0.06], bend: 0.3, hand: "open" },
      arm: "swing",
      lean: -5,
      tilt: -7,
      face: { mouth: "open", look: 3 },
    },
    encourage: {
      left: { to: [0.9, 0.02], bend: 0.4, hand: "open", angle: 205 },
      right: { to: [0.9, 0.02], bend: 0.4, hand: "open", angle: -25 },
      lean: 2,
      tilt: -10,
      face: { eyes: "wink", brow: 3 },
    },
    rest: {
      left: onBag,
      right: onBag,
      move: "breath",
      tilt: 3,
      face: { eyes: "closed", mouth: "smile" },
    },
    celebrate: {
      left: onBag,
      right: { to: [0.72, -0.42], bend: 0.5, hand: "thumb" },
      stance: "step",
      move: "walk",
      lean: 6,
      tilt: 4,
      face: { eyes: "wink", mouth: "big" },
    },
    walk: {
      left: onBag,
      right: { to: [0.6, 0.5], bend: -0.45, hand: "fist" },
      stance: "step",
      move: "walk",
      lean: 4,
      tilt: 2,
    },
  },
  portrait: { tones: ["#CDBBF2", "#AB93E3"], at: [65, 72], scale: 1 },
};
