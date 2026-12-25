"use client";

/**
 * The parts of one person's page, a clinic's patient's or the admin's of somebody who
 * signed up: the part is in the address (`?tab=`), so a link can lead straight to it, and
 * the period the numbers are read over stands at the end of the row.
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Segmented, cn } from "@/components/ui";

/** The periods a timeline can be read over, in weeks (the backend caps at a year). */
const SPANS = ["8", "26", "52"] as const;
export type Span = (typeof SPANS)[number];

export function PageTabs<T extends string>({
  tabs,
  current,
  span,
  onSpan,
}: {
  tabs: readonly { key: T; label: string; badge?: string }[];
  current: T;
  span: Span;
  /** Absent where the part on screen has no period to choose. */
  onSpan?: (span: Span) => void;
}) {
  const t = useTranslations("clinic.patient");
  return (
    <div className="c-noprint mt-3 mb-5 flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-hairline-strong">
      <nav aria-label={t("tabs")} className="flex flex-wrap gap-1">
        {tabs.map(({ key, label, badge }) => (
          <Link
            key={key}
            href={`?tab=${key}`}
            replace
            scroll={false}
            aria-current={current === key ? "page" : undefined}
            className={cn(
              "pressable -mb-px flex min-h-11 items-center gap-2 border-b-[3px] px-3 text-[15px]",
              current === key
                ? "border-accent font-semibold text-ink"
                : "border-transparent text-ink-2 hover:text-ink"
            )}
          >
            {label}
            {badge && (
              <span className="rounded-[6px] border border-accent bg-accent-soft px-1.5 text-[13px] font-semibold text-ink">
                {badge}
              </span>
            )}
          </Link>
        ))}
      </nav>
      {onSpan && (
        <div className="ml-auto pb-1.5">
          <Segmented
            label={t("span")}
            value={span}
            onChange={onSpan}
            options={SPANS.map((w) => ({
              value: w,
              label: w === "52" ? t("year") : t("weeks", { weeks: Number(w) }),
            }))}
          />
        </div>
      )}
    </div>
  );
}
