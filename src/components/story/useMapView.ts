"use client";

/**
 * The hands on the valley's map. A drag or one finger moves it; two fingers, a pinch on
 * the trackpad, or the wheel with Ctrl or Cmd held bring it nearer; the buttons and the
 * keyboard do the same for whoever would rather press. `zoom.ts` says where it may go.
 *
 * The page is never held by the map: a wheel on its own scrolls the page, and a finger
 * that pushes the map past its edge goes on to scroll the page.
 *
 * What moves is the part of the drawing in the window (the SVG's `viewBox`), so it is
 * drawn anew as shapes at every step and is as clean enlarged as whole. The phone app,
 * whose drawing is slower, moves a picture and draws the shapes when the hands let go.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type MapRoom,
  type MapView,
  STEP,
  centred,
  kept,
  zoomed,
} from "./zoom";

type Spot = { x: number; y: number };
export type Way = "larger" | "smaller" | "here";

/** How long a button's move takes, and how far a throw goes, in ms of its speed. */
const GLIDE_MS = 260;
const THROW_MS = 160;
/** A line of a wheel that counts in lines, and one press of an arrow, in pixels. */
const LINE = 16;
const ARROW = 60;

const ARROWS: Record<string, Spot> = {
  ArrowLeft: { x: ARROW, y: 0 },
  ArrowRight: { x: -ARROW, y: 0 },
  ArrowUp: { x: 0, y: ARROW },
  ArrowDown: { x: 0, y: -ARROW },
};
const KEYS: Record<string, Way> = {
  "+": "larger",
  "=": "larger",
  "-": "smaller",
  "0": "here",
  Home: "here",
};

const same = (a: MapView, b: MapView) =>
  Math.abs(a.x - b.x) < 0.5 &&
  Math.abs(a.y - b.y) < 0.5 &&
  Math.abs(a.zoom - b.zoom) < 1e-4;

