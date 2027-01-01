"use client";

/**
 * How the service is going, at the top of the admin's first page: the app's downloads,
 * who signed up, who is active, sessions and games, for the last 7, 30 or 90 days and
 * against as many days before. Counts only; who they are is one press away
 * (`/admin/people`, where that page is on).
 *
 * More or fewer is said in words, in the ink of everything else: fewer sign-ups in a week
 * is not an alarm. A backend that does not have the numbers yet is said to be so.
 */
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { useTierName } from "@/components/people/useTierName";
import {
  Card,
  ErrorBanner,
  SectionTitle,
  Segmented,
  Skeleton,
  cn,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import {
  type AdminNumbers,
  type DayMeasure,
  PERIODS,
  type PeriodDays,
  downloadsCompare,
  notThereYet,
  useAdminNumbers,
} from "@/lib/adminNumbers";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized } from "@/lib/exercises/catalogue";
import { useFeature } from "@/lib/features";
import { formatDay } from "@/lib/format";
import { BarRow } from "./BarRow";
import { CHARTS, DayBars, noon } from "./DayBars";

/** The figures at the top, in this order; the first three are also drawn by day. */
const FIGURES = [
  "downloads",
  "signups",
  "active_people",
  "sessions",
  "rounds",
] as const satisfies readonly DayMeasure[];
const TIERS = ["free", "pro", "premium"];

export function Numbers() {
  const t = useTranslations("admin.numbers");
  const errorMessage = useErrorMessage();
  const [days, setDays] = useState<PeriodDays>(30);
  const numbers = useAdminNumbers(days);
  return (
    <section className="mb-10" aria-labelledby="admin-numbers">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="admin-numbers" className="type-heading">
          {t("title")}
        </h2>
        <Segmented
          label={t("period")}
          size="md"
          value={String(days)}
          onChange={(value) => setDays(Number(value) as PeriodDays)}
          options={PERIODS.map((n) => ({
            value: String(n),
            label: t("days", { n }),
          }))}
        />
      </div>
      {numbers.data ? (
        <Shown numbers={numbers.data} busy={numbers.isPlaceholderData} />
      ) : numbers.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {FIGURES.map((key) => (
            <Skeleton key={key} className="h-32" />
          ))}
        </div>
      ) : notThereYet(numbers.error) ? (
        <Card>
          <p>{t("notYet")}</p>
        </Card>
      ) : (
        <ErrorBanner message={errorMessage(numbers.error)} />
      )}
    </section>
  );
}

