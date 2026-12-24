"use client";

/** A game of the story still being built, by the page it belongs to; see `Building`. */
import { useTranslations } from "next-intl";
import { use } from "react";
import { BigButton, Screen } from "@/components/glass";
import { BuildingMoment } from "@/components/story/Building";
import { useStoryPage } from "@/components/story/useStoryPage";
import { futureGameAt, positionAt } from "@/story";

export default function BuildingPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const page = Number(use(params).page);
  const t = useTranslations("glass");
  const game = futureGameAt(page);
  const view = useStoryPage(game !== null);
  if (!view || !game) return <Screen>{null}</Screen>;
  const content = positionAt(view.story, page).content;
  return (
    <BuildingMoment
      game={game}
      teller={view.teller}
      place={content && { page, place: content.place, year: content.year }}
    >
      <BigButton href="/exercises">{t("back")}</BigButton>
    </BuildingMoment>
  );
}
