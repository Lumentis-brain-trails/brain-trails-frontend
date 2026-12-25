"use client";

/**
 * A game of the story that is still being built: the design gives it a page of the first
 * notebook, and it is not made yet. It is shown where it belongs, with its name, what it
 * exercises and a line of what it will be, said plainly to be under construction, and
 * passed by hand: one button, pressed by the person, never a timer. Nothing about it is
 * scored, opened or counted.
 *
 * Until the real one is made it may have a prototype (`src/prototypes`): the page then
 * says so and offers it, and what is played there is counted nowhere.
 *
 * The same calm page stands in a session (the button skips it and the games follow) and
 * behind its tile among the games (nothing to skip: the way back is at the top). Twin of the phone app's.
 */
import { useLocale, useTranslations } from "next-intl";
import { Character } from "@/components/cast/Character";
import type { Who } from "@/components/cast/shapes";
import { GameCoin } from "@/components/coins/GameCoin";
import { BigButton, Foot, Panel, Screen } from "@/components/glass";
import { FocusTitle } from "@/components/moments/Moment";
import { FreeGame } from "@/components/training/FreeGame";
import { prototypeVersion } from "@/prototypes";
import { FUTURE_GAMES, storyLocale } from "@/story";

/** Seconds asked of a prototype: one short go. */
const PROTOTYPE_S = 120;

export function BuildingMoment({
  game,
  teller,
  place,
  above,
  onSkip,
  onPlay,
}: {
  game: (typeof FUTURE_GAMES)[number];
  /** Whose story it is: who stands above the card. */
  teller: Who;
  /** The page it belongs to: its place and year. */
  place: { page: number; place: string; year: number } | null;
  /** The way out, at the top. */
  above?: React.ReactNode;
  /** Passes it by, in a session. */
  onSkip?: () => void;
  /** Plays the game's prototype, where there is one. */
  onPlay?: () => void;
}) {
  const t = useTranslations("story.games");
  const locale = storyLocale(useLocale());
  return (
    <Screen horizon={250}>
      {above}
      <div className="g-moment-figure flex justify-center">
        <Character who={teller} pose="explain" size={200} />
      </div>
      <Panel tone="strong" className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <GameCoin slug={game.slug} size={72} />
          <div className="min-w-0">
            <FocusTitle>{game.title[locale]}</FocusTitle>
            <p className="g-small mt-1 mb-0">{game.area[locale]}</p>
          </div>
        </div>
        <b className="g-tag self-start">
          {t(onPlay ? "prototype" : "building")}
        </b>
        <p className="g-body m-0">{game.what[locale]}</p>
        {place && <p className="g-small m-0">{t("belongs", place)}</p>}
        <p className="g-small m-0">
          {t(onPlay ? "prototypeText" : "buildingText")}
        </p>
      </Panel>
      <Foot>
        {onPlay && (
          <BigButton icon="play" onClick={onPlay}>
            {t("try")}
          </BigButton>
        )}
        {onSkip && (
          <BigButton kind={onPlay ? "quiet" : undefined} onClick={onSkip}>
            {t("skip")}
          </BigButton>
        )}
      </Foot>
    </Screen>
  );
}

/** One go at a prototype: the game over the whole page, and back when it is over. */
export function PrototypeStage({
  slug,
  onEnd,
}: {
  slug: string;
  /** The visit's summary: `left` when the person went away from the pause. */
  onEnd: (summary: Record<string, unknown>) => void;
}) {
  const game = FUTURE_GAMES.find((one) => one.slug === slug);
  const version = prototypeVersion(slug);
  if (!game || !version) return null;
  return (
    <FreeGame
      card={{ slug, version, title: game.title }}
      seconds={PROTOTYPE_S}
      onEnd={onEnd}
    />
  );
}
