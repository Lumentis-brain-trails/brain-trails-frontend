"use client";

/**
 * The games (plan V5 C3; the glass look, plan V6): every published game, to play freely,
 * for every tier. Behind the flag `exercises` alone: playing freely needs neither tiers
 * nor programs. Two across on a phone, so that the six are all in sight at once.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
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
  useExercises,
} from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { trailOrder } from "@/lib/exercises/trail";
import { useAppConfig } from "@/lib/features";
import { playedToday } from "@/lib/today";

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
  const today = playedToday(useExerciseRounds().data ?? [], now);
  if (cards.isPending) return null;
  if (cards.isError)
    return <Notice kind="problem">{errorMessage(cards.error)}</Notice>;
  const games = trailOrder(cards.data.filter((c) => c.base_url !== null));
  if (games.length === 0)
    return <Notice title={t("empty")}>{t("emptyText")}</Notice>;
  return (
    <ul className="g-tiles m-0 list-none p-0">
      {games.map((card) => {
        const title = localized(card.title, locale) || card.slug;
        const href = exerciseHref(card.slug, { version: card.version });
        return (
          <li key={card.slug} className="flex">
            {isGameSlug(card.slug) ? (
              <GameTile
                className="flex-1"
                slug={card.slug}
                title={title}
                note={tArea(card.slug)}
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
    </ul>
  );
}
