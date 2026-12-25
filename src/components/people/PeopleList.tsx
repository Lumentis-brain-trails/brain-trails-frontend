"use client";

/**
 * Everybody who signed up, in the clinic's table (`Roster` is the pattern): who is
 * playing, how far they are and who has a map. For following how the app is used, so it
 * counts and dates and says nothing about anybody: the order is a choice of the reader's,
 * and "quiet" is a date.
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useEffect, useState } from "react";
import { Ago, Tile } from "@/components/clinic/Roster";
import {
  Card,
  ErrorBanner,
  Input,
  Select,
  Skeleton,
  cn,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate } from "@/lib/format";
import {
  PEOPLE_FILTERS,
  PEOPLE_ORDERS,
  type PeopleFilter,
  type PeopleOrder,
  type PersonRow,
  matches,
  peopleSummary,
  personLabel,
  sorted,
  storyPoint,
  usePeople,
} from "@/lib/people";
import { ActiveDays } from "./ActiveDays";
import { useTierName } from "./useTierName";

/** On a phone the table is moved sideways, and whose row it is stays in sight. */
const STAYS = "max-sm:sticky max-sm:left-0 max-sm:z-1";

/** Typing is let settle before the backend is asked. */
const TYPING_MS = 250;

export function PeopleList() {
  const t = useTranslations("admin.people");
  const tRoster = useTranslations("clinic.roster");
  const errorMessage = useErrorMessage();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<PeopleFilter>("all");
  const [order, setOrder] = useState<PeopleOrder>("active");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // the figures are everybody's, whatever is being searched
  const everybody = usePeople();
  const found = usePeople(q);
  const rows = useDeferredValue(found.data?.people ?? []);
  const shown = sorted(
    rows.filter((p) => matches(p, filter)),
    order
  );

  if (everybody.isError)
    return <ErrorBanner message={errorMessage(everybody.error)} />;
  if (!everybody.data)
    return (
      <div className="space-y-5">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    );
  const { total, people } = everybody.data;
  const sum = peopleSummary(people);
  const partial = total > people.length;
  const of = t("sum.of", { n: total });
  return (
    <>
      <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={t("sum.people")} value={total} />
        <Tile label={t("sum.week")} value={sum.week} below={of} />
        <Tile label={t("sum.month")} value={sum.month} below={of} />
        <Tile
          label={t("sum.landscape")}
          value={sum.landscape}
          // the rows come latest first, so the dates are counted whole; the maps are not
          below={partial ? t("sum.among", { n: people.length }) : of}
        />
      </dl>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label={t("search")}
          placeholder={t("search")}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className="w-full sm:w-64"
        />
        <Select
          aria-label={t("order.label")}
          value={order}
          onChange={(e) => setOrder(e.target.value as PeopleOrder)}
          className="w-full sm:w-auto"
        >
          {PEOPLE_ORDERS.map((key) => (
            <option key={key} value={key}>
              {t(`order.${key}`)}
            </option>
          ))}
        </Select>
      </div>
      <div
        role="group"
        aria-label={tRoster("show")}
        className="mb-4 flex flex-wrap gap-2"
      >
        {PEOPLE_FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={cn(
              "pressable inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-[14px]",
              filter === key
                ? "border-accent bg-accent font-semibold text-on-accent"
                : "border-hairline-strong bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {t(`filter.${key}`)}
            <span className="font-semibold tabular-nums">
              {rows.filter((p) => matches(p, key)).length}
            </span>
          </button>
        ))}
      </div>
      {found.isError ? (
        <ErrorBanner message={errorMessage(found.error)} />
      ) : (
        <Card inset className="relative overflow-x-auto">
          <table className="c-table min-w-[900px] [&_:is(td,th)]:px-2!">
            <thead>
              <tr>
                <th scope="col" className={STAYS}>
                  {t("head.person")}
                </th>
                <th scope="col">{t("head.days")}</th>
                <th scope="col">{t("head.sessions")}</th>
                <th scope="col">{t("head.games")}</th>
                <th scope="col">{t("head.point")}</th>
                <th scope="col">{t("head.band")}</th>
                <th scope="col">{t("head.plan")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <Row key={p.user_id} person={p} />
              ))}
            </tbody>
          </table>
          {shown.length === 0 && (
            <p className="px-3 py-4 text-ink-2">
              {found.data ? t("nobody") : t("searching")}
            </p>
          )}
        </Card>
      )}
      {found.data && found.data.total > found.data.people.length && (
        <p className="mt-3 text-[13px] text-ink-3">
          {t("first", { n: found.data.people.length, total: found.data.total })}
        </p>
      )}
    </>
  );
}

function Row({ person: p }: { person: PersonRow }) {
  const t = useTranslations("admin.people");
  const tierName = useTierName();
  const locale = useFormatLocale();
  return (
    <tr className="relative">
      <td className={cn(STAYS, "max-w-36 max-sm:bg-surface sm:max-w-52")}>
        <Link
          href={`/admin/people/${p.user_id}`}
          className="block truncate font-semibold text-ink after:absolute after:inset-0 hover:underline"
        >
          {personLabel(p)}
        </Link>
        {p.name && <Under className="truncate">{p.email}</Under>}
        {p.clinic && (
          <Under className="truncate">
            {t("ofClinic", { name: p.clinic })}
          </Under>
        )}
      </td>
      <td>
        <ActiveDays days={p.active_days} />
        <Under className="mt-1">
          <Ago iso={p.last_active_at} />
        </Under>
      </td>
      <td className="whitespace-nowrap">
        {p.sessions_done}
        {p.sessions_done > 0 && (
          <Under>{t("ofMonth", { n: p.sessions_28d })}</Under>
        )}
      </td>
      <td className="whitespace-nowrap">
        {t("rounds", { n: p.rounds })}
        {p.games_played > 0 && (
          <Under>{t("games", { n: p.games_played })}</Under>
        )}
      </td>
      <td>
        <Point person={p} />
      </td>
      <td className="whitespace-nowrap">
        {t("minutes", { n: Math.round(p.eeg_minutes) })}
        <Under>{p.landscape ? t("hasMap") : t("noMap")}</Under>
      </td>
      <td className="whitespace-nowrap">
        {tierName(p.tier)}
        <Under>
          {t("since", { date: formatDate(p.member_since, locale) })}
        </Under>
      </td>
    </tr>
  );
}

/** How far they are: the page of the story, and under it the week of the program. */
function Point({ person: p }: { person: PersonRow }) {
  const t = useTranslations("admin.people");
  const tPage = useTranslations("story.page");
  const at = storyPoint(p, useLocale())?.progress.here;
  if (!at && !p.program)
    return <span className="text-ink-3">{t("noProgram")}</span>;
  return (
    <>
      {at && (
        <span className="whitespace-nowrap">
          {tPage("where", { notebook: at.notebook, page: at.pageInNotebook })}
        </span>
      )}
      {p.program && (
        <Under>
          {t("week", { week: p.program.week, total: p.program.weeks_total })}
        </Under>
      )}
    </>
  );
}

function Under({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("block text-[13px] text-ink-3", className)}>
      {children}
    </span>
  );
}