const pair = ([a, b]: Spot[]) => ({
  apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** Safari's own pinch on a trackpad; other browsers send a wheel with Ctrl. */
type GestureEvent = UIEvent & { scale: number } & {
  clientX: number;
  clientY: number;
};

export function useMapView(
  room: MapRoom,
  /** Where the map opens, in pixels of the drawing at 1. */
  start: Spot,
  /** Where the one who walks stands. */
  here: Spot
) {
  const place = [...Object.values(room), start.x, start.y]
    .map(Math.round)
    .join(" ");
  const [view, setView] = useState(() => centred(start, 1, room));
  // another window (a turned phone, larger words) or another day's stretch
  const [laid, setLaid] = useState(place);
  if (laid !== place) {
    setLaid(place);
    setView(centred(start, view.zoom, room));
  }

  const latest = useRef({ view, room, here });
  useEffect(() => {
    latest.current = { view, room, here };
  });
  const frame = useRef(0);

  /** Go there at once; what it could not go, because the drawing ends, is given back. */
  const put = useCallback((to: MapView): Spot => {
    cancelAnimationFrame(frame.current);
    const next = kept(to, latest.current.room);
    if (!same(next, latest.current.view)) {
      latest.current.view = next;
      setView(next);
    }
    return { x: to.x - next.x, y: to.y - next.y };
  }, []);

  const glide = useCallback(
    (to: MapView) => {
      const from = latest.current.view;
      const end = kept(to, latest.current.room);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return void put(end);
      cancelAnimationFrame(frame.current);
      const began = performance.now();
      const step = () => {
        const part = Math.min(1, (performance.now() - began) / GLIDE_MS);
        const eased = 1 - (1 - part) ** 3;
        const at = (key: keyof MapView) =>
          from[key] + (end[key] - from[key]) * eased;
        put({ zoom: at("zoom"), x: at("x"), y: at("y") });
        if (part < 1) frame.current = requestAnimationFrame(step);
      };
      step();
    },
    [put]
  );
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const press = useCallback(
    (way: Way) => {
      const { view: now, room: window, here: walker } = latest.current;
      const foot = window.height - window.foot;
      if (way === "here")
        return glide(centred(walker, Math.max(1, now.zoom), window));
      // whoever walks stays where they are while they are in sight: it is them one looks at
      const seen = {
        x: now.x + walker.x * now.zoom,
        y: now.y + walker.y * now.zoom,
      };
      const inSight =
        seen.x > 0 &&
        seen.x < window.width &&
        seen.y > window.top &&
        seen.y < foot;
      const around = inSight
        ? seen
        : { x: window.width / 2, y: (window.top + foot) / 2 };
      const to = way === "larger" ? now.zoom * STEP : now.zoom / STEP;
      glide(zoomed(now, to, around, window));
    },
    [glide]
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      // with Ctrl or Cmd the same keys are the browser's own
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const way = KEYS[event.key];
      if (way) {
        event.preventDefault();
        return press(way);
      }
      const by = ARROWS[event.key];
      if (!by) return;
      const { view: now, room: window } = latest.current;
      const to = { ...now, x: now.x + by.x, y: now.y + by.y };
      // at the edge of the land the arrow goes on to scroll the page
      if (same(kept(to, window), now)) return;
      event.preventDefault();
      put(to);
    },
    [press, put]
  );

  const hands = useRef<HTMLDivElement>(null);
  // the browser's own events: a wheel can only be kept from the page by one that says so
  useEffect(() => {
    const sheet = hands.current;
    if (!sheet) return;
    const down = new Map<number, Spot>();
    let speed = { x: 0, y: 0, at: 0 };
    let pinched = 1;
    const inside = (x: number, y: number): Spot => {
      const box = sheet.getBoundingClientRect();
      return { x: x - box.left, y: y - box.top };
    };
    const zoomTo = (to: number, around: Spot) =>
      put(zoomed(latest.current.view, to, around, latest.current.room));

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      cancelAnimationFrame(frame.current);
      down.set(event.pointerId, { x: event.clientX, y: event.clientY });
      speed = { x: 0, y: 0, at: event.timeStamp };
      sheet.setPointerCapture?.(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      const was = down.get(event.pointerId);
      if (!was) return;
      const now = { x: event.clientX, y: event.clientY };
      const { view: at, room: window } = latest.current;
      if (down.size === 1) {
        down.set(event.pointerId, now);
        const by = { x: now.x - was.x, y: now.y - was.y };
        const past = put({ ...at, x: at.x + by.x, y: at.y + by.y });
        if (event.pointerType === "touch" && Math.abs(past.y) > 0.5)
          globalThis.scrollBy(0, -past.y);
        const took = Math.max(1, event.timeStamp - speed.at);
        speed = { x: by.x / took, y: by.y / took, at: event.timeStamp };
        return;
      }
      const before = pair([...down.values()]);
      down.set(event.pointerId, now);
      const after = pair([...down.values()]);
      const wider = zoomed(
        at,
        (at.zoom * after.apart) / before.apart,
        inside(before.x, before.y),
        window
      );
      put({
        ...wider,
        x: wider.x + after.x - before.x,
        y: wider.y + after.y - before.y,
      });
      speed = { x: 0, y: 0, at: event.timeStamp };
    };
    const onUp = (event: PointerEvent) => {
      if (!down.delete(event.pointerId) || down.size > 0) return;
      // thrown: it goes on a little, unless the hand had stopped before letting go
      if (
        event.type !== "pointerup" ||
        event.timeStamp - speed.at > 60 ||
        Math.hypot(speed.x, speed.y) < 0.3
      )
        return;
      const { view: at } = latest.current;
      glide({
        ...at,
        x: at.x + speed.x * THROW_MS,
        y: at.y + speed.y * THROW_MS,
      });
    };
    const onWheel = (event: WheelEvent) => {
      const unit = event.deltaMode === 1 ? LINE : 1;
      const by = { x: event.deltaX * unit, y: event.deltaY * unit };
      const { view: at, room: window } = latest.current;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const turned = Math.max(-40, Math.min(40, by.y));
        zoomTo(
          at.zoom * Math.exp(-turned / 100),
          inside(event.clientX, event.clientY)
        );
        return;
      }
      // sideways the page has nowhere to go: the map moves while it can
      if (Math.abs(by.x) <= Math.abs(by.y)) return;
      const to = { ...at, x: at.x - by.x };
      if (same(kept(to, window), at)) return;
      event.preventDefault();
      put(to);
    };
    const onGesture = (raw: Event) => {
      const event = raw as GestureEvent;
      event.preventDefault();
      // the fingers on the glass are read above
      if (down.size > 0) return;
      if (event.type === "gesturestart") pinched = latest.current.view.zoom;
      else zoomTo(pinched * event.scale, inside(event.clientX, event.clientY));
    };

    const listening: [string, (event: never) => void][] = [
      ["pointerdown", onDown],
      ["pointermove", onMove],
      ["pointerup", onUp],
      ["pointercancel", onUp],
      ["wheel", onWheel],
      ["gesturestart", onGesture],
      ["gesturechange", onGesture],
    ];
    for (const [name, does] of listening)
      sheet.addEventListener(name, does as EventListener, { passive: false });
    return () => {
      for (const [name, does] of listening)
        sheet.removeEventListener(name, does as EventListener);
    };
  }, [glide, put]);

  return { view, press, onKeyDown, hands };
}
