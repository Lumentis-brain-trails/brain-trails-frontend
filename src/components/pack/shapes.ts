/**
 * The backpack the days played fill, as data: eight packs of one family,
 * each holding everything the one before it held, and the tent that stands beside
 * the last. No renderer here: `Pack.tsx` paints these shapes in the app and
 * `scripts/pack-picture.mjs` writes the very same ones as an SVG to look at, so a
 * picture of the packs cannot drift from the packs.
 *
 * The drawing language is the app's flat art (the flag on its hill, the mark):
 * few rounded shapes, one ink outline of even weight, colours by their name in
 * `PALETTE` and no other. A pack is drawn in one of two states (`PackState`):
 * `full`, every shape in its colour, or `outline`, the same lines in the ink with
 * the paper inside them. A closed shape is filled with the paper it lies on and
 * not left empty, so that what stands behind it (a bottle behind its pocket) does
 * not show through.
 *
 * Units: one family box for all eight, x to the right and y down, the ground at
 * `GROUND`. A higher level is a taller pack with more around it, so the packs
 * compare when they stand in a row. This file imports nothing at run time.
 *
 * The same file as the phone app's `src/components/pack/shapes.ts`: change it in both.
 */
import type { PALETTE } from "@/components/glass/tokens";
import type { Gear, PackLevel, PackState } from "@/lib/streak";

/** A colour by its name in the palette: a shape never writes one of its own. */
export type PackTone = Extract<
  keyof typeof PALETTE,
  | "navy"
  | "blue"
  | "sky"
  | "mist"
  | "orange"
  | "orangeLight"
  | "sunPale"
  | "cream"
  | "hill"
  | "grove"
  | "rock"
  | "rockDeep"
  | "earth"
>;

export interface PackShape {
  /** SVG path data, in the family's units. */
  d: string;
  /** A closed shape: its colour when the pack is in full colour. */
  fill?: PackTone;
  /** An open line: its colour when in full colour (`ink` is the outline's). */
  line?: PackTone | "ink";
  /** A line's weight, as a multiple of the outline's. */
  w?: number;
  /** A shape with a hole (a coil of rope). */
  holed?: true;
  /** A detail for a large drawing: left out where it would be a smudge. */
  fine?: true;
}

