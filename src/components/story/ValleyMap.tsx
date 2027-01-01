"use client";

/**
 * The valley's map: the houses, the trails as the story has them today (trodden,
 * today's stretch, not marked yet; a trail whose notebook has not opened is not drawn),
 * the companion walking where they stand, and the friends who have joined at their own
 * doors.
 *
 * It opens on today's stretch, as wide as its window. It is moved with the hands,
 * enlarged and made smaller until all of the valley is seen (`useMapView`), and one
 * button brings back whoever walks. What the map is, is said beside it (`MapHelp`).
 *
 * The land is the illustrators' drawing, written into the page as shapes so that only
 * the part in the window changes: it is sharp at every size. It is the one drawing of
 * the story in the page itself, so the names inside it are its own. The people on it are
 * the cast's own figures, laid over it where the drawing says its places are. Twin of
 * the phone app's.
 */
import { useTranslations } from "next-intl";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Character } from "@/components/cast/Character";
import { WHO, type Who } from "@/components/cast/shapes";
import { GlassIcon, type GlassIconName } from "@/components/glass";
import { useScene } from "@/lib/look";
import { type Place, type Point, type StoryProgress, placesFor } from "@/story";
import {
  VALLEY_BOX,
  VALLEY_RATIO,
  VALLEY_URL,
  focusOf,
  inlined,
  onValley,
  valleyCss,
} from "./art";
import { useDrawing } from "./useDrawing";
import { useMapView } from "./useMapView";
import { LARGEST, smallest } from "./zoom";

const isWho = (id: string | null): id is Who =>
  (WHO as readonly (string | null)[]).includes(id);

/** How tall the people stand on the map at 1, at least and as a part of its width. */
const WALKER_TALL = [50, 0.13] as const;
const FRIEND_TALL = [42, 0.11] as const;

/** Before the window is measured: a phone's. */
const UNMEASURED = { width: 340, height: 480, top: 40, foot: 40 };

