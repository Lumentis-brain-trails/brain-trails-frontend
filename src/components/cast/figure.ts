/**
 * From a person and a pose to shapes: the limbs are worked out here, everything else is
 * data in `shapes/`.
 *
 * A limb is one ribbon of constant length that bends once, wide at the shoulder and
 * narrow at the wrist. A pose therefore only says where the hand goes; the elbow is
 * whatever keeps the ribbon its own length. Pure functions: the same pose is always the
 * same drawing, on the server and in the browser.
 */
import { CAST, type Who } from "./shapes";
import {
  type Arm,
  type BasePose,
  type ExtraPose,
  type Eyes,
  type Face,
  type HandShape,
  type Leg,
  type Mouth,
  type Person,
  type PoseShape,
  type Shape,
  type Stance,
  type Tones,
  at,
  box,
  disc,
  fill,
  group,
  line,
  n1,
  oval,
  twoTone,
} from "./shapes/kit";
import { CONFETTI, HELD, OPEN_BOOK } from "./shapes/props";

type Point = readonly [number, number];
type Cubic = readonly [Point, Point, Point, Point];

export type Pose = BasePose | ExtraPose;
export const POSES: readonly Pose[] = [
  "intro",
  "wave",
  "explain",
  "encourage",
  "rest",
  "celebrate",
  "walk",
  "stop",
  "breathe",
];

/** An expression, when the pose's own is not the one wanted. */
export type Mood =
  "talking" | "smiling" | "happy" | "calm" | "attentive" | "winking";
export const MOODS: readonly Mood[] = [
  "talking",
  "smiling",
  "happy",
  "calm",
  "attentive",
  "winking",
];

const MOOD: Record<
  Mood,
  { eyes?: Eyes; mouth?: Mouth; brow?: number; look?: number }
> = {
  talking: { mouth: "open" },
  smiling: {},
  happy: { mouth: "big", eyes: "happy", brow: 3 },
  calm: { eyes: "closed", mouth: "smile" },
  attentive: { mouth: "o", brow: 3, look: 2 },
  winking: { eyes: "wink", brow: 2 },
};

/** The face of a mood; "smiling" is each one's own smile (Laura's leans to a side). */
function faceOf(person: Person, mood: Mood): Partial<Face> {
  const smile = person.rest.mouth === "smirk" ? "smirk" : "smile";
  return { eyes: "open", mouth: smile, brow: 0, look: 1, ...MOOD[mood] };
}

/** The nearest pose everybody has, for the ones only some have. */
const NEAREST: Record<ExtraPose, BasePose> = {
  walk: "intro",
  stop: "explain",
  breathe: "rest",
};

/** Somebody's version of a pose. */
export function poseOf(who: Who, pose: Pose): PoseShape {
  const { poses } = CAST[who];
  return poses[pose] ?? poses[NEAREST[pose as ExtraPose]];
}

const dist = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const mix = (p: Point, q: Point, t: number): Point => [
  p[0] + (q[0] - p[0]) * t,
  p[1] + (q[1] - p[1]) * t,
];

/** The two halves of a cubic, parted at `t`. */
function split(c: Cubic, t: number): [Cubic, Cubic] {
  const a = mix(c[0], c[1], t);
  const b = mix(c[1], c[2], t);
  const d = mix(c[2], c[3], t);
  const e = mix(a, b, t);
  const f = mix(b, d, t);
  const m = mix(e, f, t);
  return [
    [c[0], a, e, m],
    [m, f, d, c[3]],
  ];
}

/** Length of a cubic, in sixteen chords. */
export function lengthOf(c: Cubic): number {
  let last = c[0];
  let total = 0;
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const u = 1 - t;
    const w = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
    const p: Point = [
      w.reduce((s, k, j) => s + k * c[j][0], 0),
      w.reduce((s, k, j) => s + k * c[j][1], 0),
    ];
    total += dist(last, p);
    last = p;
  }
  return total;
}

