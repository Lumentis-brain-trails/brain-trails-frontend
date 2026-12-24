// Copied from brain-trails-app/src/story/valley.ts by `npm run story`: the app is the source.
// Never edited here.
/**
 * The valley, as data: the five houses, the village and the pass on a square
 * from 0 to 1, and the eight trails between them, each in twelve stretches
 * (docs/STORY.md, "The valley").
 *
 * No trail is marked when the story starts: a stretch becomes a trail by
 * being walked, one a session. The map is the same whoever the person
 * follows; only the order in which the trails are trodden changes with the
 * companion (`stretchPages` in `progress.ts`). The pages written here are
 * Frank's.
 *
 * North is up: x grows to the east, y to the south. Whoever draws the valley
 * (`assets/story/valley/valley.svg`) gives each stretch the id it has here,
 * `trail-<from>-<to>-<n>`, in the three states `unmarked`, `today`, `trodden`.
 * The points are where things are, not how they are drawn: a drawing may bend
 * a trail as the ground asks, as long as its ends and its order hold.
 */
import type {
  Place,
  PlaceId,
  Point,
  Stretch,
  StretchId,
  Trail,
  TrailId,
  ValleyFeature,
  ValleyMap,
} from "./types";

/** Stretches in a trail, and pages in a notebook: one stretch a page. */
export const STRETCHES_PER_TRAIL = 12;

export const PLACES: readonly Place[] = [
  {
    id: "frank",
    kind: "house",
    who: "frank",
    at: [0.15, 0.24],
    name: { it: "La casa di Frank", en: "Frank's house" },
    where: {
      it: "In alto, sul terrazzo di prati a ovest, sopra il bosco.",
      en: "High up, on the terrace of meadows to the west, above the wood.",
    },
  },
  {
    id: "paolo",
    kind: "house",
    who: "paolo",
    at: [0.27, 0.53],
    name: { it: "La segheria di Paolo", en: "Paolo's sawmill" },
    where: {
      it: "Nel bosco, sul rio che scende al lago.",
      en: "In the wood, on the brook that runs down to the lake.",
    },
  },
  {
    id: "rosa",
    kind: "house",
    who: "rosa",
    at: [0.5, 0.42],
    name: { it: "La scuola di Rosa", en: "Rosa's schoolhouse" },
    where: {
      it: "In mezzo alla valle, tra i prati, dove arrivavano tutti i sentieri.",
      en: "In the middle of the valley, among the meadows, where every trail used to meet.",
    },
  },
  {
    id: "laura",
    kind: "house",
    who: "laura",
    at: [0.83, 0.3],
    name: { it: "I meli di Laura", en: "Laura's apple terraces" },
    where: {
      it: "Sui terrazzi al sole, sul versante a est.",
      en: "On the sunny terraces, on the eastern side.",
    },
  },
  {
    id: "maria",
    kind: "house",
    who: "maria",
    at: [0.75, 0.72],
    name: { it: "La casa di Maria", en: "Maria's house" },
    where: {
      it: "Sulla riva del lago, con il pontile davanti.",
      en: "On the lake's shore, with the jetty in front.",
    },
  },
  {
    id: "village",
    kind: "village",
    who: null,
    at: [0.43, 0.86],
    name: { it: "Il paese", en: "The village" },
    where: {
      it: "In fondo alla valle, dove finisce la strada: la piazza, il mercato, la corriera.",
      en: "At the bottom of the valley, where the road ends: the square, the market, the bus.",
    },
  },
  {
    id: "pass",
    kind: "pass",
    who: null,
    at: [0.62, 0.07],
    name: { it: "Il valico", en: "The pass" },
    where: {
      it: "In cima alla valle, tra le due cime: da lì si partiva a piedi.",
      en: "At the head of the valley, between the two peaks: the way people left on foot.",
    },
  },
];

/**
 * The eight trails in the order Frank treads them, one a notebook. Each starts
 * from a place already reached, so the trodden trails are always one network.
 */
