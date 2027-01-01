"use client";

/**
 * One thing counted for each day of a period, as bars: a question each, in the desk's own
 * ink. The day under the pointer, touched, or reached with the arrows is said in words at
 * the top, where a finger does not cover it; the highest day is written beside the line it
 * touches. The numbers are all in the table under the charts, so nothing is only here.
 */
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Card, cn } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { type DayNumbers, topOf } from "@/lib/adminNumbers";
import { formatDay } from "@/lib/format";

/** Noon, so that a day is that day in every time zone. */
export const noon = (day: string) => `${day}T12:00:00`;

/** What is drawn by day. */
export const CHARTS = ["signups", "downloads", "active_people"] as const;
type Charted = (typeof CHARTS)[number];

export function DayBars({
  measure,
  days,
  link,
}: {
  measure: Charted;
  days: readonly DayNumbers[];
  /** Where one goes from here to see who. */
  link?: React.ReactNode;
}) {
  const t = useTranslations("admin.numbers");
  const id = useId();
  const locale = useFormatLocale();
  const [at, setAt] = useState<number | null>(null);
  const values = days.map((day) => day[measure]);
  const top = topOf(values);
  const total = values.reduce((sum, value) => sum + value, 0);
  const best = values.indexOf(Math.max(...values));
  const say = (i: number) =>
    t("onDay", {
      date: formatDay(noon(days[i].day), locale),
      what: t(`count.${measure}`, { n: values[i] }),
    });
  const chosen = at !== null && at < days.length ? at : null;
  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const from = chosen ?? (step > 0 ? -1 : days.length);
    setAt(Math.min(days.length - 1, Math.max(0, from + step)));
  };
  return (
    <Card className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={id} className="text-[15px] font-semibold">
          {t(`chart.${measure}`)}
        </h3>
        {link}
      </div>
      <p aria-live="polite" className="min-h-5 text-[14px] text-ink-2">
        {chosen !== null
          ? say(chosen)
          : total === 0
            ? t("noneInPeriod")
            : t("highest", { said: say(best) })}
      </p>
      <div
        role="group"
        aria-labelledby={id}
        aria-describedby={`${id}-how`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setAt(null)}
        onPointerLeave={(event) => event.pointerType === "mouse" && setAt(null)}
        className="rounded-[var(--radius-control)]"
      >
        <span id={`${id}-how`} className="sr-only">
          {t("arrows")}
        </span>
        <div aria-hidden className="relative mt-3 border-t border-hairline">
          {total > 0 && (
            <span className="absolute right-0 bottom-full text-[12px] leading-5 text-ink-2 tabular-nums">
              {top}
            </span>
          )}
          <div
            className={cn(
              "flex h-32 items-stretch border-b border-hairline-strong",
              days.length > 45 ? "gap-px" : "gap-0.5"
            )}
          >
            {days.map((day, i) => (
              // the whole column answers, not only the bar: a low day is as easy to touch
              <div
                key={day.day}
                data-day={day.day}
                onPointerEnter={() => setAt(i)}
                onPointerDown={() => setAt(i)}
                className="flex min-w-0 flex-1 items-end justify-center"
              >
                <div
                  data-value={values[i]}
                  className={cn(
                    "w-full max-w-6 rounded-t-[3px] bg-accent transition-opacity duration-(--m-fast)",
                    chosen !== null && chosen !== i && "opacity-40"
                  )}
                  style={{
                    height: `${(values[i] / top) * 100}%`,
                    // a day with one among many is still a day with one
                    minHeight: values[i] > 0 ? 3 : 0,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
        <div
          aria-hidden
          className="mt-1.5 flex justify-between gap-3 text-[13px] text-ink-2"
        >
          <span>{formatDay(noon(days[0].day), locale)}</span>
          <span>{t("today")}</span>
        </div>
      </div>
    </Card>
  );
}
