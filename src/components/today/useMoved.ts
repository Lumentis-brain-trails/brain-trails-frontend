"use client";

/**
 * What is said of the levels where the day's games are listed: which of them open at a
 * new level, and which take a step back to find the person's pace. One kind line, or
 * undefined when every game starts where it did (and from a backend that does not say).
 */
import { useLocale, useTranslations } from "next-intl";
import { localized } from "@/lib/exercises/catalogue";
import type { ProgramSlot } from "@/lib/programs";

export function useMoved(slots: readonly ProgramSlot[]): string | undefined {
  const t = useTranslations("app.today.moved");
  const locale = useLocale();
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const said = (["up", "down"] as const).flatMap((way) => {
    const games = slots
      .filter((slot) => slot.moved === way)
      .map((slot) => localized(slot.title, locale) || slot.exercise);
    return games.length > 0
      ? [t(way, { games: list.format([...new Set(games)]) })]
      : [];
  });
  return said.join(" ") || undefined;
}