/** The one bend that keeps a limb `length` long; `side` (its sign) is where it bends. */
export function bendTo(
  from: Point,
  to: Point,
  length: number,
  side: number
): Cubic {
  const d = dist(from, to) || 1;
  const ux = (to[0] - from[0]) / d;
  const uy = (to[1] - from[1]) / d;
  const nx = -uy * side;
  const ny = ux * side;
  const curve = (b: number): Cubic => [
    from,
    [from[0] + ux * d * 0.26 + nx * b, from[1] + uy * d * 0.26 + ny * b],
    [to[0] - ux * d * 0.26 + nx * b, to[1] - uy * d * 0.26 + ny * b],
    to,
  ];
  let lo = 0;
  let hi = length;
  for (let i = 0; i < 18; i++) {
    const b = (lo + hi) / 2;
    if (lengthOf(curve(b)) < length) lo = b;
    else hi = b;
  }
  return curve(Math.max(lo, length * 0.03));
}

/** A filled ribbon along a cubic, `w0` wide at its start and `w1` at its end. */
function ribbon(c: Cubic, w0: number, w1: number, color: string): Shape {
  const normal = (p: Point, q: Point): Point => {
    const d = dist(p, q) || 1;
    return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d];
  };
  const normals = [
    normal(c[0], c[1]),
    normal(c[0], c[2]),
    normal(c[1], c[3]),
    normal(c[2], c[3]),
  ];
  const half = [w0 / 2, (2 * w0 + w1) / 6, (w0 + 2 * w1) / 6, w1 / 2];
  const edge = (s: 1 | -1) =>
    c.map((p, i): Point => [
      p[0] + s * normals[i][0] * half[i],
      p[1] + s * normals[i][1] * half[i],
    ]);
  const a = edge(1);
  const b = edge(-1);
  return fill(
    `M${at(...a[0])} C${at(...a[1], ...a[2], ...a[3])} L${at(...b[3])} C${at(...b[2], ...b[1], ...b[0])} Z`,
    color
  );
}

interface Limb {
  length: number;
  side: number;
  color: string;
  width: readonly [number, number];
  /** Where the sleeve or the trouser ends, 0 to 1. */
  until?: number;
  /** What is under it. */
  skin?: string;
  cuff?: string;
}

/** One limb, and the angle its far end points to, in degrees. */
function limb(
  from: Point,
  to: Point,
  { length, side, color, width: [w0, w1], until = 1, skin, cuff }: Limb
): { shapes: Shape[]; angle: number } {
  const whole = bendTo(from, to, length, side);
  const [covered, bare] = until < 1 ? split(whole, until) : [whole, null];
  const wt = w0 + (w1 - w0) * until;
  const shapes: Shape[] = [];
  if (bare && skin) shapes.push(ribbon(bare, wt * 0.8, w1 * 0.84, skin));
  shapes.push(
    disc(from[0], from[1], w0 / 2, color),
    ribbon(covered, w0, wt, color)
  );
  if (cuff) {
    const [, , p, q] = covered;
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const nx = (-Math.sin(a) * (wt - 1.5)) / 2;
    const ny = (Math.cos(a) * (wt - 1.5)) / 2;
    shapes.push(
      line(
        `M${at(q[0] + nx, q[1] + ny)} L${at(q[0] - nx, q[1] - ny)}`,
        cuff,
        Math.max(4, n1(w1 * 0.36))
      )
    );
  }
  const [, , p, q] = whole;
  const angle = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
  return { shapes, angle };
}

