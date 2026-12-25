"use client";

/**
 * The games (plan V5 C3; the glass look, plan V6): every published game, to play freely,
 * for every tier. Behind the flag `exercises` alone: playing freely needs neither tiers
 * nor programs. Two across on a phone, so that many are in sight at once.
 *
 * With the story they stand in the order its pages open them, the first try-outs among
 * the others, every tile of the same size. One the pages have not opened yet is still
 * here, in outline with the page it opens at: never hidden, never an error. A game the
 * person has already played, in a session or on their own, or that today's session asks
 * for, is open whatever the page.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { GameTile } from "@/components/coins/GameTile";
import { isGameSlug } from "@/components/coins/games";
import { Notice, SkyHeader } from "@/components/glass";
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
import {
  FUTURE_GAMES,
  PAGES_PER_NOTEBOOK,
  gameOpensAt,
  storyLocale,
} from "@/story";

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
  const tStory = useTranslations("story.games");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const cards = useExercises();
  const rounds = useExerciseRounds().data ?? [];
  const kept = useExerciseLevels().data ?? [];
  const today = playedToday(rounds, now);
  const story = useStory();
  // a failed refresh of something already on screen is not worth a notice
  if (!cards.data)
    return cards.isError ? (
      <Notice kind="problem">{errorMessage(cards.error)}</Notice>
    ) : null;
  // the story puts them in order: drawn once, not moved under a finger
  if (story.kind === "loading") return null;
  if (cards.data.length === 0)
    return <Notice title={t("empty")}>{t("emptyText")}</Notice>;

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
  /** The page a closed one opens at: a few words to see, the whole sentence to hear. */
  const opensAt = (atPage: number) => {
    const notebook = Math.floor((atPage - 1) / PAGES_PER_NOTEBOOK) + 1;
    const page = ((atPage - 1) % PAGES_PER_NOTEBOOK) + 1;
    return notebook === 1
      ? { tag: tStory("fromPage", { page }), says: tStory("opensAt", { page }) }
      : {
          tag: tStory("fromPageLater", { page, notebook }),
          says: tStory("opensLater", { page, notebook }),
        };
  };
  type Tile = React.ComponentProps<typeof GameTile>;
  const tiles: Tile[] = trailOrder(cards.data).map((card) => {
    const atPage = waiting.get(card.slug);
    return {
      slug: card.slug,
      title: localized(card.title, locale) || card.slug,
      note: isGameSlug(card.slug) ? tArea(card.slug) : undefined,
      ...(atPage !== undefined
        ? opensAt(atPage)
        : {
            tag: standing(card.slug),
            href: exerciseHref(card.slug, { version: card.version }),
            state: today.has(card.slug) ? "done" : "ready",
          }),
    };
  });
  if (story.kind === "story") {
    const here = story.progress.here.page;
    for (const game of FUTURE_GAMES)
      tiles.push({
        slug: game.slug,
        title: game.title[storyLocale(locale)],
        note: game.area[storyLocale(locale)],
        ...(game.page <= here
          ? {
              tag: tStory(isPrototype(game.slug) ? "prototype" : "building"),
              href: `/path/building/${game.page}`,
            }
          : opensAt(game.page)),
      });
    // in the order the pages open them; games of the same page keep the trail's
    tiles.sort((a, b) => gameOpensAt(a.slug) - gameOpensAt(b.slug));
  }
  return (
    <ul className="g-tiles m-0 list-none p-0">
      {tiles.map((tile) => (
        <li key={tile.slug} className="flex">
          <GameTile className="flex-1" {...tile} />
        </li>
      ))}
    </ul>
  );
}
