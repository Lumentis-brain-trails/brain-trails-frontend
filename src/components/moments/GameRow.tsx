/**
 * The session's games as coins on the trail: done, the next one, the ones after. `size`
 * is the most a coin takes: four of them (a round to measure and three games, gap L30)
 * get smaller together on a phone rather than leave the card.
 */
import { useTranslations } from "next-intl";
import { Fragment } from "react";
import type { CoinState } from "@/components/coins/Coin";
import { GameCoin } from "@/components/coins/GameCoin";

export interface RowGame {
  slug: string;
  title: string;
  state: CoinState;
}

export function GameRow({
  games,
  size = games.length > 3 ? 62 : 76,
}: {
  games: readonly RowGame[];
  size?: number;
}) {
  const t = useTranslations("glass.coin");
  return (
    <ul className="m-0 flex list-none items-center justify-center p-0">
      {games.map(({ slug, title, state }, i) => (
        <Fragment key={`${slug}-${i}`}>
          {i > 0 && (
            <li aria-hidden className="max-w-24 min-w-3 flex-1">
              <svg
                className="block h-3 w-full"
                viewBox="0 0 44 12"
                preserveAspectRatio="xMidYMid meet"
              >
                <path
                  d="M7 6 H40"
                  fill="none"
                  stroke="var(--g-dots)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray="0 15"
                />
              </svg>
            </li>
          )}
          <li
            className="g-row-coin min-w-0 leading-[0]"
            style={{ flex: `0 1 ${size}px` }}
          >
            <GameCoin
              slug={slug}
              state={state}
              label={t(state, { title })}
              size={size}
            />
          </li>
        </Fragment>
      ))}
    </ul>
  );
}
