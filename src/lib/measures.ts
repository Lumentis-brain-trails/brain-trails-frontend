/**
 * How the clinic writes a measure (plan V6, sprint 5): its name, its unit, its value in
 * the reader's language, and why one is missing. The words are the statistical report's
 * (backend `pipeline/patient_report/words.py`), so the page and the paper say the same.
 *
 * Nothing here says whether a value is good: a measure has a direction of its scale
 * (`lower_is_faster`), never of the person (gap L15).
 */
import { useTranslations } from "next-intl";
import { useCallback, useMemo } from "react";
import { useFormatLocale } from "@/i18n/formatLocale";
import type { components } from "@/lib/api-types";
import { isGameSlug } from "@/components/coins/games";

export type Point = components["schemas"]["MeasurePoint"];

/** `game.cucina.objects_held` -> its game and metric; `rest_open.rel_alpha` -> its block. */
export function splitKey(key: string): {
  block: string;
  game: string | null;
  metric: string;
} {
  const parts = key.split(".");
  if (parts[0] === "game" && parts.length === 3)
    return { block: "game", game: parts[1], metric: parts[2] };
  return { block: parts[0], game: null, metric: parts.slice(1).join(".") };
}

/** The readings at rest that have a name on a clinic's page (backend `TIMELINE`). */
const NAMED = new Set([
  "rest_open.rel_alpha",
  "rest_closed.rel_alpha",
  "rest_closed.peak_alpha",
  "rest.alpha_closed_open",
  "rest_open.ratio_theta_beta",
  "rest_closed.hr_bpm",
]);

/**
 * Whether a session's value belongs on the page. A session carries the whole catalogue
 * of readings at rest, thirty and more; the page keeps the few that are drawn over the
 * weeks, and the statistical report has them all with how far each repeats.
 */
export function isNamed(key: string): boolean {
  return !key.startsWith("rest") || NAMED.has(key);
}

/** Digits after the point, by metric: as many as the report prints. */
const DIGITS: Record<string, number> = {
  rel_alpha: 3,
  ratio_theta_beta: 2,
  alpha_closed_open: 2,
  peak_alpha: 2,
  good_minutes: 1,
  d_prime: 2,
  rt_cv: 2,
  accuracy: 2,
  objects_held: 1,
  friends_followed: 1,
  turn_deg: 0,
  throughput_per_min: 1,
};

type Unit = { kind: "sign"; text: string } | { kind: "word"; key: UnitKey };
type UnitKey = "share" | "ratio" | "bpm" | "perMin";

/** The unit after a number: a symbol as it is, or a word of the catalogue. */
export function unitOf(
  metric: string,
  unit: string | null | undefined
): Unit | null {
  if (metric.endsWith("_ms") || unit === "ms")
    return { kind: "sign", text: " ms" };
  if (metric.endsWith("_deg") || unit === "deg")
    return { kind: "sign", text: "°" };
  if (metric === "good_minutes" || unit === "min")
    return { kind: "sign", text: " min" };
  if (metric === "throughput_per_min") return { kind: "word", key: "perMin" };
  if (unit === "Hz") return { kind: "sign", text: " Hz" };
  if (unit === "share 0-1") return { kind: "word", key: "share" };
  if (unit === "ratio") return { kind: "word", key: "ratio" };
  if (unit === "beats/min") return { kind: "word", key: "bpm" };
  return null;
}

export interface MeasureWords {
  /** The whole name: "Attraversamento, how long the scene stayed visible". */
  name: (key: string) => string;
  /** The game or the block alone; null for a measure of the whole session. */
  where: (key: string) => string | null;
  /** What is measured, alone. */
  what: (key: string) => string;
  /** A value with its symbol ("381 ms"); a unit that is a word is left to `unit`. */
  value: (key: string, value: number, unit?: string | null) => string;
  /** The unit when it is a word: "share 0-1"; null when the symbol is already said. */
  unit: (key: string, unit?: string | null) => string | null;
  /** Why a value is not there. */
  reason: (reason: Reason) => string;
  /** Any number in the reader's language. */
  number: (value: number, digits: number) => string;
}

export type Reason = string | { code: string; [detail: string]: unknown };

/** The words of a measure in the reader's language. */
export function useMeasureWords(): MeasureWords {
  const t = useTranslations("clinic");
  const tTherapy = useTranslations("therapy");
  const locale = useFormatLocale();
  const number = useCallback(
    (value: number, digits: number) =>
      value.toLocaleString(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    [locale]
  );
  return useMemo(() => {
    const where = (key: string) => {
      const { block, game } = splitKey(key);
      const family = game ?? block;
      if (family === "session" || family === "rest") return null;
      if (t.has(`block.${family}` as never))
        return t(`block.${family as "rest_open"}`);
      return tTherapy.has(`families.${family}` as never)
        ? tTherapy(`families.${family as "coding"}`)
        : family;
    };
    const what = (key: string) => {
      const { metric } = splitKey(key);
      return t.has(`measure.${metric}` as never)
        ? t(`measure.${metric as "rel_alpha"}`)
        : metric;
    };
    return {
      where,
      what,
      name: (key) => {
        const { block, game } = splitKey(key);
        const place = where(key);
        // a game leads with its name, a reading with what was read
        return place === null
          ? what(key)
          : game !== null || !t.has(`block.${block}` as never)
            ? `${place}, ${what(key)}`
            : `${what(key)}, ${place}`;
      },
      value: (key, value, unit) => {
        const { metric } = splitKey(key);
        const sign = unitOf(metric, unit);
        return `${number(value, DIGITS[metric] ?? (sign?.kind === "sign" ? 0 : 2))}${
          sign?.kind === "sign" ? sign.text : ""
        }`;
      },
      unit: (key, unit) => {
        const word = unitOf(splitKey(key).metric, unit);
        return word?.kind === "word" ? t(`unit.${word.key}`) : null;
      },
      reason: (reason) => {
        const detail = typeof reason === "string" ? { code: reason } : reason;
        const { code } = detail;
        if (code === "too_little_signal") {
          const good = (detail as { good_s?: unknown }).good_s;
          const needed = (detail as { needed_s?: unknown }).needed_s;
          return typeof good === "number" && typeof needed === "number"
            ? t("reason.too_little_signal", {
                good: Math.round(good),
                needed: Math.round(needed),
              })
            : t("reason.too_little_signal_short");
        }
        return t.has(`reason.${code}` as never)
          ? t(`reason.${code as "no_peak"}`)
          : t("reason.other");
      },
      number,
    };
  }, [t, tTherapy, number]);
}

/** Whether a measure of the timeline is a score of one of the games. */
export function isGameMeasure(key: string): boolean {
  const { game } = splitKey(key);
  return game !== null && isGameSlug(game);
}

export interface Line {
  level: number | null;
  series: number | null;
  measurement: boolean;
  points: Point[];
}

/**
 * The points that may be joined, one group for each task: the same level and the same
 * series (a version of the game that changed what the number means starts another).
 * Oldest first, both the groups and the points within them (gap L5).
 */
export function linesOf(points: readonly Point[]): Line[] {
  const lines = new Map<string, Line>();
  for (const p of [...points].sort((a, b) => (a.at < b.at ? -1 : 1))) {
    const key = `${p.level ?? null}|${p.series ?? null}|${p.measurement === true}`;
    const line = lines.get(key);
    if (line) line.points.push(p);
    else
      lines.set(key, {
        level: p.level ?? null,
        series: p.series ?? null,
        measurement: p.measurement === true,
        points: [p],
      });
  }
  return [...lines.values()];
}
