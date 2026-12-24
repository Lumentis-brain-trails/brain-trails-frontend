/** A game on the Games page: a tile in its colour, two hills, its coin on a pale rim. */
import Link from "next/link";
import { cn } from "@/components/ui";
import { Coin, type CoinState } from "./Coin";
import { GAMES, type GameSlug, HUES } from "./games";

/** `note` is the ability, in two or three words; `state` as on the coin. */
export function GameTile({
  slug,
  title,
  note,
  href,
  state,
  className,
}: {
  slug: GameSlug;
  title: string;
  note?: string;
  href: string;
  state?: CoinState;
  className?: string;
}) {
  const hue = HUES[GAMES[slug].hue];
  return (
    <Link
      href={href}
      className={cn("g-tile pressable", className)}
      style={{ background: hue.main, color: hue.on }}
    >
      <svg
        aria-hidden
        viewBox="0 0 173 206"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <path d="M40 206 C61 150 130 145 201 158 V206 Z" fill={hue.shade} />
        <path d="M-21 206 V176 C21 148 80 152 121 206 Z" fill={hue.dark} />
      </svg>
      <span className="relative flex flex-col gap-1">
        <span className="g-tile-title">{title}</span>{" "}
        {note && <span className="g-small">{note}</span>}
      </span>
      <span className="relative mt-auto self-end rounded-full bg-[#FFF8EA] p-[3px] leading-[0]">
        <Coin slug={slug} state={state} size={104} />
      </span>
    </Link>
  );
}
