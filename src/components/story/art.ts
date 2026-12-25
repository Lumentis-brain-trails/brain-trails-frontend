/**
 * The story's drawings as the web shows them: static files under `public/art/story/`
 * (`npm run story` copies them from the phone app), each asked for by the page that
 * shows it and by no other. Pure: nothing here draws or asks.
 *
 * A drawing is shown as a picture of its own (`<img>`), not written into the page: twelve
 * of them use the same names inside. The one written into the page is the valley's map,
 * which is enlarged and moved as shapes (`inlined`). What changes in one (a stretch of the
 * valley in one of its three states, the hour's colours, a part of a page's colour) is
 * said by a style sheet added to its text, so the markup is never edited.
 */
import { PLACES, type Point, STRETCHES, type TrailView } from "@/story";
import land from "@/story/valleyArt.json";

const ROOT = "/art/story";

/** Where a drawing the story names is served. */
export const artUrl = (path: string): string => `${ROOT}/${path}`;

export const VALLEY_URL = artUrl("valley/valley.svg");
/**
 * The houses drawn at first light, for the story's opening. A house is a place of the
 * valley, whoever lives in it: every story starts from the one on the terrace
 * (`Story.home`), which is the followed companion's in their own telling.
 */
const HOMES: readonly string[] = ["frank"];
export const homeUrl = (house: string): string | null =>
  HOMES.includes(house) ? artUrl(`valley/${house}-home.svg`) : null;
/** A friend's house; null for a place that is nobody's (the village, the pass). */
export const houseUrl = (place: string | null): string | null =>
  PLACES.some((one) => one.id === place && one.kind === "house")
    ? artUrl(`valley/house-${place}.svg`)
    : null;

/** A drawing with a style sheet of ours, as an address an `<img>` takes. */
export function styled(svg: string, css: string): string {
  const end = svg.lastIndexOf("</svg>");
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `${svg.slice(0, end)}<style>${css}</style>${svg.slice(end)}`
  )}`;
}

/**
 * What an `<svg>` of the page holds to be the drawing, with a style sheet of ours: the
 * drawing's text without its own outer element, whose `viewBox` the page then moves.
 */
export function inlined(svg: string, css: string): string {
  const start = svg.indexOf(">", svg.indexOf("<svg")) + 1;
  const end = svg.lastIndexOf("</svg>");
  return `${svg.slice(start, end)}<style>${css}</style>`;
}

/** What hides the parts of a page's colour that no game has brought yet. */
export function partsCss(shown: number): string {
  return [1, 2, 3]
    .filter((part) => part > shown)
    .map((part) => `#part-${part}{display:none}`)
    .join("");
}

/**
 * How many of the colour's three parts a page has once `done` of a session's `total`
 * games are played (the app's `partsAfter`). The story plans three games and three
 * parts; a program may play two, or four, and the parts are then shared among them:
 * every game brings colour while there is some left to bring, and the page is whole
 * only when the last game is done.
 */
export function partsAfter(done: number, total: number): number {
  if (total <= 0 || done <= 0) return 0;
  if (done >= total) return 3;
  return Math.max(1, Math.min(2, Math.ceil((3 * done) / total)));
}

type Stop = readonly [offset: number, colour: string, opacity: number];
const SCENES = land.scenes as unknown as Record<
  string,
  Record<string, readonly Stop[]>
>;

/**
 * The valley with each stretch in the state the story gives it, at a moment of the day.
 * The drawing holds every stretch three times and shows it as nobody has walked it; one
 * whose notebook has not opened is not drawn at all. A moment it does not know leaves it
 * as it was made, in the morning.
 */
export function valleyCss(trail: TrailView, scene: string): string {
  const stretches = trail.stretches.map(({ id, state }) =>
    state === "hidden"
      ? `#${id}{display:none}`
      : state === "unmarked"
        ? ""
        : `#${id}-unmarked{display:none}#${id}-${state}{display:inline}`
  );
  const hour = Object.entries(SCENES[scene] ?? {}).flatMap(([id, stops]) =>
    stops.map(
      ([, colour, opacity], i) =>
        `#${id} stop:nth-child(${i + 1}){stop-color:${colour};stop-opacity:${opacity}}`
    )
  );
  return [...stretches, ...hour].join("");
}

/** The valley's own frame, in the units it was drawn in. */
export const VALLEY_BOX = land.viewBox;
const [, , WIDE, TALL] = VALLEY_BOX;
/** The valley's proportions: it is twice as tall as it is wide. */
export const VALLEY_RATIO = WIDE / TALL;

const same = (a: Point, b: Point): boolean =>
  Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/**
 * A point of the story's square on the drawing, as parts of its width and height. The
 * drawing says where its places and its stretches' ends are (a trail may bend as the
 * ground asks); any other point is laid on it as it is.
 */
export function onValley(at: Point): [x: number, y: number] {
  const part = (xy: readonly number[]): [number, number] => [
    xy[0] / WIDE,
    xy[1] / TALL,
  ];
  const place = PLACES.find((one) => same(one.at, at));
  const door =
    place && (land.places as Record<string, number[] | undefined>)[place.id];
  if (door) return part(door);
  const drawn = land.stretches as Record<
    string,
    { from: number[]; to: number[] } | undefined
  >;
  for (const stretch of STRETCHES) {
    const ends = drawn[stretch.id];
    if (!ends) continue;
    if (same(stretch.points[stretch.points.length - 1], at))
      return part(ends.to);
    if (same(stretch.points[0], at)) return part(ends.from);
  }
  return [at[0], at[1]];
}

/**
 * Where the map opens: the end of today's stretch (where the walk goes), or where the
 * companion stands when no page turns today.
 */
export function focusOf(trail: TrailView): Point {
  const today = STRETCHES.find((stretch) => stretch.id === trail.today);
  return today ? today.points[today.points.length - 1] : trail.walkerAt;
}
