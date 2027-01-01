/**
 * The games' coins (docs/DESIGN.md, "The coins"), the first try-outs' too: an object with a little face, in full
 * colour, on a flat disc in the colour of the ability it trains.
 */
import { useId } from "react";
import { cn } from "@/components/ui";
import { AWNING, OBJECT, WORLD } from "./art";
import styles from "./coins.module.css";
import {
  type CoinSlug,
  GAMES,
  type GameSlug,
  HUES,
  coinOf,
  isGameSlug,
} from "./games";
import { TRIAL_OBJECT, TRIAL_WORLD } from "./trialArt";

/**
 * `ready` to play, `done` today, `locked` for later, `next` the one to play now. Never
 * told by colour alone: done wears a tick, locked a padlock, next a ring.
 */
export type CoinState = "ready" | "done" | "locked" | "next";

/** The object's own silhouette, moved and filled with one tone: a hard-edged shadow. */
function HardShadow({ id, color }: { id: string; color: string }) {
  return (
    <filter
      id={id}
      x="-10%"
      y="-10%"
      width="125%"
      height="125%"
      colorInterpolationFilters="sRGB"
    >
      <feOffset in="SourceAlpha" dx="7" dy="8" result="a" />
      <feFlood floodColor={color} floodOpacity="0.5" />
      <feComposite in2="a" operator="in" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}

function Thing({ slug, id }: { slug: CoinSlug; id: string }) {
  const { place, hue } = coinOf(slug);
  const move = isGameSlug(slug) ? GAMES[slug].move : undefined;
  return (
    <>
      <HardShadow
        id={`${id}s`}
        color={slug === "montaggio" ? "#032A26" : HUES[hue].dark}
      />
      <g filter={`url(#${id}s)`}>
        <g transform={`translate(${place[0]} ${place[1]}) scale(${place[2]})`}>
          <g className={cn(styles.object, move && styles[move])}>
            {isGameSlug(slug) ? OBJECT[slug] : TRIAL_OBJECT[slug]}
          </g>
        </g>
      </g>
    </>
  );
}

const useSafeId = () => `g${useId().replace(/\W/g, "")}`;

/**
 * A game's coin, `size` pixels across. `label` is what a screen reader says (the game's
 * title and its state, in words); without it the coin is decoration beside a name.
 * `ring` puts it on a white rim, for a coin that sits on the landscape or crosses a
 * panel's edge. `live` moves it: at most one on a screen.
 */
export function Coin({
  slug,
  state = "ready",
  size = 88,
  label,
  ring = false,
  live = false,
  className,
}: {
  slug: CoinSlug;
  state?: CoinState;
  size?: number;
  label?: string;
  ring?: boolean;
  live?: boolean;
  className?: string;
}) {
  const id = useSafeId();
  const hue = HUES[coinOf(slug).hue];
  return (
    <span
      className={cn(
        styles.coin,
        ring && styles.ringed,
        live && styles.live,
        state === "locked" && styles.locked,
        state === "next" && styles.next,
        className
      )}
      style={{ width: size, height: size }}
      data-state={state}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      <svg
        className={styles.face}
        width={size}
        height={size}
        viewBox="10 14 220 220"
        overflow="visible"
      >
        <circle cx="120" cy="124" r="108" fill={hue.dark} />
        <circle cx="120" cy="124" r="98" fill={hue.main} />
        <clipPath id={`${id}c`}>
          <circle cx="120" cy="124" r="98" />
        </clipPath>
        <g clipPath={`url(#${id}c)`}>
          {slug === "banco-del-mercato" && AWNING.coin}
          {isGameSlug(slug) ? WORLD[slug] : TRIAL_WORLD[slug]}
        </g>
        <Thing slug={slug} id={id} />
      </svg>
      {state === "done" && (
        <span
          className={styles.badge}
          style={{ background: "#435191", color: "#FFFFFF" }}
        >
          <svg viewBox="0 0 24 24">
            <path
              d="M5 12 L10 17 L19 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
      {state === "locked" && (
        <span
          className={styles.badge}
          style={{ background: "#1C2548", color: "#FFFFFF" }}
        >
          <svg viewBox="0 0 24 24">
            <rect
              x="5"
              y="11"
              width="14"
              height="9"
              rx="3"
              fill="currentColor"
            />
            <path
              d="M8 11 V8 A4 4 0 0 1 16 8 V11"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
            />
          </svg>
        </span>
      )}
    </span>
  );
}

/**
 * The coin's own world opened up: the picture at the top of a game's page, with the
 * object alive in it. It fills its (positioned) parent and is always decoration. The
 * world is cut where it must be; the object is always whole, in the room that neither
 * the way back nor the panel below covers (`.g-game-figure`).
 */
export function GameScene({
  slug,
  className,
}: {
  slug: GameSlug;
  className?: string;
}) {
  const id = useSafeId();
  const { hue } = GAMES[slug];
  const top = 216.6 - 222;
  return (
    <div aria-hidden className={cn("absolute inset-0", styles.live, className)}>
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 240 216.6"
        preserveAspectRatio="xMidYMax slice"
      >
        <rect
          x="-400"
          y="-400"
          width="1040"
          height="640"
          fill={HUES[hue].main}
        />
        <g transform={`translate(0 ${top})`}>
          {slug === "banco-del-mercato" && AWNING.page}
          {WORLD[slug]}
        </g>
      </svg>
      <div className="g-game-figure">
        <svg
          className="block h-full w-full"
          viewBox="14 24 212 206"
          preserveAspectRatio="xMidYMax meet"
          overflow="visible"
        >
          <Thing slug={slug} id={id} />
        </svg>
      </div>
    </div>
  );
}