/** A unit hand along +x with the thumb on -y: a long palm, three fingers, a real thumb. */
function hand(
  x: number,
  y: number,
  angle: number,
  kind: HandShape,
  r: number,
  [c, c2]: Tones,
  side: number
): Shape {
  const l = (d: string, w: number, color = c) => line(d, color, w);
  const place = `translate(${n1(x)} ${n1(y)})`;
  if (kind === "thumb")
    return group(
      [
        l("M-.1 -.5 C-.3 -1.0 .12 -1.4 -.02 -1.95", 0.72),
        box(-1.02, -0.92, 2.04, 1.86, 0.78, c),
        l("M-.92 -.3 H-.12 M-.95 .1 H-.18 M-.86 .5 H-.24", 0.15, c2),
      ],
      { transform: `${place} scale(${side * r} ${r})` }
    );
  const palm: Shape = {
    k: "oval",
    x: 0.6,
    y: 0,
    rx: 1.1,
    ry: 0.88,
    fill: c,
  };
  const of =
    kind === "open"
      ? [
          l("M.95 -.44 L2.02 -.86", 0.6),
          l("M1.1 0 L2.42 -.04", 0.62),
          l("M.95 .44 L2.0 .8", 0.58),
          palm,
          l("M.25 -.35 Q.45 -1.1 .98 -1.5", 0.6),
          l("M1.42 -.27 L1.72 -.36 M1.44 .27 L1.74 .35", 0.13, c2),
        ]
      : kind === "point"
        ? [
            l("M.9 -.42 L2.75 -.5", 0.6),
            palm,
            l("M.3 -.4 Q.5 -.95 1.12 -1.08", 0.56),
            l("M1.2 .04 H1.62 M1.12 .46 H1.45", 0.15, c2),
          ]
        : [
            { ...palm, x: 0.55, rx: 1.08, ry: 0.96 },
            l("M.95 -.42 L1.42 -.36 M1.02 0 H1.52 M.95 .42 L1.4 .36", 0.15, c2),
          ];
  return group(of, {
    transform: `${place} rotate(${Math.round(angle)}) scale(${r} ${n1(side * r)})`,
  });
}

/** Which side the thumb goes to, so it always points up. */
const thumbUp = (angle: number, side: number) => {
  const c = Math.cos((angle * Math.PI) / 180);
  return Math.abs(c) > 0.45 ? (c > 0 ? 1 : -1) : side;
};

function arm(
  p: Person,
  side: 1 | -1,
  { to: [x, y], bend, hand: kind, angle, holds }: Arm,
  color: string,
  motion?: PoseShape["arm"]
): Shape {
  const from: Point = [side * p.shoulder[0], p.shoulder[1]];
  const end: Point = [from[0] + side * x * p.reach, from[1] + y * p.reach];
  const { shapes, angle: natural } = limb(from, end, {
    length: p.reach * 1.1,
    side: side * (bend > 0 ? 1 : -1),
    color,
    width: p.armWidth,
    until: p.sleeve,
    skin: p.skin[0],
    cuff: p.cuff,
  });
  const a = angle ?? natural;
  if (holds)
    shapes.push(
      HELD[holds.what](
        end[0] + (holds.dx ?? 0),
        end[1] + (holds.dy ?? 0),
        holds.rot ?? 0
      )
    );
  shapes.push(
    hand(
      end[0],
      end[1],
      a,
      kind,
      p.hand,
      p.skin,
      kind === "thumb" ? side : thumbUp(a, side)
    )
  );
  return group(shapes, motion ? { motion, origin: from } : {});
}

/** Heel, instep, round toe, a flat sole. */
function shoe(p: Person, x: number, y: number, turn: number, way: 1 | -1) {
  const z = p.shoeSize;
  return group(
    [
      fill(
        "M-9 -2 V-10 C-9 -14 -7 -15 -3 -15 H4 C7 -11 11 -10 15 -9 C20 -8 22 -5 22 -2 Z",
        p.shoe
      ),
      box(-10, -3.4, 33, 4.4, 2.2, p.sole),
    ],
    {
      transform: `translate(${n1(x)} ${n1(y)}) rotate(${turn}) scale(${n1(way * z * 10) / 10} ${z})`,
    }
  );
}

function leg(p: Person, { hip, foot, bend, turn, shaded, way }: Leg): Shape[] {
  const from: Point = [p.hip[0] * hip, p.hip[1] - p.lift];
  const z = p.shoeSize;
  const q = (turn * Math.PI) / 180;
  const ankle: Point = [
    foot[0] + Math.sin(q) * 12 * z,
    foot[1] - Math.cos(q) * 12 * z,
  ];
  const { shapes } = limb(from, ankle, {
    length: -from[1] - 12 * z + (p.bareLegs ? 0.3 : 0.9),
    side: bend,
    color: p.bareLegs ? p.sock : p.low[shaded ? 1 : 0],
    width: p.legWidth,
    ...(p.bareLegs ? {} : { until: 0.86, skin: p.sock }),
  });
  return [...shapes, shoe(p, foot[0], foot[1], turn, way)];
}

