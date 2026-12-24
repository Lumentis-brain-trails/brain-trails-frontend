/**
 * A game on the Games page: its coin, its name and what it trains, on the room's own
 * paper. The coin is the only thing in the game's colour: six tiles in six colours read
 * as noise, and two across they are all in sight at once.
 */
import Link from "next/link";
import { cn } from "@/components/ui";
import { Panel } from "@/components/glass/Panel";
import { Coin, type CoinState } from "./Coin";
import type { GameSlug } from "./games";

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
  return (
    <Panel
      as={Link}
      href={href}
      tone="strong"
      pad={false}
      className={cn("g-tile pressable", className)}
    >
      <Coin slug={slug} state={state} size={62} />
      <span className="g-body font-bold">{title}</span>{" "}
      {note && <span className="g-small">{note}</span>}
    </Panel>
  );
}
