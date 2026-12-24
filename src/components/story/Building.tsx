"use client";

/**
 * A game of the story that is still being built: the design gives it a page of the first
 * notebook, and it is not made yet. It is shown where it belongs, with its name, what it
 * exercises and a line of what it will be, said plainly to be under construction, and
 * passed by hand: one button, pressed by the person, never a timer. Nothing about it is
 * scored, opened or counted.
 *
 * The same calm page stands in a session (the button skips it and the games follow) and
 * behind its tile among the games (the button goes back).
 */
import { useLocale, useTranslations } from "next-intl";
import { Character } from "@/components/cast/Character";
import type { Who } from "@/components/cast/shapes";
import { Foot, Panel, Screen } from "@/components/glass";
import { FocusTitle } from "@/components/moments/Moment";
import { type FUTURE_GAMES, storyLocale } from "@/story";

export function BuildingMoment({
  game,
  teller,
  place,
  children,
}: {
  game: (typeof FUTURE_GAMES)[number];
  /** Whose story it is: who stands above the card. */
  teller: Who;
  /** The page it belongs to: its place and year. */
  place: { page: number; place: string; year: number } | null;
  /** The one button: "Skip" in a session, "Back" from the games. */
  children: React.ReactNode;
}) {
  const t = useTranslations("story.games");
  const locale = storyLocale(useLocale());
  return (
    <Screen horizon={250}>
      <div className="g-moment-figure flex justify-center">
        <Character who={teller} pose="explain" size={200} />
      </div>
      <Panel tone="strong" className="flex flex-col gap-2">
        <div>
          <FocusTitle>{game.title[locale]}</FocusTitle>
          <p className="g-small mt-1 mb-0">{game.area[locale]}</p>
        </div>
        <b className="g-tag self-start">{t("building")}</b>
        <p className="g-body m-0">{game.what[locale]}</p>
        {place && <p className="g-small m-0">{t("belongs", place)}</p>}
        <p className="g-small m-0">{t("buildingText")}</p>
      </Panel>
      <Foot>{children}</Foot>
    </Screen>
  );
}
