/**
 * How a game is put into words for the person: its cognitive area and, on an
 * opened session, what it measures with the value and its unit spelled out.
 *
 * What is measured is said in the person's own words (`statistics.measure.*`). A number is
 * never left alone: a time is so many milliseconds, an angle so many degrees, and a
 * count is read beside what it counts ("Objects kept in mind: 3.5").
 */
import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { isGameSlug } from "@/components/coins/games";
import { digitsOf, isAngle, isTime, metricOf, shown } from "@/lib/statistics";

export interface MeasureWords {
  /** The cognitive area a game trains, as "How it is going" names it. */
  area: (exercise: string, area: string) => string;
  /** "How long the scene stayed visible: 338 milliseconds". */
  measured: (
    value: number,
    key: string,
    unit: string | null | undefined
  ) => string;
}

export function useMeasureWords(): MeasureWords {
  const t = useTranslations("statistics");
  const tArea = useTranslations("glass.area");
  const locale = useLocale();
  return useMemo(() => {
    // what the game measures, as the start of a line
    const what = (key: string) => {
      const metric = metricOf(key);
      const words = t.has(`measure.${metric}` as "measure.other")
        ? t(`measure.${metric}` as "measure.other")
        : t("measure.other");
      return words.charAt(0).toUpperCase() + words.slice(1);
    };
    // a value with its unit in words: "338 milliseconds", "45 degrees", "3.5"
    const value = (
      amount: number,
      key: string,
      unit: string | null | undefined
    ) => {
      const count = shown(amount, key, unit);
      if (isTime(key, unit)) return t("unit.ms", { count });
      if (isAngle(key, unit)) return t("unit.deg", { count });
      const digits = digitsOf(key, unit);
      const number = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 0,
        maximumFractionDigits: digits,
      }).format(count);
      // a unit the app has no word for is said as the backend names it
      return unit ? `${number} ${unit}` : number;
    };
    return {
      area: (exercise, area) => (isGameSlug(exercise) ? tArea(exercise) : area),
      measured: (amount, key, unit) =>
        t("measured", { what: what(key), value: value(amount, key, unit) }),
    };
  }, [t, tArea, locale]);
}