const ROUTES: readonly {
  from: PlaceId;
  to: PlaceId;
  name: Trail["name"];
  points: readonly Point[];
}[] = [
  {
    from: "frank",
    to: "paolo",
    name: { it: "Il sentiero del bosco", en: "The trail of the wood" },
    points: [
      [0.15, 0.24],
      [0.19, 0.29],
      [0.21, 0.35],
      [0.245, 0.4],
      [0.29, 0.45],
      [0.3, 0.5],
      [0.27, 0.53],
    ],
  },
  {
    from: "paolo",
    to: "maria",
    name: { it: "Il sentiero dell'acqua", en: "The trail of the water" },
    points: [
      [0.27, 0.53],
      [0.36, 0.6],
      [0.47, 0.66],
      [0.6, 0.695],
      [0.69, 0.7],
      [0.75, 0.72],
    ],
  },
  {
    from: "frank",
    to: "rosa",
    name: { it: "Il sentiero della scuola", en: "The trail to the school" },
    points: [
      [0.15, 0.24],
      [0.25, 0.25],
      [0.33, 0.3],
      [0.42, 0.36],
      [0.5, 0.42],
    ],
  },
  {
    from: "rosa",
    to: "laura",
    name: { it: "Il sentiero della posta", en: "The trail of the post" },
    points: [
      [0.5, 0.42],
      [0.58, 0.4],
      [0.645, 0.36],
      [0.72, 0.34],
      [0.78, 0.33],
      [0.83, 0.3],
    ],
  },
  {
    from: "maria",
    to: "village",
    name: { it: "La via del lago", en: "The lake way" },
    points: [
      [0.75, 0.72],
      [0.68, 0.78],
      [0.6, 0.82],
      [0.52, 0.85],
      [0.43, 0.86],
    ],
  },
  {
    from: "laura",
    to: "pass",
    name: { it: "La via del valico", en: "The way to the pass" },
    points: [
      [0.83, 0.3],
      [0.8, 0.22],
      [0.74, 0.16],
      [0.68, 0.11],
      [0.62, 0.07],
    ],
  },
  {
    from: "village",
    to: "rosa",
    name: { it: "Il viale dei nomi", en: "The avenue of names" },
    points: [
      [0.43, 0.86],
      [0.44, 0.76],
      [0.47, 0.66],
      [0.49, 0.54],
      [0.5, 0.42],
    ],
  },
  {
    from: "village",
    to: "frank",
    name: { it: "La mulattiera", en: "The mule track" },
    points: [
      [0.43, 0.86],
      [0.34, 0.8],
      [0.24, 0.72],
      [0.15, 0.62],
      [0.1, 0.48],
      [0.1, 0.36],
      [0.15, 0.24],
    ],
  },
];

const round = (value: number): number => Math.round(value * 1000) / 1000;

const distance = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * A polyline cut into `parts` pieces of the same length. Each piece keeps the
 * line's own corners that fall inside it, and neighbours share their ends, so
 * the pieces drawn one after the other are the line.
 */
export function cut(points: readonly Point[], parts: number): Point[][] {
  const lengths = points.slice(1).map((point, i) => distance(points[i], point));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const at = (target: number): Point => {
    let walked = 0;
    for (let i = 0; i < lengths.length; i++) {
      if (walked + lengths[i] >= target || i === lengths.length - 1) {
        const share = lengths[i] === 0 ? 0 : Math.min(1, (target - walked) / lengths[i]);
        const [a, b] = [points[i], points[i + 1]];
        return [round(a[0] + (b[0] - a[0]) * share), round(a[1] + (b[1] - a[1]) * share)];
      }
      walked += lengths[i];
    }
    return points[points.length - 1];
  };
  const corners: { at: number; point: Point }[] = [];
  let along = 0;
  for (let i = 1; i < points.length - 1; i++) {
    along += lengths[i - 1];
    corners.push({ at: along, point: points[i] });
  }
  const step = total / parts;
  const edge = step * 1e-6;
  return Array.from({ length: parts }, (_, n) => {
    const [start, end] = [n * step, (n + 1) * step];
    const inside = corners
      .filter((corner) => corner.at > start + edge && corner.at < end - edge)
      .map((corner) => corner.point);
    return [at(start), ...inside, n === parts - 1 ? points[points.length - 1] : at(end)];
  });
}

