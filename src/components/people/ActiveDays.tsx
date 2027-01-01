"use client";

/**
 * Four weeks of somebody's days in the width of a cell: a tall mark for a day they were
 * active, a short one for the others, a wider gap between two weeks. Two heights and not
 * two colours, so a grey print says the same; in words for whoever does not see it.
 */
import { useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import { formatDay } from "@/lib/format";
import { activeStrip } from "@/lib/people";

const STEP = 5;
const WEEK_GAP = 3;
const H = 18;
const W = 28 * STEP + 3 * WEEK_GAP;

export function ActiveDays({ days }: { days: readonly string[] }) {
  const t = useTranslations("admin.people.days");
  const locale = useFormatLocale();
  const strip = activeStrip(days);
  const last = strip.findLast((d) => d.active);
  return (
    <svg
      role="img"
      aria-label={
        last
          ? t("said", {
              n: strip.filter((d) => d.active).length,
              // noon, so that the day is that day in every time zone
              date: formatDay(`${last.day}T12:00:00`, locale),
            })
          : t("none")
      }
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      className="block max-w-full"
      suppressHydrationWarning
    >
      {strip.map(({ day, active }, i) => (
        <rect
          key={day}
          data-active={active ? "" : undefined}
          x={i * STEP + Math.floor(i / 7) * WEEK_GAP}
          y={active ? 0 : H - 4}
          width={STEP - 1.5}
          height={active ? H : 4}
          rx="1"
          fill={active ? "var(--accent)" : "var(--hairline-strong)"}
        />
      ))}
    </svg>
  );
}