/** Shapes, back to front, and the box that holds them with their outline. */
export interface PackArt {
  box: Box;
  shapes: PackShape[];
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where every pack stands. */
export const GROUND = 94;

/** The outline's weight in the family's units, on a drawing large enough for it. */
export const LINE = 2;
/** The outline is never thinner than this many points, however small the pack. */
export const LINE_MIN_POINTS = 1.25;
/** Under this many points per unit, the `fine` shapes are left out. */
export const FINE_FROM = 0.75;

/** The outline's weight, in units, for a pack drawn at `scale` points per unit. */
export function lineAt(scale: number): number {
  return Math.max(LINE, LINE_MIN_POINTS / scale);
}

/** The shapes drawn at `scale` points per unit: all of them, or all but the fine. */
export function shapesAt(art: PackArt, scale: number): PackShape[] {
  return scale >= FINE_FROM
    ? art.shapes
    : art.shapes.filter((shape) => !shape.fine);
}

/** What a renderer gives a shape: resolved by `paintOf` for either state. */
export interface PackPaint {
  d: string;
  /** A colour, or `none` for an open line. */
  fill: string;
  stroke: string;
  strokeWidth: number;
  evenOdd: boolean;
}

/**
 * How a shape is painted. `colour` turns a tone into the palette's value, `ink`
 * is the outline (the day's ink, the night's star) and `paper` what the pack lies
 * on. In outline every line is the ink's and every closed shape holds the paper.
 */
export function paintOf(
  shape: PackShape,
  state: PackState,
  line: number,
  c: { colour: (tone: PackTone) => string; ink: string; paper: string }
): PackPaint {
  const open = shape.fill === undefined;
  const full = state === "full";
  const tone = shape.line ?? "ink";
  return {
    d: shape.d,
    fill: open ? "none" : full ? c.colour(shape.fill as PackTone) : c.paper,
    stroke: open && full && tone !== "ink" ? c.colour(tone) : c.ink,
    strokeWidth: Math.round(line * (shape.w ?? 1) * 100) / 100,
    evenOdd: shape.holed === true,
  };
}

// ---------------------------------------------------------------------------
// the drawing kit
// ---------------------------------------------------------------------------

/** One decimal: below what anybody sees, and a stable string. */
const n = (v: number): number => Math.round(v * 10) / 10;
/** Coordinates as a path writes them. */
const p = (...v: number[]): string => v.map(n).join(" ");

/** A piece of a pack: its shapes and how far they reach (x0, y0, x1, y1). */
interface Piece {
  shapes: PackShape[];
  reach: [number, number, number, number];
}

/** A rectangle with round corners. */
function rounded(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): string {
  return (
    `M${p(x + r, y)} H${n(x + w - r)} A${p(r, r)} 0 0 1 ${p(x + w, y + r)} ` +
    `V${n(y + h - r)} A${p(r, r)} 0 0 1 ${p(x + w - r, y + h)} ` +
    `H${n(x + r)} A${p(r, r)} 0 0 1 ${p(x, y + h - r)} ` +
    `V${n(y + r)} A${p(r, r)} 0 0 1 ${p(x + r, y)} Z`
  );
}

/** An oval, as two arcs. */
function oval(cx: number, cy: number, rx: number, ry: number): string {
  return (
    `M${p(cx - rx, cy)} A${p(rx, ry)} 0 0 1 ${p(cx + rx, cy)} ` +
    `A${p(rx, ry)} 0 0 1 ${p(cx - rx, cy)} Z`
  );
}

/** A pack's body: where its sides, top and foot are, and how round its shoulders. */
interface Frame {
  l: number;
  r: number;
  t: number;
  b: number;
  /** Where the flap ends at the sides; it hangs a little lower in the middle. */
  flap: number;
  shoulder: number;
}

const DAY: Frame = { l: 24, r: 56, t: 52, b: GROUND, flap: 66, shoulder: 13 };
const HIKING: Frame = {
  l: 23,
  r: 57,
  t: 37,
  b: GROUND,
  flap: 54,
  shoulder: 14,
};
/** The trekking pack stands on its rolled mat. */
const TREKKING: Frame = { l: 22, r: 58, t: 27, b: 84, flap: 45, shoulder: 14 };

const middle = (f: Frame) => (f.l + f.r) / 2;

// ---------------------------------------------------------------------------
// the pieces
// ---------------------------------------------------------------------------

/** Level 1: a cloth sack, gathered at the neck by a drawstring tied in a bow. */
function sack(): Piece {
  return {
    shapes: [
      // the gathered cloth above the cord
      {
        d: "M33.5 61 L30 51.5 C32.6 53.6 34.6 50.6 37 52.6 C39 50.4 41 50.4 43 52.6 C45.4 50.6 47.4 53.6 50 51.5 L46.5 61 Z",
        fill: "rock",
      },
      // the bag
      {
        d: "M33.5 61 C27 67 22 76 23 85.5 C23.6 91 28 94 34 94 H46 C52 94 56.4 91 57 85.5 C58 76 53 67 46.5 61 Z",
        fill: "rock",
      },
      // a fold of the cloth
      {
        d: "M29.5 78 C31 84 34 88 38 89.5",
        line: "rockDeep",
        w: 0.8,
        fine: true,
      },
      // the drawstring round the neck, its knot and its two ends
      { d: "M33 61 H47", line: "navy", w: 1.5 },
      { d: "M40 62 C36.6 65.4 35.2 69.4 36.4 74.4", line: "navy", w: 0.9 },
      { d: "M40 62 C43.4 65 45.4 68 44.6 72", line: "navy", w: 0.9 },
      { d: oval(40, 61.6, 2.1, 2.1), fill: "navy", fine: true },
    ],
    reach: [22.8, 50.4, 57.2, GROUND],
  };
}

/** The loop a pack is lifted by. */
function handle(f: Frame): Piece {
  const c = middle(f);
  return {
    shapes: [
      {
        d: `M${p(c - 5.5, f.t + 1.5)} C${p(c - 5.5, f.t - 6, c + 5.5, f.t - 6, c + 5.5, f.t + 1.5)}`,
        line: "ink",
      },
    ],
    reach: [c - 5.5, f.t - 4.2, c + 5.5, f.t],
  };
}

/** How round a pack's foot is. */
const FOOT = 7;

/** The body's outline from its left foot, over the shoulders, to its right side. */
function shoulders(f: Frame): string {
  const s = f.shoulder;
  return (
    `V${n(f.t + s)} A${p(s, s)} 0 0 1 ${p(f.l + s, f.t)} H${n(f.r - s)} ` +
    `A${p(s, s)} 0 0 1 ${p(f.r, f.t + s)}`
  );
}

/** The foot of the body, from its right side round to its left. */
function foot(f: Frame): string {
  return (
    `V${n(f.b - FOOT)} A${p(FOOT, FOOT)} 0 0 1 ${p(f.r - FOOT, f.b)} H${n(f.l + FOOT)} ` +
    `A${p(FOOT, FOOT)} 0 0 1 ${p(f.l, f.b - FOOT)}`
  );
}

/**
 * The body with its front pocket, and the flap over its top (apart, so that what
 * hangs from the flap is drawn under its edge). A larger pack (`base`) has a foot
 * of stronger cloth, to be put down on stones.
 */
function body(
  f: Frame,
  pocket: { up: number; high: number },
  base: boolean
): { shell: Piece; flap: Piece } {
  const c = middle(f);
  const shapes: PackShape[] = [
    { d: `M${p(f.l, f.b - FOOT)} ${shoulders(f)} ${foot(f)} Z`, fill: "blue" },
  ];
  if (base)
    shapes.push({
      d: `M${p(f.l, f.b - 9.5)} H${n(f.r)} ${foot(f)} Z`,
      fill: "navy",
    });
  shapes.push(
    {
      d: rounded(f.l + 5, f.b - pocket.up, f.r - f.l - 10, pocket.high, 4),
      fill: "sky",
    },
    // the pocket's zip
    {
      d: `M${p(f.l + 9, f.b - pocket.up + 4.5)} H${n(f.r - 9)}`,
      line: "ink",
      w: 0.6,
      fine: true,
    }
  );
  return {
    shell: { shapes, reach: [f.l, f.t, f.r, f.b] },
    flap: {
      shapes: [
        {
          d: `M${p(f.l, f.flap)} ${shoulders(f)} V${n(f.flap)} Q${p(c, f.flap + 9, f.l, f.flap)} Z`,
          fill: "navy",
        },
      ],
      reach: [f.l, f.t, f.r, f.flap + 4.5],
    },
  };
}

/** The day pack's one clasp, where the flap closes. */
function clasp(f: Frame): Piece {
  const c = middle(f);
  return {
    shapes: [{ d: rounded(c - 3.5, f.flap + 0.8, 7, 8, 2), fill: "orange" }],
    reach: [c - 3.5, f.flap, c + 3.5, f.flap + 9],
  };
}

/**
 * A larger pack closes with two straps that hang from its flap, each with its
 * buckle: the straps go under the flap's edge, the buckles over them.
 */
function buckles(f: Frame, to: number): { straps: Piece; clasps: Piece } {
  const c = middle(f);
  const at = [c - 8.5, c + 8.5];
  return {
    straps: {
      shapes: at.map((x) => ({
        d: rounded(x - 2.7, f.flap - 2, 5.4, to - f.flap + 1, 2.4),
        fill: "navy" as const,
      })),
      reach: [c - 11.2, f.flap, c + 11.2, to],
    },
    clasps: {
      shapes: at.map((x) => ({
        d: rounded(x - 3.9, to - 7.6, 7.8, 4.4, 1.4),
        fill: "orange" as const,
      })),
      reach: [c - 12.4, to - 7.6, c + 12.4, to - 3.2],
    },
  };
}

/** Level 3: a bottle of water in a pocket at the pack's right side. */
function bottle(f: Frame): { flask: Piece; pocket: Piece } {
  const x = f.r + 1.6;
  return {
    flask: {
      shapes: [
        { d: rounded(x + 2, f.b - 31, 4.6, 6, 1.2), fill: "navy" },
        { d: rounded(x, f.b - 26.5, 8.6, 21, 3), fill: "hill" },
      ],
      reach: [x, f.b - 31, x + 8.6, f.b - 5.5],
    },
    pocket: {
      shapes: [
        {
          d: `M${p(f.r, f.b - 14.5)} H${n(f.r + 11.5)} V${n(f.b - 6)} A4 4 0 0 1 ${p(f.r + 7.5, f.b - 2)} H${n(f.r)} Z`,
          fill: "blue",
        },
      ],
      reach: [f.r, f.b - 14.5, f.r + 11.5, f.b - 2],
    },
  };
}

/**
 * Level 4: a lamp hung from the pack's left shoulder, lit. Its light is the glass
 * itself, in the day's pale sun.
 */
function lamp(f: Frame): Piece {
  const cx = f.l - 5.6;
  const y = f.t + 3.5;
  return {
    shapes: [
      // the wire it hangs by, from the shoulder
      {
        d: `M${p(cx, y)} C${p(cx, y - 5.5, f.l + 1, f.t + 0.5, f.l + 4.5, f.t + 4)}`,
        line: "ink",
        w: 0.8,
      },
      { d: rounded(cx - 4.3, y + 2.4, 8.6, 9.4, 2.4), fill: "sunPale" },
      {
        d: `M${p(cx - 2.6, y)} H${n(cx + 2.6)} L${p(cx + 4.8, y + 3.2)} H${n(cx - 4.8)} Z`,
        fill: "navy",
      },
      { d: rounded(cx - 5, y + 11, 10, 3, 1), fill: "navy" },
    ],
    reach: [cx - 5, f.t + 1, f.l + 4.5, y + 14],
  };
}

/** Level 5: a walking pole leaning on the pack, its grip at the shoulder. */
function pole(f: Frame): Piece {
  const base = f.r + 18.5;
  const head = f.r + 14;
  const top = f.t - 3;
  // the grip follows the shaft's lean
  const lean = (base - head) / (GROUND - top);
  const at = (y: number) => head + (y - top) * lean;
  return {
    shapes: [
      {
        d: `M${p(base, GROUND)} L${p(at(top + 8), top + 8)}`,
        line: "ink",
        w: 1.15,
      },
      { d: `M${p(base - 3.8, GROUND - 6.5)} H${n(base + 2.8)}`, line: "ink" },
      {
        d:
          `M${p(at(top) - 2.4, top)} H${n(at(top) + 2.4)} ` +
          `L${p(at(top + 11) + 2.4, top + 11)} H${n(at(top + 11) - 2.4)} Z`,
        fill: "orange",
      },
    ],
    reach: [head - 2.4, top, base + 2.8, GROUND],
  };
}

/**
 * Level 6: what keeps a trail open, in a pocket at the pack's left side: a small
 * saw for the brambles, and shears, their blades up.
 */
function tools(f: Frame): { saw: Piece; shears: Piece; pocket: Piece } {
  const l = f.l;
  const b = f.b;
  // the saw stands next to the pack, its teeth down its outer edge
  let teeth = "";
  for (let y = b - 29; y < b - 15.5; y += 3.5)
    teeth += ` L${p(l - 7.4, y + 1.75)} L${p(l - 5.6, y + 3.5)}`;
  // the shears stand outside it; their blades and handles cross at the pin
  const pin = l - 14;
  return {
    saw: {
      shapes: [
        {
          d: `M${p(l - 1.4, b - 13)} V${n(b - 30)} Q${p(l - 1.8, b - 35, l - 5.6, b - 29)}${teeth} V${n(b - 13)} Z`,
          fill: "mist",
        },
      ],
      reach: [l - 7.4, b - 34, l - 1.4, b - 13],
    },
    shears: {
      shapes: [
        // the two handles, going down into the pocket
        {
          d: `M${p(pin - 1.4, b - 25.4)} L${p(pin + 1.6, b - 24.6)} L${p(pin + 4.6, b - 13)} L${p(pin + 1.4, b - 13)} Z`,
          fill: "orange",
        },
        {
          d: `M${p(pin + 1.4, b - 25.4)} L${p(pin - 1.6, b - 24.6)} L${p(pin - 4.6, b - 13)} L${p(pin - 1.4, b - 13)} Z`,
          fill: "orange",
        },
        // the two blades, open
        {
          d: `M${p(pin - 1.9, b - 23.6)} L${p(pin - 5, b - 36.4)} L${p(pin + 1.9, b - 26.2)} Z`,
          fill: "sky",
        },
        {
          d: `M${p(pin + 1.9, b - 23.6)} L${p(pin + 5, b - 36.4)} L${p(pin - 1.9, b - 26.2)} Z`,
          fill: "sky",
        },
        { d: oval(pin, b - 25.2, 1.1, 1.1), fill: "navy", fine: true },
      ],
      reach: [pin - 5, b - 36.4, pin + 5, b - 13],
    },
    pocket: {
      shapes: [
        {
          d: `M${p(l, b - 14.5)} H${n(l - 20.4)} V${n(b - 6)} A4 4 0 0 0 ${p(l - 16.4, b - 2)} H${n(l)} Z`,
          fill: "blue",
        },
      ],
      reach: [l - 20.4, b - 14.5, l, b - 2],
    },
  };
}

/** Level 7: a coil of rope hung at the pack's right shoulder. */
function rope(f: Frame): Piece {
  const cx = f.r + 3.5;
  const cy = f.t + 17;
  return {
    shapes: [
      {
        d: `${oval(cx, cy, 7.6, 9.6)} ${oval(cx, cy, 2.8, 4.8)}`,
        fill: "rock",
        holed: true,
      },
      { d: oval(cx, cy, 5.2, 7.2), line: "rockDeep", w: 0.6, fine: true },
      { d: rounded(cx - 2.6, cy - 11.4, 5.2, 5.6, 1.4), fill: "navy" },
    ],
    reach: [cx - 7.6, cy - 11.4, cx + 7.6, cy + 9.6],
  };
}

/** Level 7: a mat rolled under the pack, held by two straps. */
function mat(f: Frame): { roll: Piece; straps: Piece } {
  const c = middle(f);
  const x = f.l - 4.5;
  const w = f.r - f.l + 9;
  const straps: PackShape[] = [c - 9, c + 9].map((at) => ({
    d: `M${p(at, f.b - 0.5)} V${n(GROUND - 0.6)}`,
    line: "ink",
    w: 0.9,
  }));
  return {
    roll: {
      shapes: [
        { d: rounded(x, f.b - 1.5, w, GROUND - f.b + 1.5, 5.6), fill: "grove" },
        // the roll's end, seen as it winds
        {
          d: `M${p(x + 6.4, f.b + 1.4)} A3.6 3.6 0 1 0 ${p(x + 6.4, f.b + 8)}`,
          line: "ink",
          w: 0.6,
          fine: true,
        },
      ],
      reach: [x, f.b - 1.5, x + w, GROUND],
    },
    straps: { shapes: straps, reach: [c - 9, f.b - 0.5, c + 9, GROUND] },
  };
}

/** Level 8: a pennant in our orange, on a stick behind the pack's top. */
function pennant(f: Frame): Piece {
  const stick = f.l + 6.5;
  const top = f.t - 23;
  return {
    shapes: [
      {
        d: `M${p(stick + 0.8, f.t + 2)} L${p(stick, top + 0.4)}`,
        line: "ink",
        w: 0.9,
      },
      {
        d: `M${p(stick, top)} L${p(stick + 13.5, top + 4.6)} L${p(stick + 0.3, top + 9.6)} Z`,
        fill: "orange",
      },
    ],
    reach: [stick, top - 0.4, stick + 13.5, f.t + 2],
  };
}

/** Level 8: the tent, rolled and strapped on top of the pack. */
function rolledTent(f: Frame): Piece {
  const c = middle(f);
  const y = f.t - 11;
  const straps: PackShape[] = [c - 7.5, c + 7.5].map((at) => ({
    d: `M${p(at, y + 0.6)} V${n(y + 11.8)}`,
    line: "navy",
    w: 1.2,
  }));
  return {
    shapes: [
      { d: rounded(f.l + 3.5, y, f.r - f.l - 7, 12.4, 6), fill: "orangeLight" },
      ...straps,
    ],
    reach: [f.l + 3.5, y, f.r - 3.5, y + 12.4],
  };
}

// ---------------------------------------------------------------------------
// the eight packs
// ---------------------------------------------------------------------------

/** The pieces of a level, back to front. */
function pieces(level: PackLevel): Piece[] {
  if (level === 1) return [sack()];
  const f = level <= 4 ? DAY : level <= 6 ? HIKING : TREKKING;
  const large = level >= 5;
  const pocket = large ? { up: 27, high: 14.5 } : { up: 18, high: 13 };
  const water = level >= 3 ? bottle(f) : null;
  const upkeep = level >= 6 ? tools(f) : null;
  const rolled = level >= 7 ? mat(f) : null;
  const main = body(f, pocket, large);
  const closing = large ? buckles(f, f.b - pocket.up + 1.5) : null;
  const list: (Piece | null | false)[] = [
    handle(f),
    level >= 8 && pennant(f),
    water && water.flask,
    water && water.pocket,
    upkeep && upkeep.shears,
    upkeep && upkeep.saw,
    upkeep && upkeep.pocket,
    rolled && rolled.roll,
    main.shell,
    closing && closing.straps,
    main.flap,
    closing ? closing.clasps : clasp(f),
    level >= 4 && lamp(f),
    level >= 7 && rope(f),
    rolled && rolled.straps,
    level >= 8 && rolledTent(f),
    large && pole(f),
  ];
  return list.filter((piece): piece is Piece => Boolean(piece));
}

/** Room round the shapes for their outline, at any size it is drawn. */
const MARGIN = 2.2;

function boxOf(list: Piece[]): Box {
  const x0 = Math.min(...list.map((piece) => piece.reach[0])) - MARGIN;
  const y0 = Math.min(...list.map((piece) => piece.reach[1])) - MARGIN;
  const x1 = Math.max(...list.map((piece) => piece.reach[2])) + MARGIN;
  const y1 = Math.max(...list.map((piece) => piece.reach[3])) + MARGIN;
  return { x: n(x0), y: n(y0), w: n(x1 - x0), h: n(y1 - y0) };
}

function artOf(list: Piece[]): PackArt {
  return { box: boxOf(list), shapes: list.flatMap((piece) => piece.shapes) };
}

export const PACK_LEVELS: readonly PackLevel[] = [1, 2, 3, 4, 5, 6, 7, 8];

/** Every pack, made once. */
const ART = new Map<PackLevel, PackArt>(
  PACK_LEVELS.map((level) => [level, artOf(pieces(level))])
);

/** The pack of a level, in its own box (as tight as its shapes). */
export function packArt(level: PackLevel): PackArt {
  return ART.get(level) as PackArt;
}

/** The box that holds any of the eight: packs drawn in it stand on one ground. */
export const FAMILY_BOX: Box = (() => {
  const boxes = PACK_LEVELS.map((level) => packArt(level).box);
  const x0 = Math.min(...boxes.map((box) => box.x));
  const y0 = Math.min(...boxes.map((box) => box.y));
  const x1 = Math.max(...boxes.map((box) => box.x + box.w));
  const y1 = Math.max(...boxes.map((box) => box.y + box.h));
  return { x: x0, y: y0, w: n(x1 - x0), h: n(y1 - y0) };
})();

/** The widest a pack is for its height, of all eight: what a row keeps room for. */
export const WIDEST_FOR_HEIGHT = Math.max(
  ...PACK_LEVELS.map((level) => packArt(level).box.w / packArt(level).box.h)
);

// ---------------------------------------------------------------------------
// the tent
// ---------------------------------------------------------------------------

/**
 * The tent that stands beside the last pack: a ridge tent seen from its door, the
 * door open and a lamp lit inside. Its own units, the ground at `TENT_GROUND`.
 */
export const TENT_GROUND = 80;
export const TENT_ART: PackArt = {
  box: { x: -6, y: 1, w: 142, h: 82 },
  shapes: [
    // the guy lines and their pegs
    { d: "M40 9 L0 74", line: "ink", w: 0.6 },
    { d: "M104 15 L132 70", line: "ink", w: 0.6 },
    { d: "M-3 71 L2 78", line: "ink", w: 0.9 },
    { d: "M134 67 L130 74", line: "ink", w: 0.9 },
    // the roof, running back from the ridge, and the band along its foot
    { d: "M40 9 L104 15 L126 80 H72 Z", fill: "navy" },
    { d: "M64.3 63 L120.2 63 L126 80 H72 Z", fill: "sky" },
    // the front
    { d: "M40 9 L8 80 H72 Z", fill: "blue" },
    // the open door: the light inside
    { d: "M40 27 L21 80 H59 Z", fill: "sunPale" },
    // the lamp hung from the ridge
    { d: "M40 27 V41", line: "ink", w: 0.6, fine: true },
    { d: oval(40, 45, 4, 4), fill: "orange", fine: true },
    // the door's two halves, tied back
    { d: "M40 27 L21 80 H13.5 C19 62 28 42 40 27 Z", fill: "orange" },
    { d: "M40 27 L59 80 H66.5 C61 62 52 42 40 27 Z", fill: "orange" },
    // the ridge's end
    { d: "M40 9 V3.5", line: "ink", w: 0.9 },
  ],
};

// ---------------------------------------------------------------------------
// one piece of gear alone, for the list of what is in the pack
// ---------------------------------------------------------------------------

/** One piece of gear, drawn alone in its own box. */
export function gearArt(gear: Gear): PackArt {
  switch (gear) {
    case "bottle":
      return artOf([bottle(HIKING).flask]);
    case "lamp":
      return artOf([lamp(HIKING)]);
    case "pole":
      return artOf([pole(HIKING)]);
    case "shears":
      return artOf([tools(HIKING).shears]);
    case "saw":
      return artOf([tools(HIKING).saw]);
    case "mat":
      return artOf([mat(TREKKING).roll]);
    case "rope":
      return artOf([rope(TREKKING)]);
    case "pennant":
      return artOf([pennant(TREKKING)]);
    case "tent":
      return TENT_ART;
  }
}

// ---------------------------------------------------------------------------
// the pack on the land, as the page "Your backpack" shows it
// ---------------------------------------------------------------------------

/**
 * The picture at the top of "Your backpack": a far mountain, a meadow and the
 * near ground the pack stands on. The colours are the moment's (whoever draws
 * gives the land's); the pack and the tent keep their own after dark.
 */
export const SCENE = {
  width: 320,
  height: 240,
  sun: { cx: 58, cy: 50, r: 21 },
  far: "M0 152 C46 118 96 70 150 80 S252 124 320 98 V240 H0 Z",
  meadow: "M0 176 C70 152 150 164 222 170 S292 158 320 150 V240 H0 Z",
  hill: "M0 214 C84 198 220 208 320 198 V240 H0 Z",
  /** Where the pack's foot stands. */
  foot: 226,
} as const;

/** The first pack's height in the scene, and the last's: it grows there too. */
const SCENE_SMALL = 150;
const SCENE_LARGE = 208;
/** The last pack is drawn a little smaller: its tent has the meadow. */
const SCENE_LAST = 168;

/** Where the pack (and beside the last one, the tent) stands in the scene. */
export function sceneLayout(level: PackLevel): {
  pack: { x: number; y: number; scale: number };
  tent: { art: PackArt; x: number; y: number; scale: number } | null;
} {
  const art = packArt(level);
  const first = packArt(1).box.h;
  const last = packArt(8).box.h;
  const high =
    level === 8
      ? SCENE_LAST
      : SCENE_SMALL +
        ((SCENE_LARGE - SCENE_SMALL) * (art.box.h - first)) / (last - first);
  const scale = high / art.box.h;
  const wide = art.box.w * scale;
  // the last pack stands to the right, and leaves the meadow to its tent
  const x = level === 8 ? SCENE.width - wide - 6 : (SCENE.width - wide) / 2;
  const tentScale = 1.6;
  return {
    pack: { x: n(x), y: n(SCENE.foot - high), scale },
    tent:
      level === 8
        ? {
            art: TENT_ART,
            x: 6,
            y: n(SCENE.foot - 10 - (TENT_GROUND - TENT_ART.box.y) * tentScale),
            scale: tentScale,
          }
        : null,
  };
}
