"use client";

/** What the two pages of the person's statistics share. */
import { useLocale, useTranslations } from "next-intl";
import { GameCoin } from "@/components/coins/GameCoin";
import { BigButton, Panel } from "@/components/glass";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { useMe } from "@/lib/me";
import { useMeasureWords } from "./words";

/**
 * What a Free person finds here: what the page is and that it comes with Pro. It informs
 * and does not press: one quiet way to "Your plan", and none for a clinic's patient,
 * whose plan is the clinic's.
 */
export function ComesWithPro() {
  const t = useTranslations("statistics.pro");
  const tPlan = useTranslations("app.me.plan");
  const patient = useMe().data?.shell === "client";
  return (
    <Panel tone="strong" className="flex flex-col gap-3">
      <h2 className="g-heading m-0">{t("title")}</h2>
      <p className="g-body m-0">{t("text")}</p>
      {!patient && (
        <BigButton kind="quiet" href="/account/plan">
          {tPlan("row")}
        </BigButton>
      )}
    </Panel>
  );
}

/** A game's name in the reader's language; its slug when the catalogue has none. */
export function useGameTitle(slug: string): string {
  const locale = useLocale();
  const cards = useExercises().data;
  return localized(cards?.find((c) => c.slug === slug)?.title, locale) || slug;
}

/** Whose row it is: the game's coin, what it trains, its name, and a note at the right. */
export function GameHead({
  slug,
  area,
  children,
}: {
  slug: string;
  /** The area as the backend names it, for a game the app has no words for. */
  area: string;
  children?: React.ReactNode;
}) {
  const words = useMeasureWords();
  const title = useGameTitle(slug);
  return (
    <div className="flex items-center gap-3">
      <GameCoin slug={slug} size={46} />
      <div className="min-w-0 flex-1">
        <h2 className="g-body m-0 font-bold">{words.area(slug, area)}</h2>
        <span className="g-small block">{title}</span>
      </div>
      {children}
    </div>
  );
}