function Shown({ numbers, busy }: { numbers: AdminNumbers; busy: boolean }) {
  const t = useTranslations("admin.numbers");
  const locale = useFormatLocale();
  const people = useFeature("people_overview");
  const { totals, period, before, per_day } = numbers;
  const write = (n: number) => n.toLocaleString(locale);
  const compared = downloadsCompare(numbers);
  const since =
    totals.downloads_since === null
      ? t("downloadsNone")
      : t("downloadsSince", {
          date: formatDay(noon(totals.downloads_since), locale),
        });
  const change = (key: DayMeasure) => {
    const more = period[key] - before[key];
    return more === 0
      ? t("same", { days: numbers.days })
      : t(more > 0 ? "more" : "fewer", {
          n: write(Math.abs(more)),
          days: numbers.days,
        });
  };
  const total = {
    downloads: t("inAll", { n: write(totals.downloads) }),
    signups: t("inAll", { n: write(totals.accounts) }),
    active_people: t("ofPeople", { n: write(totals.accounts) }),
    sessions: t("inAll", { n: write(totals.sessions) }),
    rounds: t("inAll", { n: write(totals.rounds) }),
  };
  /** Who they are: only where they are people, and where that page is on. */
  const who = (key: DayMeasure) =>
    people &&
    (key === "signups" || key === "active_people") && (
      <Link
        href="/admin/people"
        className="text-[14px] font-medium whitespace-nowrap text-accent underline underline-offset-4"
        aria-label={t(`who.${key}`)}
      >
        {t("see")}
      </Link>
    );
  return (
    <div
      aria-busy={busy}
      className={cn("transition-opacity", busy && "opacity-60")}
    >
      <dl className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {FIGURES.map((key) => (
          <div
            key={key}
            className="c-card flex flex-col rounded-[var(--radius-card)] border border-hairline bg-surface px-4 py-3.5 max-lg:last:col-span-2"
          >
            <dt className="text-[14px] font-medium text-ink-2">
              {t(`figure.${key}`)}
            </dt>
            <dd className="mt-1 text-[32px] leading-9 font-bold tabular-nums">
              {write(period[key])}
            </dd>
            {(key !== "downloads" || compared) && (
              <dd className="mt-1 text-[14px]">{change(key)}</dd>
            )}
            <dd className="mt-1 text-[14px] text-ink-2">{total[key]}</dd>
            {who(key) && <dd className="mt-auto pt-2">{who(key)}</dd>}
          </div>
        ))}
      </dl>
      <p className="mb-6 text-[14px] text-ink-2">
        {!compared && <>{since} </>}
        {t("leftOut")}
      </p>

      {per_day.length > 0 && (
        <>
          <div className="mb-3 grid gap-3 lg:grid-cols-3">
            {CHARTS.map((key) => (
              <DayBars
                key={key}
                measure={key}
                days={per_day}
                link={who(key) || undefined}
              />
            ))}
          </div>
          <DayTable numbers={numbers} />
        </>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Versions numbers={numbers} />
        <MostPlayed numbers={numbers} />
        <Plans tiers={totals.tiers} />
      </div>
    </div>
  );
}

/** Every number the charts draw, latest day first, for whoever would rather read them. */
function DayTable({ numbers }: { numbers: AdminNumbers }) {
  const t = useTranslations("admin.numbers");
  const locale = useFormatLocale();
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[14px] font-medium underline underline-offset-4">
        {t("asTable")}
      </summary>
      <Card inset className="max-h-96 overflow-auto">
        <table className="w-full text-[14px]">
          <thead className="border-b border-hairline text-left">
            <tr className="text-ink-2">
              <th className="px-4 py-3 font-medium">{t("day")}</th>
              {FIGURES.map((key) => (
                <th key={key} className="px-3 py-3 text-right font-medium">
                  {t(`figure.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...numbers.per_day].reverse().map((day) => (
              <tr
                key={day.day}
                className="border-b border-hairline last:border-0"
              >
                <th className="px-4 py-2 text-left font-normal whitespace-nowrap">
                  {formatDay(noon(day.day), locale)}
                </th>
                {FIGURES.map((key) => (
                  <td key={key} className="px-3 py-2 text-right tabular-nums">
                    {day[key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </details>
  );
}

function Versions({ numbers }: { numbers: AdminNumbers }) {
  const t = useTranslations("admin.numbers");
  const locale = useFormatLocale();
  const versions = numbers.downloads_by_version;
  const max = Math.max(0, ...versions.map((one) => one.count));
  return (
    <section>
      <SectionTitle>{t("versions.title")}</SectionTitle>
      <Card className="space-y-4">
        {versions.map((one) => (
          <div key={`${one.platform}-${one.version}`}>
            <BarRow
              label={
                one.platform === "android"
                  ? `Android ${one.version}`
                  : `${one.platform} ${one.version}`
              }
              value={one.count}
              max={max}
            />
            <p className="mt-0.5 text-[13px] text-ink-2">
              {t("versions.last", { date: formatDay(one.last_at, locale) })}
            </p>
          </div>
        ))}
        {versions.length === 0 && (
          <p className="text-ink-2">{t("versions.empty")}</p>
        )}
      </Card>
    </section>
  );
}

function MostPlayed({ numbers }: { numbers: AdminNumbers }) {
  const t = useTranslations("admin.numbers");
  const locale = useLocale();
  const games = numbers.most_played;
  const max = Math.max(0, ...games.map((game) => game.rounds));
  return (
    <section>
      <SectionTitle>{t("played.title")}</SectionTitle>
      <Card className="space-y-4">
        {games.map((game) => (
          <div key={game.slug}>
            <BarRow
              label={localized(game.title, locale) || game.slug}
              value={game.rounds}
              max={max}
            />
            <p className="mt-0.5 text-[13px] text-ink-2">
              {t("played.people", { n: game.people })}
            </p>
          </div>
        ))}
        {games.length === 0 && (
          <p className="text-ink-2">{t("played.empty")}</p>
        )}
      </Card>
    </section>
  );
}

/** The plans in their own order; one this site does not know yet comes after them. */
function Plans({ tiers }: { tiers: Record<string, number> }) {
  const t = useTranslations("admin.numbers");
  const tierName = useTierName();
  const names = [
    ...TIERS,
    ...Object.keys(tiers).filter((tier) => !TIERS.includes(tier)),
  ];
  const total = names.reduce((sum, tier) => sum + (tiers[tier] ?? 0), 0);
  return (
    <section>
      <SectionTitle>{t("plans.title")}</SectionTitle>
      <Card className="space-y-4">
        {names.map((tier) => (
          <BarRow
            key={tier}
            label={tierName(tier)}
            value={tiers[tier] ?? 0}
            max={total}
          />
        ))}
        <p className="text-[13px] text-ink-2">{t("plans.now")}</p>
      </Card>
    </section>
  );
}
