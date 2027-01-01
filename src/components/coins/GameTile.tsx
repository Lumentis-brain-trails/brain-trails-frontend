/**
 * A game on the Games page: its coin, its name and what it trains, on the room's own
 * paper. The coin is the only thing in the game's colour: twelve tiles in twelve colours
 * read as noise. Every tile is as high as the tallest (`.g-tiles`), with the coins on one
 * line at the top and the badges on one line at the bottom: a game whose name takes two
 * lines is no more important than one that takes one.
 */
import Link from "next/link";
import { cn } from "@/components/ui";
import { Panel } from "@/components/glass/Panel";
import type { CoinState } from "./Coin";
import { GameCoin } from "./GameCoin";

/**
 * `note` is the ability, in two or three words; `state` as on the coin; `tag` where the
 * person stands in the game ("Level 3", or "New" before the first round), as the phone
 * app's tile says it.
 *
 * Without `href` it has not opened yet: in outline, with the page it opens at in place of
 * the level. Not a button and not an error: something to look forward to. `says` is the
 * whole sentence for a screen reader, where the tile has room for a few words.
 */
export function GameTile({
  slug,
  title,
  note,
  tag,
  says,
  href,
  state,
  className,
}: {
  slug: string;
  title: string;
  note?: string;
  tag?: string;
  says?: string;
  href?: string;
  state?: CoinState;
  className?: string;
}) {
  const inside = (
    <>
      <GameCoin slug={slug} state={href ? state : "locked"} size={66} />
      <span className="g-body font-bold">{title}</span>{" "}
      {note && <span className="g-small">{note}</span>}{" "}
    </>
  );
  if (!href)
    return (
      <div className={cn("g-tile g-tile-outline", className)}>
        {inside}
        {tag && (
          <b className="g-small mt-auto py-1" aria-hidden={says !== undefined}>
            {tag}
          </b>
        )}
        {says && <span className="sr-only">{says}</span>}
      </div>
    );
  return (
    <Panel
      as={Link}
      href={href}
      tone="strong"
      pad={false}
      className={cn("g-tile pressable", className)}
    >
      {inside}
      {tag && <b className="g-tag g-tag-leaf g-small mt-auto">{tag}</b>}
    </Panel>
  );
}
