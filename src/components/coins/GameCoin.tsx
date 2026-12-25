/**
 * The coin of any exercise: its own for the six picture-book games and the first
 * try-outs, a plain disc for an exercise that has none (an older package, a new one).
 */
import { GlassIcon, IconDisc } from "@/components/glass";
import { Coin, type CoinState } from "./Coin";
import { hasCoin } from "./games";

export function GameCoin({
  slug,
  size = 88,
  ...rest
}: {
  slug: string;
  state?: CoinState;
  size?: number;
  label?: string;
  ring?: boolean;
  live?: boolean;
}) {
  if (hasCoin(slug)) return <Coin slug={slug} size={size} {...rest} />;
  return (
    <span
      className="inline-flex flex-none items-center justify-center"
      style={{ width: size, height: size }}
      role={rest.label ? "img" : undefined}
      aria-label={rest.label}
    >
      <IconDisc>
        <GlassIcon name={rest.state === "done" ? "tick" : "games"} size={30} />
      </IconDisc>
    </span>
  );
}
