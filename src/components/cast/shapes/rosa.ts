/** Rosa: a line. Tall, clear, precise, with a book and one finger raised. */
import {
  type Arm,
  type Person,
  type Shape,
  box,
  cut,
  disc,
  dots,
  eyes,
  headband,
  line,
  mouth,
  sCurve,
  twoTone,
} from "./kit";

const skin = ["#A9693F", "#87492A"] as const;
const top = ["#4C7FE0", "#305DB8"] as const;
const hair = ["#C9C4D6", "#9D96B2"] as const;
const HEAD = "M-24 -14 A24 24 0 0 1 24 -14 V12 A24 26 0 0 1 -24 12 Z";
const HAIR = "M-41 -34 A41 41 0 1 1 41 -34 A41 41 0 1 1 -41 -34 Z";
const FRINGE = "M-27 -46 H27 V-15 C16 -26 -8 -28 -27 -13 Z";
const BODY =
  "M-15 -190 C-6 -194 6 -194 15 -190 C20 -170 18 -140 22 -116 C28 -88 34 -70 37 -54 C38 -47 34 -45 28 -45 H-28 C-34 -45 -38 -47 -37 -54 C-34 -70 -28 -88 -22 -116 C-18 -140 -20 -170 -15 -190 Z";
const F = 4;

const glass = (x: number): Shape => ({
  k: "box",
  x,
  y: -16,
  width: 25,
  height: 23,
  r: 8,
  fill: "none",
  stroke: "#FBC02D",
  w: 4.6,
});
const bookAtHip: Arm = {
  to: [0.12, 0.62],
  bend: -0.55,
  hand: "fist",
  holds: { what: "book", dx: -3, dy: -2, rot: 8 },
};
const bookDown: Arm = {
  to: [0.28, 0.9],
  bend: -0.12,
  hand: "fist",
  holds: { what: "book", dy: 6, rot: -4 },
};
const holding: Arm = { to: [-0.08, 0.42], bend: -0.6, hand: "fist" };

export const rosa: Person = {
  name: "Rosa",
  skin,
  top,
  low: top,
  shoe: "#F2685C",
  sole: "#C9463C",
  cuff: "#F2685C",
  sock: "#87492A",
  shoulder: [12, -181],
  reach: 84,
  armWidth: [14, 8.5],
  hand: 6.6,
  hip: [10, -52],
  legWidth: [10, 6.5],
  headAt: [1, -233],
  lift: 0,
  shoeSize: 0.82,
  sleeve: 0.8,
  bareLegs: true,
  body: [
    box(-6.5, -212, 13, 26, 5, skin[1]),
    twoTone(BODY, top, 7, -194, -30, 15),
    line("M-13 -192 C-6 -184 8 -184 14 -192", "#F2685C", 10),
    line("M4 -186 C14 -168 -2 -150 8 -128", "#F2685C", 12),
    dots("M4 -184 C14 -168 -2 -150 8 -130", 4.6, 10),
  ],
  rest: { mouth: "smile" },
  head: (face) => [
    twoTone(HAIR, hair, 16, -76, 8, 13),
    twoTone(HEAD, skin, 12, -40, 40, 7),
    cut(FRINGE, [
      box(-60, -60, 120, 80, 0, hair[0]),
      sCurve(16, -76, 8, 13, hair[1]),
    ]),
    ...(face.band ? headband(30, -28, F) : []),
    disc(-24, 16, 6, "#FBC02D"),
    disc(24, 16, 5.5, "#E09A12"),
    ...eyes(
      [
        [F - 13, -4],
        [F + 13, -4],
      ],
      face.eyes,
      3.8,
      4.8,
      face.look,
      undefined,
      3.8
    ),
    glass(F - 26.5),
    glass(F + 1.5),
    line(`M${F - 28} -8 H-27`, "#FBC02D", 4.6),
    line(`M${F + 1} 6 L${F + 6} 14 L${F} 15`, "#6E391F", 3.8),
    ...mouth(F, 23, face.mouth, 7, "#5A1F22", 4),
  ],
  legs: {
    stand: [
      { hip: -1, foot: [-8, 0], bend: 1, turn: 0, way: -1 },
      { hip: 1, foot: [12, 0], bend: -1, turn: 0, way: 1 },
    ],
    step: [
      { hip: -1, foot: [-22, -6], bend: -1, turn: 24, way: 1 },
      { hip: 1, foot: [24, -1], bend: -1, turn: -6, way: 1 },
    ],
    leap: [
      { hip: -1, foot: [-8, 0], bend: 1, turn: 0, way: -1 },
      { hip: 1, foot: [26, -8], bend: -1, turn: -24, way: 1 },
    ],
  },
  poses: {
    intro: {
      left: bookAtHip,
      right: { to: [0.52, -0.52], bend: 0.62, hand: "point", angle: -88 },
      lean: 1,
      tilt: 5,
      face: { brow: 2 },
    },
    wave: {
      left: bookDown,
      right: { to: [0.5, -0.56], bend: 0.6, hand: "open", angle: -82 },
      arm: "swing",
      tilt: 6,
    },
    explain: {
      left: bookAtHip,
      right: { to: [0.52, -0.62], bend: 0.62, hand: "point", angle: -88 },
      lean: 3,
      tilt: 8,
      face: { mouth: "open", look: 2 },
    },
    encourage: {
      left: bookAtHip,
      right: { to: [0.4, -0.5], bend: 0.7, hand: "point", angle: -128 },
      tilt: -10,
      face: { mouth: "o", look: 2 },
    },
    rest: {
      left: holding,
      right: holding,
      front: "both",
      tilt: 9,
      move: "breath",
      extra: "openBook",
      face: { eyes: "closed" },
    },
    celebrate: {
      left: bookDown,
      right: { to: [0.55, -0.42], bend: 0.6, hand: "thumb" },
      stance: "leap",
      lean: -2,
      tilt: 5,
      face: { eyes: "happy" },
    },
    walk: {
      left: bookAtHip,
      right: { to: [0.4, 0.72], bend: -0.4, hand: "fist" },
      stance: "step",
      move: "walk",
      lean: 2,
      tilt: 2,
    },
  },
  portrait: { tones: ["#C9E59F", "#A2CF69"], at: [65, 80], scale: 1.04 },
};
