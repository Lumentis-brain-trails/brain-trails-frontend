/** Maria: a circle. Soft and welcoming, a bun, a cup always within reach. */
import {
  type Arm,
  type Person,
  brow,
  cut,
  disc,
  dots,
  eyes,
  fill,
  headband,
  mouth,
  oval,
  twoTone,
} from "./kit";

const skin = ["#FAD2BA", "#EFB396"] as const;
const top = ["#CB3F6B", "#A32A54"] as const;
const low = ["#3B3F75", "#2A2D58"] as const;
const hair = ["#E3E7F0", "#B9C1D4"] as const;
const HEAD = "M-45 0 A45 45 0 1 1 45 0 A45 45 0 1 1 -45 0 Z";
const BUN = "M-31 -58 A19 19 0 1 1 7 -58 A19 19 0 1 1 -31 -58 Z";
const CAP = "M-49 -2 A49 49 0 1 1 49 -2 A49 49 0 1 1 -49 -2 Z";
const BODY =
  "M-57 -52 C-57 -82 -32 -96 0 -96 C32 -96 57 -82 57 -52 C57 -26 40 -14 0 -14 C-40 -14 -57 -26 -57 -52 Z";
const F = 6;

const onHip: Arm = { to: [0.22, 0.72], bend: -0.7, hand: "fist" };
const high: Arm = { to: [0.8, -0.62], bend: 0.4, hand: "open" };

export const maria: Person = {
  name: "Maria",
  skin,
  top,
  low,
  shoe: "#3B3F75",
  sole: "#23264C",
  cuff: "#FFFFFF",
  sock: "#EFB396",
  shoulder: [38, -72],
  reach: 50,
  armWidth: [23, 14],
  hand: 8.2,
  hip: [18, -24],
  legWidth: [12, 8],
  headAt: [2, -124],
  lift: 10,
  shoeSize: 0.92,
  sleeve: 0.8,
  bareLegs: true,
  body: [
    twoTone(BODY, top, 6, -98, -12, 17),
    dots("M6 -88 C22 -66 -10 -44 6 -21", 6, 12),
  ],
  rest: { mouth: "smile" },
  head: (face) => [
    twoTone(BUN, hair, -6, -80, -36, 7),
    twoTone(HEAD, skin, 29, -46, 46, 13),
    cut(CAP, [
      fill(
        "M-52 14 C-46 -12 -12 -6 8 -38 C16 -16 36 -14 52 -2 L52 -60 H-52 Z",
        hair[0]
      ),
      fill("M8 -38 C16 -16 36 -14 52 -2 L52 -60 H16 Z", hair[1]),
    ]),
    ...(face.band ? headband(47, -28, F) : []),
    disc(F - 26, 17, 8.5, "#F59C86"),
    disc(F + 24, 17, 8, "#EB8A74"),
    brow(F - 16, -10 - face.brow, 5.5, -10, hair[1], 4.6),
    brow(F + 16, -10 - face.brow, 5.5, 10, "#9AA5BD", 4.6),
    ...eyes(
      [
        [F - 16, 4],
        [F + 16, 4],
      ],
      face.eyes,
      5,
      6.6,
      face.look
    ),
    oval(F + 1, 12, 5, 4.2, "#EF9A7E"),
    ...mouth(F, 21, face.mouth, 9, "#A32A54"),
    disc(-43, 18, 5.5, "#FFFFFF"),
  ],
  legs: {
    stand: [
      { hip: -1, foot: [-15, 0], bend: 1, turn: 0, way: -1 },
      { hip: 1, foot: [19, 0], bend: -1, turn: 0, way: 1 },
    ],
    step: [
      { hip: -1, foot: [-24, -5], bend: 1, turn: 22, way: 1 },
      { hip: 1, foot: [26, 0], bend: -1, turn: -6, way: 1 },
    ],
    leap: [
      { hip: -1, foot: [-20, -2], bend: 1, turn: 0, way: -1 },
      { hip: 1, foot: [30, -8], bend: -1, turn: -22, way: 1 },
    ],
  },
  poses: {
    intro: {
      left: onHip,
      right: {
        to: [0.86, -0.22],
        bend: 0.4,
        hand: "fist",
        holds: { what: "cup" },
      },
      tilt: -6,
    },
    wave: {
      left: onHip,
      right: { to: [0.86, -0.5], bend: 0.42, hand: "open" },
      arm: "wave",
      tilt: -7,
    },
    explain: {
      left: onHip,
      right: { to: [1, 0.1], bend: 0.3, hand: "open" },
      arm: "swing",
      tilt: 5,
      face: { mouth: "open", look: 3 },
    },
    encourage: {
      left: { to: [-0.72, 0.22], bend: -0.4, hand: "open", angle: -20 },
      right: { to: [-0.62, 0.3], bend: -0.42, hand: "fist" },
      front: "both",
      tilt: -9,
      face: { eyes: "happy" },
    },
    rest: {
      left: { to: [-0.55, 0.42], bend: -0.42, hand: "fist" },
      right: {
        to: [-0.28, 0.3],
        bend: -0.55,
        hand: "fist",
        holds: { what: "cup", dx: -12, dy: 3 },
      },
      front: "both",
      tilt: 4,
      move: "breath",
      face: { eyes: "closed" },
    },
    celebrate: {
      left: high,
      right: high,
      stance: "leap",
      tilt: 6,
      face: { eyes: "happy", mouth: "big" },
    },
    walk: {
      left: { to: [0.5, 0.66], bend: -0.4, hand: "fist" },
      right: { to: [0.62, 0.5], bend: -0.4, hand: "fist" },
      stance: "step",
      move: "walk",
      lean: 3,
      tilt: -4,
    },
  },
  portrait: { tones: ["#FBD66B", "#F0B93A"], at: [65, 80], scale: 0.98 },
};
