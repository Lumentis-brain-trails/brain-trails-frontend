// Copied from brain-trails-app/src/features/story/zoom.test.ts by `npm run twins`: the app is the source.
// Never edited here.
import { expect, test } from "vitest";
import { LARGEST, type MapRoom, STEP, centred, kept, smallest, zoomed } from "./zoom";

const room: MapRoom = { width: 340, height: 480, tall: 680, top: 40, foot: 40 };

test("at its smallest all of the valley is in the window, between the two bands of words", () => {
  const zoom = smallest(room);
  expect(zoom).toBeCloseTo(400 / 680);
  const all = kept({ zoom: 0, x: -999, y: 999 }, room);
  expect(all.zoom).toBeCloseTo(zoom);
  expect(all.y).toBeCloseTo(40);
  // narrower than the window: in its middle
  expect(all.x).toBeCloseTo((340 - 340 * zoom) / 2);
  expect(smallest({ ...room, height: 900 })).toBe(1);
});

test("the window is never left empty, wherever the drawing is pushed", () => {
  for (const zoom of [1, 1.6, LARGEST])
    for (const push of [-9999, -100, 0, 9999]) {
      const view = kept({ zoom, x: push, y: push }, room);
      expect(view.x).toBeLessThanOrEqual(0);
      expect(view.x + 340 * zoom).toBeGreaterThanOrEqual(340);
      expect(view.y).toBeLessThanOrEqual(40);
      expect(view.y + 680 * zoom).toBeGreaterThanOrEqual(440);
    }
});

test("what is under the fingers stays under them, away from the edges", () => {
  const from = centred({ x: 170, y: 340 }, 1.5, room);
  const around = { x: 150, y: 260 };
  const to = zoomed(from, 1.5 * STEP, around, room);
  const under = (view: typeof from) => [
    (around.x - view.x) / view.zoom,
    (around.y - view.y) / view.zoom,
  ];
  expect(under(to)[0]).toBeCloseTo(under(from)[0]);
  expect(under(to)[1]).toBeCloseTo(under(from)[1]);
  expect(zoomed(from, 99, around, room).zoom).toBe(LARGEST);
});

test("the walker is brought to the middle, or as near as the edges let", () => {
  const view = centred({ x: 170, y: 340 }, 2, room);
  expect(view.x + 170 * 2).toBeCloseTo(170);
  expect(view.y + 340 * 2).toBeCloseTo(240);
  expect(centred({ x: 170, y: 10 }, 2, room).y).toBe(40);
});