export const trailId = (from: PlaceId, to: PlaceId): TrailId => `trail-${from}-${to}`;

export const stretchId = (trail: TrailId, n: number): StretchId => `${trail}-${n}`;

export const TRAILS: readonly Trail[] = ROUTES.map((route, index) => {
  const id = trailId(route.from, route.to);
  const stretches: Stretch[] = cut(route.points, STRETCHES_PER_TRAIL).map(
    (points, i) => ({
      id: stretchId(id, i + 1),
      trail: id,
      n: i + 1,
      page: index * STRETCHES_PER_TRAIL + i + 1,
      points,
    })
  );
  return { id, ...route, notebook: index + 1, stretches };
});

/** The land around the trails, for whoever draws it. */
export const FEATURES: readonly ValleyFeature[] = [
  {
    id: "ridge",
    kind: "ridge",
    name: { it: "Le cime", en: "The peaks" },
    points: [
      [0.02, 0.3],
      [0.1, 0.1],
      [0.35, 0.05],
      [0.56, 0.1],
      [0.62, 0.07],
      [0.68, 0.1],
      [0.9, 0.06],
      [0.98, 0.3],
    ],
  },
  {
    id: "stream",
    kind: "stream",
    name: { it: "Il torrente", en: "The stream" },
    points: [
      [0.61, 0.1],
      [0.63, 0.22],
      [0.645, 0.36],
      [0.69, 0.5],
      [0.78, 0.62],
      [0.82, 0.73],
    ],
  },
  {
    id: "brook",
    kind: "stream",
    name: { it: "Il rio del bosco", en: "The brook of the wood" },
    points: [
      [0.31, 0.2],
      [0.29, 0.3],
      [0.245, 0.4],
      [0.265, 0.53],
      [0.36, 0.62],
      [0.47, 0.68],
      [0.6, 0.715],
      [0.7, 0.74],
      [0.77, 0.78],
    ],
  },
  {
    id: "lake",
    kind: "lake",
    name: { it: "Il lago", en: "The lake" },
    centre: [0.87, 0.8],
    radii: [0.1, 0.07],
  },
  {
    id: "river",
    kind: "stream",
    name: { it: "Il fiume", en: "The river" },
    points: [
      [0.92, 0.86],
      [0.96, 0.93],
      [1, 1],
    ],
  },
  {
    id: "wood",
    kind: "wood",
    name: { it: "Il bosco", en: "The wood" },
    centre: [0.27, 0.44],
    radii: [0.12, 0.15],
  },
  {
    id: "terraces",
    kind: "terraces",
    name: { it: "I terrazzi", en: "The terraces" },
    centre: [0.84, 0.31],
    radii: [0.09, 0.07],
  },
  {
    id: "road",
    kind: "road",
    name: { it: "La strada", en: "The road" },
    points: [
      [0.43, 0.86],
      [0.41, 0.93],
      [0.38, 1],
    ],
  },
];

export const VALLEY: ValleyMap = {
  places: PLACES,
  trails: TRAILS,
  features: FEATURES,
  far: {
    id: "toronto",
    at: [0.05, 0.06],
    name: { it: "Toronto, da Marta", en: "Toronto, where Marta lives" },
  },
};

export function placeOf(id: PlaceId): Place {
  const place = PLACES.find((p) => p.id === id);
  if (!place) throw new Error(`no place ${id} in the valley`);
  return place;
}

/** A trail by its id, or undefined for one the valley does not have. */
export function trailOf(id: string): Trail | undefined {
  return TRAILS.find((trail) => trail.id === id);
}

/** Every stretch of the valley, in the order Frank treads them. */
export const STRETCHES: readonly Stretch[] = TRAILS.flatMap((trail) => trail.stretches);
