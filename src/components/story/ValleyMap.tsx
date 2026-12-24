"use client";

/**
 * The valley's map: the houses, the trails as the story has them today (trodden,
 * today's stretch, not marked yet; a trail whose notebook has not opened is not drawn),
 * the companion walking where they stand, and the friends who have joined at their own
 * doors. It is taller than its window and scrolls, opened on today's stretch.
 *
 * The land is the illustrators' drawing; the people on it are the cast's own figures,
 * laid over it where the drawing says its places are. Twin of the phone app's.
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef } from "react";
import { Character } from "@/components/cast/Character";
import { WHO, type Who } from "@/components/cast/shapes";
import { useScene } from "@/lib/look";
import { type Place, type Point, type StoryProgress, placesFor } from "@/story";
import {
  VALLEY_RATIO,
  VALLEY_URL,
  focusOf,
  onValley,
  openAt,
  styled,
  valleyCss,
} from "./art";
import { useDrawing } from "./useDrawing";

const isWho = (id: string | null): id is Who =>
  (WHO as readonly (string | null)[]).includes(id);

export function ValleyMap({
  progress,
  teller,
  label,
  caption,
  shown = true,
}: {
  progress: StoryProgress;
  /** Whose story it is: the one who walks. */
  teller: Who;
  /** The map in words, for whoever listens instead of looking. */
  label: string;
  /** What today's stretch is, written across the map's top. */
  caption: string;
  /** Whether it is the view chosen: it opens on today's stretch each time it is. */
  shown?: boolean;
}) {
  const t = useTranslations("story.map");
  const scene = useScene();
  const { trail } = progress;
  const svg = useDrawing(VALLEY_URL);
  // a quarter of a megabyte of drawing: worked out once for a progress and a moment
  const src = useMemo(
    () => (svg ? styled(svg, valleyCss(trail, scene)) : undefined),
    [svg, trail, scene]
  );
  const [, focus] = onValley(focusOf(trail));
  const scroller = useRef<HTMLDivElement>(null);
  // opened on today's stretch, each time it is looked at, and again when the day's stretch or the window's shape
  // changes; the land has its height before its drawing is here
  useEffect(() => {
    const view = scroller.current;
    if (!view) return;
    const open = () => {
      const tall = view.scrollHeight;
      view.scrollTop = openAt(focus * tall, tall, view.clientHeight);
    };
    open();
    window.addEventListener("resize", open);
    return () => window.removeEventListener("resize", open);
  }, [focus, shown]);
  // the friends who have joined stand at their own doors; the one followed walks. Whoever
  // is followed lives on the terrace, and Frank in the house that was theirs
  const friends = placesFor(teller).filter(
    (place): place is Place & { who: Who } =>
      isWho(place.who) &&
      place.who !== teller &&
      progress.joined.includes(place.who)
  );
  return (
    <div className="g-map">
      <p className="g-map-line g-small m-0 text-center font-bold">{caption}</p>
      <div
        ref={scroller}
        className="g-map-window"
        role="img"
        aria-label={label}
        // it scrolls, so a keyboard has to be able to stand on it
        tabIndex={0}
      >
        <div className="g-map-land" style={{ aspectRatio: VALLEY_RATIO }}>
          {src && (
            // eslint-disable-next-line @next/next/no-img-element -- our own drawing, made here
            <img src={src} alt="" draggable={false} />
          )}
          {friends.map((place) => (
            // beside their own door, a step to the side of the threshold
            <Standing
              key={place.id}
              who={place.who}
              at={place.at}
              aside={0.041}
            />
          ))}
          <Standing who={teller} at={trail.walkerAt} walks />
        </div>
      </div>
      <ul className="g-map-line g-map-key m-0 list-none p-0">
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

/**
 * Somebody standing on the map, their feet on the point. The one who walks is in their
 * walking pose, a little taller, with a shadow under the feet.
 */
function Standing({
  who,
  at,
  aside = 0,
  walks = false,
}: {
  who: Who;
  at: Point;
  aside?: number;
  walks?: boolean;
}) {
  const [x, y] = onValley(at);
  return (
    <span
      className="g-map-person"
      data-walks={walks ? "" : undefined}
      data-who={who}
      style={{ left: `${(x + aside) * 100}%`, top: `${y * 100}%` }}
    >
      <Character who={who} pose={walks ? "walk" : "wave"} />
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