function legs(p: Person, stance: Stance): Shape[] {
  if (stance === "sit") {
    const w = p.legWidth[1] + 3;
    return [
      oval(0, -15, 22, 9, p.low[0]),
      line("M14 -18 C46 -30 68 -12 42 -8 C22 -5 0 -7 -18 -9", p.low[1], w),
      line("M-14 -18 C-46 -30 -68 -12 -42 -8 C-20 -4 4 -7 20 -9", p.low[0], w),
      shoe({ ...p, shoeSize: 1 }, 28, 1, 0, 1),
      shoe({ ...p, shoeSize: 1 }, -28, 1, 0, -1),
    ];
  }
  return (p.legs[stance] ?? p.legs.stand ?? []).flatMap((l) => leg(p, l));
}

const cache = new Map<string, Shape[]>();

/** Somebody in a pose, ready to draw. Cached: a screen redraws far more often. */
export function figure(
  who: Who,
  pose: Pose,
  { mood, headband }: { mood?: Mood; headband?: boolean } = {}
): Shape[] {
  const key = [who, pose, mood, headband].join();
  const known = cache.get(key);
  if (known) return known;
  const p = CAST[who];
  const s = poseOf(who, pose);
  const face: Face = {
    eyes: "open",
    mouth: "smile",
    brow: 0,
    look: 1,
    band: false,
    ...p.rest,
    ...s.face,
    ...(mood ? faceOf(p, mood) : {}),
  };
  if (headband !== undefined) face.band = headband;

  // An arm takes the tone of the side it grows from, so it is one with the body;
  // crossed arms swap tones and stand out.
  const crossed = s.front === "both";
  const left = arm(p, -1, s.left, p.top[crossed ? 1 : 0]);
  const right = arm(p, 1, s.right, p.top[crossed ? 0 : 1], s.arm);
  const head = group(
    [group(p.head(face), { motion: "nod", origin: [0, 40] })],
    {
      transform: `translate(${p.headAt[0]} ${p.headAt[1]}) rotate(${s.tilt ?? 0} 0 40)`,
    }
  );
  const parts = crossed
    ? [...p.body, head, left, right]
    : s.front === "none"
      ? [left, right, ...p.body, head]
      : [right, ...p.body, left, head];
  if (s.extra === "openBook") parts.push(OPEN_BOOK);
  if (s.extra === "confetti") parts.push(...CONFETTI);
  const upper = group(parts, {
    transform: `translate(0 ${(s.sink ?? 0) - p.lift}) rotate(${s.lean ?? 0} 0 ${p.hip[1]})`,
  });
  const below = legs(p, s.stance ?? "stand");
  const move = s.move ?? "bob";
  const drawn =
    move === "jump" || move === "walk"
      ? [group([...below, upper], { motion: move, origin: [0, 0] })]
      : [
          ...below,
          group([upper], { motion: move, origin: [0, p.hip[1] - p.lift] }),
        ];
  cache.set(key, drawn);
  return drawn;
}

const COIN = "M6 66 A60 60 0 1 1 126 66 A60 60 0 1 1 6 66 Z";
/** Open at the top: a bun and a curl may lean out of the disc. */
const COIN_OPEN = "M6 -40 H126 V66 A60 60 0 0 1 6 66 Z";

/** Somebody's face on their own disc, 132 units wide. */
export function portrait(who: Who, mood: Mood, headband: boolean): Shape[] {
  const p = CAST[who];
  const { tones, at: place, scale } = p.portrait;
  const face: Face = {
    eyes: "open",
    mouth: "smile",
    brow: 0,
    look: 1,
    ...faceOf(p, mood),
    band: headband,
  };
  return [
    twoTone(COIN, tones, 84, 4, 128, 26),
    {
      k: "cut",
      shape: COIN_OPEN,
      of: [
        group(p.head(face), {
          transform: `translate(${place[0]} ${place[1]}) rotate(-4) scale(${scale})`,
        }),
      ],
    },
  ];
}
