"use client";

/**
 * The games (plan V5 C3; the glass look, plan V6): every published game, to play freely,
 * for every tier. Behind the flag `exercises` alone: playing freely needs neither tiers
 * nor programs. Two across on a phone, so that the six are all in sight at once.
 *
 * With the story, a game its pages have not opened yet is still here, drawn in outline
 * with the page it opens at: never hidden, never an error. One the person has already
 * played, in a session or on their own, is open whatever the page. The story's games
 * that are still being built follow, by name.
 */
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { GameCoin } from "@/components/coins/GameCoin";
import { GameTile } from "@/components/coins/GameTile";
import { isGameSlug } from "@/components/coins/games";
import {
  Card,
  GlassIcon,
  IconDisc,
  Notice,
  SkyHeader,
} from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  exerciseHref,
  localized,
  useExerciseLevels,
  useExercises,
} from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { standingOf, trailOrder } from "@/lib/exercises/trail";
import { useAppConfig } from "@/lib/features";
import { useStory } from "@/lib/story";
import { playedToday } from "@/lib/today";
import { isPrototype } from "@/prototypes";
import { FUTURE_GAMES, PAGES_PER_NOTEBOOK, storyLocale } from "@/story";

export default function GamesPage() {
  const t = useTranslations("app.games");
  const config = useAppConfig();
  // null while the flags are asked: the page waits rather than say "closed" for a moment
  const on = config.isPending
    ? null
    : config.data?.features?.exercises === true;
  return (
    <AppScreen horizon={170}>
      <SkyHeader title={t("title")} below={t("intro")} />
      {on === false && <Notice>{t("closed")}</Notice>}
      {on && <Tiles />}
    </AppScreen>
  );
}

function Tiles() {
  const t = useTranslations("app.games");
  const tArea = useTranslations("glass.area");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const cards = useExercises();
  const rounds = useExerciseRounds().data ?? [];
  const kept = useExerciseLevels().data ?? [];
  const today = playedToday(rounds, now);
  const story = useStory();
  // the games the story has not opened yet, with the page each opens at
  const waiting = new Map(
    story.kind === "story"
      ? story.progress.games.waiting.map((game) => [game.slug, game.atPage])
      : []
  );
  /** Where the person stands in a game, in the tile's own words. */
  const standing = (slug: string) => {
    const level = standingOf(rounds, kept, slug);
    return level.played ? t("level", { level: level.level }) : t("new");
  };
  // a failed refresh of something already on screen is not worth a notice
  if (!cards.data)
    return cards.isError ? (
      <Notice kind="problem">{errorMessage(cards.error)}</Notice>
    ) : null;
  const games = trailOrder(cards.data);
  if (games.length === 0)
    return <Notice title={t("empty")}>{t("emptyText")}</Notice>;
  return (
    <ul className="g-tiles m-0 list-none p-0">
      {games.map((card) => {
        const title = localized(card.title, locale) || card.slug;
        const href = exerciseHref(card.slug, { version: card.version });
        return (
          <li key={card.slug} className="flex">
            {waiting.has(card.slug) ? (
              <WaitingTile
                slug={card.slug}
                title={title}
                atPage={waiting.get(card.slug)!}
              />
            ) : isGameSlug(card.slug) ? (
              <GameTile
                className="flex-1"
                slug={card.slug}
                title={title}
                note={tArea(card.slug)}
                tag={standing(card.slug)}
                href={href}
                state={today.has(card.slug) ? "done" : "ready"}
              />
            ) : (
              <Card
                href={href}
                arrow
                art={
                  <IconDisc>
                    <GlassIcon name="games" size={28} />
                  </IconDisc>
                }
                title={title}
              />
            )}
          </li>
        );
      })}
      {story.kind === "story" &&
        FUTURE_GAMES.map((game) => (
          <li key={game.page} className="flex">
            <BuildingTile
              title={game.title[storyLocale(locale)]}
              area={game.area[storyLocale(locale)]}
              page={game.page}
              prototype={isPrototype(game.slug)}
            />
          </li>
        ))}
    </ul>
  );
}

/**
 * A game the story has not opened yet: its coin and its name in outline, and the page of
 * the notebook it opens at. Not a button and not an error: something to look forward to.
 */
function WaitingTile({
  slug,
  title,
  atPage,
}: {
  slug: string;
  title: string;
  atPage: number;
}) {
  const t = useTranslations("story.games");
  const notebook = Math.floor((atPage - 1) / PAGES_PER_NOTEBOOK) + 1;
  const page = ((atPage - 1) % PAGES_PER_NOTEBOOK) + 1;
  return (
    <div className="g-tile g-tile-outline flex-1">
      <GameCoin slug={slug} state="locked" size={62} />
      <span className="g-body font-bold">{title}</span>
      <span className="g-small">
        {notebook === 1
          ? t("opensAt", { page })
          : t("opensLater", { page, notebook })}
      </span>
    </div>
  );
}

/**
 * A game of the story that does not exist yet: its name and what it exercises, in
 * outline, and that it is being built. No coin and no level. It opens a calm page of its
 * own, which says the same and where the game belongs; it is counted nowhere.
 */
function BuildingTile({
  title,
  area,
  page,
  prototype,
}: {
  title: string;
  area: string;
  page: number;
  /** There is a stand-in for it: the tile says so, and its page offers it. */
  prototype: boolean;
}) {
  const t = useTranslations("story.games");
  return (
    <Link
      href={`/path/building/${page}`}
      className="g-tile g-tile-outline pressable flex-1 justify-center"
    >
      <span className="g-body font-bold">{title}</span>{" "}
      <span className="g-small">{area}</span>{" "}
      <span className="g-small font-bold">
        {t(prototype ? "prototype" : "building")}
      </span>
    </Link>
  );
}
