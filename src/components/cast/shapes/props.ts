/** What the cast holds, in the same two flat tones, and the confetti of a good day. */
import {
  INK,
  type PropName,
  type Shape,
  box,
  dots,
  fill,
  group,
  line,
  n1,
  oval,
  twoTone,
} from "./kit";

type Held = (x: number, y: number, rot: number) => Shape;

export const HELD: Record<PropName, Held> = {
  cup: (x, y) =>
    group(
      [
        line(
          "M-6 -26 C-11 -33 -1 -37 -6 -44 M6 -26 C1 -33 11 -37 6 -44",
          "#FFFFFF",
          4
        ),
        line("M13 -8 C25 -10 25 7 12 6", "#FBC02D", 5),
        twoTone(
          "M-15 -18 H15 V2 C15 12 8 16 0 16 C-8 16 -15 12 -15 2 Z",
          ["#FBC02D", "#E09A12"],
          4,
          -19,
          17,
          4
        ),
        oval(0, -18, 15, 4, "#6E391F"),
      ],
      { transform: `translate(${n1(x + 5)} ${n1(y - 9)})` }
    ),
  book: (x, y, rot) =>
    group(
      [
        box(-15, -14, 30, 40, 4, "#F2685C"),
        box(-15, -14, 8, 40, 4, "#C9463C"),
        dots("M4 -5 V18", 4, 8),
      ],
      { transform: `translate(${n1(x)} ${n1(y)}) rotate(${rot})` }
    ),
  phone: (x, y) =>
    group(
      [
        box(-12, -24, 25, 42, 6, INK),
        box(-8, -19, 17, 30, 2.5, "#BFE6DF"),
        dots("M-3 6 C6 0 -4 -6 5 -13", 3.6, 7, "#12695F"),
      ],
      { transform: `translate(${n1(x)} ${n1(y - 12)}) rotate(10)` }
    ),
};

/** Rosa's book, open on the page she is reading. */
export const OPEN_BOOK: Shape = group(
  [
    fill(
      "M-34 -14 C-22 -21 -8 -20 0 -13 C8 -20 22 -21 34 -14 V18 C22 11 8 12 0 19 C-8 12 -22 11 -34 18 Z",
      "#F2685C"
    ),
    fill("M-30 -18 C-20 -24 -8 -23 0 -16 V13 C-8 7 -20 6 -30 12 Z", "#FFFFFF"),
    fill("M30 -18 C20 -24 8 -23 0 -16 V13 C8 7 20 6 30 12 Z", "#DDE6E8"),
    dots(
      "M-22 -9 C-16 -12 -10 -11 -7 -8 M-22 0 C-16 -3 -10 -2 -7 1",
      3.6,
      7,
      "#9FB0B4"
    ),
  ],
  { transform: "translate(0 -146)" }
);

export const CONFETTI: Shape[] = (
  [
    [-84, -150, -7, -7, "#F2685C"],
    [-52, -206, -3, -10, "#FBC02D"],
    [58, -208, 4, -10, "#CB3F6B"],
    [88, -158, 8, -7, "#4C7FE0"],
    [-92, -104, -10, -1, "#A9D16B"],
    [96, -108, 10, -2, "#F5803E"],
  ] as const
).map(([x, y, dx, dy, color]) => line(`M${x} ${y} l${dx} ${dy}`, color, 7));