/** The window, and what the words across its top and its foot cover. */
function useRoom() {
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLParagraphElement>(null);
  const foot = useRef<HTMLUListElement>(null);
  const [room, setRoom] = useState(UNMEASURED);
  useLayoutEffect(() => {
    const measure = () => {
      const seen = {
        width: box.current?.clientWidth ?? 0,
        height: box.current?.clientHeight ?? 0,
        top: top.current?.offsetHeight ?? 0,
        foot: foot.current?.offsetHeight ?? 0,
      };
      // not shown at the moment (the notebook is, on a phone): nothing to measure
      if (seen.width === 0 || seen.height === 0) return;
      setRoom((was) =>
        (Object.keys(seen) as (keyof typeof seen)[]).every(
          (side) => was[side] === seen[side]
        )
          ? was
          : seen
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    for (const part of [box, top, foot])
      if (part.current) watch.observe(part.current);
    return () => watch.disconnect();
  }, []);
  return {
    box,
    top,
    foot,
    room: { ...room, tall: room.width / VALLEY_RATIO },
  };
}

export function ValleyMap({
  progress,
  teller,
  label,
  caption,
}: {
  progress: StoryProgress;
  /** Whose story it is: the one who walks. */
  teller: Who;
  /** The map in words, for whoever listens instead of looking. */
  label: string;
  /** What today's stretch is, written across the map's top. */
  caption: string;
}) {
  const t = useTranslations("story.map");
  const scene = useScene();
  const { trail } = progress;
  const svg = useDrawing(VALLEY_URL);
  // a quarter of a megabyte of drawing: worked out once for a progress and a moment, and
  // the same object while the map moves, or the page would write it again at every step
  const land = useMemo(
    () => (svg ? { __html: inlined(svg, valleyCss(trail, scene)) } : null),
    [svg, trail, scene]
  );
  const { box, top, foot, room } = useRoom();
  /** A point of the story's square, in pixels of the drawing at 1. */
  const at = (point: Point) => {
    const [x, y] = onValley(point);
    return { x: x * room.width, y: y * room.tall };
  };
  const tall = ([least, part]: readonly [number, number]) =>
    Math.max(least, part * room.width);
  const walker = at(trail.walkerAt);
  const { view, press, onKeyDown, hands } = useMapView(
    room,
    at(focusOf(trail)),
    {
      x: walker.x,
      y: walker.y - tall(WALKER_TALL) / 2,
    }
  );
  // the part of the drawing in the window, in the drawing's own units
  const unit = (room.width / VALLEY_BOX[2]) * view.zoom;
  const window = [
    VALLEY_BOX[0] - view.x / unit,
    VALLEY_BOX[1] - view.y / unit,
    room.width / unit,
    room.height / unit,
  ].join(" ");
  // seen whole, the people keep a size at which they are still themselves
  const stands = view.zoom < 1 ? Math.sqrt(view.zoom) : view.zoom;
  const standing = (spot: { x: number; y: number }, size: number) => ({
    left: view.x + spot.x * view.zoom,
    top: view.y + spot.y * view.zoom,
    "--tall": `${size * stands}px`,
  });
  // the friends who have joined stand at their own doors; the one followed walks. Whoever
  // is followed lives on the terrace, and Frank in the house that was theirs
  const friends = placesFor(teller).filter(
    (place): place is Place & { who: Who } =>
      isWho(place.who) &&
      place.who !== teller &&
      progress.joined.includes(place.who)
  );
  return (
    <div
      className="g-map"
      style={{ "--foot": `${room.foot}px` } as React.CSSProperties}
    >
      <p ref={top} className="g-map-line g-small m-0 text-center font-bold">
        {caption}
      </p>
      <div ref={box} className="g-map-window">
        <div
          ref={hands}
          className="g-map-hands"
          role="img"
          aria-label={label}
          // the arrows move it, so a keyboard has to be able to stand on it
          tabIndex={0}
          onKeyDown={onKeyDown}
        >
          {land && (
            <svg
              className="g-map-land"
              viewBox={window}
              aria-hidden
              dangerouslySetInnerHTML={land}
            />
          )}
          {friends.map((place) => {
            const door = at(place.at);
            // beside their own door, a step to the side of the threshold
            const beside = { x: door.x + 0.041 * room.width, y: door.y };
            return (
              <Standing
                key={place.id}
                who={place.who}
                style={standing(beside, tall(FRIEND_TALL))}
              />
            );
          })}
          <Standing
            who={teller}
            style={standing(walker, tall(WALKER_TALL))}
            walks
          />
        </div>
      </div>
      <div className="g-map-buttons">
        <MapButton
          icon="here"
          label={t("here")}
          onClick={() => press("here")}
        />
        <MapButton
          icon="plus"
          label={t("larger")}
          off={view.zoom >= LARGEST - 0.01}
          onClick={() => press("larger")}
        />
        <MapButton
          icon="minus"
          label={t("smaller")}
          off={view.zoom <= smallest(room) + 0.01}
          onClick={() => press("smaller")}
        />
      </div>
      <ul ref={foot} className="g-map-line g-map-key m-0 list-none p-0">
        {(["trodden", "today", "unmarked"] as const).map((state) => (
          <li key={state} className="flex items-center gap-1">
            <Key state={state} />
            <span className="g-small">{t(state)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A round button over the map. `off`: as near, or as far, as it goes. */
function MapButton({
  icon,
  label,
  off = false,
  onClick,
}: {
  icon: GlassIconName;
  label: string;
  off?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      // still reachable: a button that goes away under a keyboard loses its place
      aria-disabled={off || undefined}
      onClick={off ? undefined : onClick}
      className="g-map-button pressable"
    >
      <GlassIcon name={icon} size={28} stroke={2.8} />
    </button>
  );
}

/** The map moves many times a second: who stands on it is drawn once. */
const Figure = memo(Character);

/**
 * Somebody standing on the map, their feet on the point. The one who walks is in their
 * walking pose, a little taller, with a shadow under the feet.
 */
function Standing({
  who,
  style,
  walks = false,
}: {
  who: Who;
  style: React.CSSProperties;
  walks?: boolean;
}) {
  return (
    <span
      className="g-map-person"
      data-walks={walks ? "" : undefined}
      data-who={who}
      style={style}
    >
      <Figure who={who} pose={walks ? "walk" : "wave"} />
    </span>
  );
}

/** How the drawing marks a stretch, as a line at the map's foot: its own colours. */
const MARK = {
  trodden: { under: "#a97c50", over: "#f0dcb4", dash: undefined },
  today: { under: "var(--p-ink)", over: "var(--p-orange)", dash: "0.1 8" },
  unmarked: { under: undefined, over: "var(--p-wood)", dash: "0.1 6" },
} as const;

function Key({ state }: { state: keyof typeof MARK }) {
  const { under, over, dash } = MARK[state];
  const line = {
    d: "M4 6 H24",
    fill: "none",
    strokeLinecap: "round",
    strokeDasharray: dash,
  } as const;
  return (
    <svg aria-hidden width={24} height={12} viewBox="2 0 24 12">
      {under && <path {...line} stroke={under} strokeWidth={8} />}
      <path {...line} stroke={over} strokeWidth={under ? 5 : 3} />
    </svg>
  );
}
