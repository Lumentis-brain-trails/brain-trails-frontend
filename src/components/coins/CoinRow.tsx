/** Coins joined by the dotted trail, and the golden stamp of a finished day. */
import { Fragment } from "react";
import { Coin, type CoinState } from "./Coin";
import type { GameSlug } from "./games";

/**
 * A session's games in the order they are played. `big` is the index of the one that
 * stands out (the next one, between two games).
 */
export function CoinRow({
  coins,
  size = 84,
  big,
}: {
  coins: { slug: GameSlug; state?: CoinState; label?: string }[];
  size?: number;
  big?: number;
}) {
  return (
    <div className="flex items-center justify-between">
      {coins.map(({ slug, state, label }, i) => (
        <Fragment key={`${slug}-${i}`}>
          {i > 0 && (
            <svg
              aria-hidden
              className="h-3 min-w-5 flex-1"
              viewBox="0 0 44 12"
              preserveAspectRatio="xMidYMid meet"
            >
              <path
                d="M7 6 H40"
                fill="none"
                stroke="var(--g-dots, #83a7e3)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="0 15"
              />
            </svg>
          )}
          <Coin
            slug={slug}
            state={state}
            label={label}
            size={i === big ? Math.round(size * 1.5) : size}
            live={i === big}
          />
        </Fragment>
      ))}
    </div>
  );
}

/** The golden stamp: today's games are done. `label` for a screen reader. */
export function Medal({
  size = 150,
  label,
}: {
  size?: number;
  label?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      <path d="M62 130 L44 196 L74 180 L92 200 L104 140 Z" fill="#F27A6E" />
      <path d="M138 130 L156 196 L126 180 L108 200 L96 140 Z" fill="#D9574F" />
      <circle cx="107" cy="92" r="76" fill="#8A5A08" opacity="0.45" />
      <circle cx="100" cy="84" r="78" fill="#8A5A08" />
      <circle cx="100" cy="84" r="68" fill="#F9CB46" />
      <circle cx="100" cy="84" r="54" fill="#FEEBAE" />
      <path
        d="M74 86 L93 106 L130 64"
        fill="none"
        stroke="#17302C"
        strokeWidth="13"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
