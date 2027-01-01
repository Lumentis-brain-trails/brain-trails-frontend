/** Paolo: a square. Solid, somebody to count on, the loudest cheer of the five. */
import {
  type Arm,
  type Person,
  box,
  brow,
  cut,
  disc,
  dots,
  eyes,
  headband,
  mouth,
  sCurve,
  twoTone,
} from "./kit";

const skin = ["#E8AE80", "#CF8C5C"] as const;
const top = ["#2F9C68", "#1F7A50"] as const;
const low = ["#26343F", "#18232C"] as const;
const hair = ["#46545E", "#323E47"] as const;
const HEAD =
  "M-37 -24 Q-37 -44 -17 -44 H17 Q37 -44 37 -24 V20 Q37 40 17 40 H-17 Q-37 40 -37 20 Z";
const BEARD =
  "M-40 -4 C-34 10 -24 13 -10 12 C-2 10 12 10 22 13 C32 12 37 6 40 -4 V30 Q40 56 14 56 H-14 Q-40 56 -40 30 Z";
const HAIR =
  "M-41 -20 V-40 Q-41 -58 -23 -58 H20 Q42 -58 41 -38 V-20 Q34 -22 34 -30 H-32 Q-34 -22 -41 -20 Z";
const BODY =
  "M-66 -132 C-66 -166 -48 -180 -18 -180 H18 C48 -180 66 -166 66 -132 V-74 C66 -62 62 -56 56 -56 H-56 C-62 -56 -66 -62 -66 -74 Z";
const F = 6;

const onHip: Arm = { to: [0.2, 0.58], bend: -0.9, hand: "fist" };
const overHead: Arm = { to: [-0.42, -1.36], bend: 0.42, hand: "fist" };
const high: Arm = { to: [0.5, -0.98], bend: 0.38, hand: "fist" };

export const paolo: Person = {
  name: "Paolo",
  skin,
  top,
  low,
  shoe: "#FBC02D",
  sole: "#D98F0C",
  cuff: "#FBC02D",
  sock: "#FFFFFF",
  shoulder: [47, -150],
  reach: 92,
  armWidth: [42, 25],
  hand: 14.5,
  hip: [28, -66],
  legWidth: [58, 31],
  headAt: [6, -203],
  lift: 14,
  shoeSize: 1.5,
  sleeve: 0.8,
  body: [
    cut(BODY, [
      box(-90, -190, 180, 128, 0, top[0]),
      sCurve(20, -182, -62, 22, top[1]),
      box(-90, -64, 180, 40, 0, "#FBC02D"),
      sCurve(20, -64, -50, 2, "#E09A12"),
    ]),
    dots("M4 -160 C20 -132 -12 -100 4 -70", 6.5, 13),
  ],
  rest: { mouth: "big" },
  head: (face) => [
    disc(38, 0, 9, skin[1]),
    twoTone(HEAD, skin, 22, -46, 42, 9),
    twoTone(BEARD, hair, 20, -6, 58, 9),
    twoTone(HAIR, hair, 22, -60, -18, 5),
    disc(-39, 1, 10, skin[0]),
    ...(face.band ? headband(39, -31, F) : []),
    brow(F - 15, -17 - face.brow, 8, -8, hair[1], 7),
    brow(F + 15, -18 - face.brow, 8, 8, hair[1], 7),
    ...eyes(
      [
        [F - 15, -3],
        [F + 15, -3],
      ],
      face.eyes,
      5.4,
      7.2,
      face.look
    ),
    box(F - 10, 5, 22, 13, 6.5, "#D98A5E"),
    ...mouth(F, 25, face.mouth, 11, "#FFFFFF", 5),
  ],
  legs: {
    stand: [
      { hip: 1, foot: [37, 0], bend: -1, turn: 0, shaded: true, way: 1 },
      { hip: -1, foot: [-33, 0], bend: 1, turn: 0, way: -1 },
    ],
    step: [
      { hip: -1, foot: [-64, -10], bend: -1, turn: 36, shaded: true, way: 1 },
      { hip: 1, foot: [62, -2], bend: -1, turn: -10, way: 1 },
    ],
    leap: [
      { hip: 1, foot: [72, -26], bend: -1, turn: -26, shaded: true, way: 1 },
      { hip: -1, foot: [-44, -2], bend: 1, turn: 0, way: -1 },
    ],
  },
  poses: {
    intro: {
      left: onHip,
      right: { to: [0.42, -0.62], bend: 0.75, hand: "fist" },
      stance: "step",
      move: "walk",
      lean: 5,
      face: { band: true, look: 2 },
    },
    wave: {
      left: onHip,
      right: { to: [0.62, -0.86], bend: 0.36, hand: "open" },
      arm: "wave",
      lean: -3,
      tilt: -4,
      face: { brow: 2 },
    },
    explain: {
      left: { to: [0.46, -0.34], bend: 0.7, hand: "open" },
      right: { to: [0.46, -0.4], bend: 0.7, hand: "thumb" },
      lean: 1,
      tilt: 4,
      face: { brow: 3, look: 2 },
    },
    encourage: {
      left: onHip,
      right: { to: [0.5, -0.5], bend: 0.7, hand: "fist" },
      arm: "swing",
      lean: -2,
      tilt: 6,
      face: { eyes: "wink", mouth: "open" },
    },
    rest: {
      left: overHead,
      right: overHead,
      front: "none",
      lean: -5,
      tilt: -5,
      move: "breath",
      face: { eyes: "closed", mouth: "smile" },
    },
    celebrate: {
      left: high,
      right: high,
      stance: "leap",
      move: "jump",
      tilt: 5,
      face: { eyes: "happy", brow: 4 },
    },
    walk: {
      left: { to: [0.3, 0.8], bend: -0.5, hand: "fist" },
      right: { to: [0.42, 0.62], bend: -0.6, hand: "fist" },
      stance: "step",
      move: "walk",
      lean: 4,
      face: { look: 2 },
    },
  },
  portrait: { tones: ["#F9A79B", "#F08577"], at: [65, 70], scale: 1.02 },
};
