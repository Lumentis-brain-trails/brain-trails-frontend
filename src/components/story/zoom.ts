// Copied from brain-trails-app/src/features/story/zoom.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * How the map is moved and enlarged, as numbers, tested without a device.
 *
 * The drawing is as wide as its window at 1. It can be made smaller, until all of the
 * valley is in the window at once, and larger, until a house fills it. Wherever it is
 * put, it never leaves the window empty: a side shorter than the window stands in its
 * middle, a longer one stops at its edges.
 */

export interface MapView {
  zoom: number;
  /** Where the drawing's corner stands, in points from the window's. */
  x: number;
  y: number;
}

export interface MapRoom {
  /** The window. */
  width: number;
  height: number;
  /** The drawing at 1: as wide as the window. */
  tall: number;
  /** What the words across the top and the foot of the window cover. */
  top: number;
  foot: number;
}

export const LARGEST = 3;
/** One press of a button. */
export const STEP = 1.6;

/** The zoom that shows all of the drawing; 1 for one that already fits. */
export function smallest({ height, tall, top, foot }: MapRoom): number {
  return Math.min(1, Math.max(0.2, (height - top - foot) / tall));
}

const between = (low: number, value: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** One side: `free` of the window from `start`, a drawing `long`. */
function side(start: number, free: number, long: number, at: number): number {
  return long <= free
    ? start + (free - long) / 2
    : between(start + free - long, at, start);
}

/** The nearest view that keeps the window full and the zoom in its bounds. */
export function kept(view: MapView, room: MapRoom): MapView {
  const zoom = between(smallest(room), view.zoom, LARGEST);
  return {
    zoom,
    x: side(0, room.width, room.width * zoom, view.x),
    y: side(room.top, room.height - room.top - room.foot, room.tall * zoom, view.y),
  };
}

/** Enlarged or made smaller around a point of the window, which stays where it is. */
export function zoomed(
  view: MapView,
  to: number,
  around: { x: number; y: number },
  room: MapRoom
): MapView {
  const zoom = between(smallest(room), to, LARGEST);
  const by = zoom / view.zoom;
  return kept(
    {
      zoom,
      x: around.x - (around.x - view.x) * by,
      y: around.y - (around.y - view.y) * by,
    },
    room
  );
}

/** A point of the drawing (at 1) brought to the middle of the window. */
export function centred(
  point: { x: number; y: number },
  zoom: number,
  room: MapRoom
): MapView {
  const middle = room.top + (room.height - room.top - room.foot) / 2;
  return kept(
    { zoom, x: room.width / 2 - point.x * zoom, y: middle - point.y * zoom },
    room
  );
}
