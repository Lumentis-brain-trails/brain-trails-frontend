"use client";

/**
 * The clinic's patients, as a table to run the eye down (plan V6, sprint 5; board
 * *Clinica-Pazienti*). Whoever stopped, waits for an answer or is behind comes first, and
 * the reason is written in words: colour alone would not survive a print, nor every eye.
 *
 * A row says what the API gave: whole for the people the reader cares for, codes, counts
 * and dates for everybody else (`readable: false`, V4-0001). Nobody is put beside
 * anybody: there is no ranking and no average (gap L23).
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card, cn } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { formatDate } from "@/lib/format";
import {
  NEEDS,
  type Need,
  daysSince,
  needCounts,
  rosterSummary,
} from "@/lib/roster";
import { type Subject, subjectLabel } from "@/lib/subjects";

/** The API's cap on one page of the roster; `sort=needs` has no further pages. */
const PAGE = 200;

export function Roster({ rows }: { rows: Subject[] }) {
  const t = useTranslations("clinic.roster");
  const [need, setNeed] = useState<Need | "all">("all");
  const counts = needCounts(rows);
  const sum = rosterSummary(rows);
  const shown = need === "all" ? rows : rows.filter((r) => r.needs === need);
  const carers = rows.some((r) => !r.readable);

  return (
    <>
      <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={t("sum.people")} value={sum.people} />
        <Tile
          label={t("sum.onTrack")}
          value={sum.onTrack}
          below={t("sum.onTrackOf", { n: sum.withPath })}
        />
        <Tile
          label={t("head.needs")}
          value={sum.toLook}
          below={t("sum.toLook")}
          warn={sum.toLook > 0}
        />
        <Tile
          label={t("sum.sessions")}
          value={sum.done}
          below={t("sum.sessionsOf", { n: sum.due })}
        />
      </dl>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("show")} className="contents">
          {(["all", ...NEEDS] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={need === key}
              onClick={() => setNeed(key)}
              className={cn(
                "pressable inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-[14px]",
                need === key
                  ? "border-accent bg-accent font-semibold text-on-accent"
                  : "border-hairline-strong bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {t(key)}
              <span className="font-semibold tabular-nums">{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>
      <Card inset className="relative overflow-x-auto">
        <table className="c-table min-w-[820px]">
          <thead>
            <tr>
              <th scope="col">{t("head.person")}</th>
              <th scope="col">{t("head.needs")}</th>
              <th scope="col">{t("head.week")}</th>
              <th scope="col">{t("head.share")}</th>
              <th scope="col">{t("head.last")}</th>
              <th scope="col">{t("head.path")}</th>
              {carers && <th scope="col">{t("head.carers")}</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => (
              <Row key={s.id} subject={s} carers={carers} />
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-3 py-4 text-ink-2">{t("nobody")}</p>
        )}
      </Card>
      {carers && (
        <p className="mt-3 text-[13px] text-ink-3">{t("rosterOnly")}</p>
      )}
      {rows.length >= PAGE && (
        <p className="mt-3 text-[13px] text-ink-3">{t("first")}</p>
      )}
    </>
  );
}

function Row({ subject: s, carers }: { subject: Subject; carers: boolean }) {
  const t = useTranslations("clinic.roster");
  const tClinic = useTranslations("clinic");
  const tSubjects = useTranslations("subjects");
  const p = s.program;
  const notes = [
    s.archived_at != null && tSubjects("archivedBadge"),
    s.left_at != null && t("note.left"),
    s.headband_stopped_at != null && t("note.band"),
    s.readable && s.consent_at == null && tSubjects("noConsent"),
    s.readable && !s.has_account && t("note.account"),
    s.needs_acceptance && t("note.accept"),
  ].filter(Boolean);
  return (
    <tr className="relative">
      <td>
        <Link
          // the reason leads where it is dealt with
          href={`/patients/${s.id}${s.needs === "waiting" && s.readable ? "?tab=messages" : ""}`}
          className="font-semibold text-ink after:absolute after:inset-0 hover:underline"
        >
          {subjectLabel(s)}
        </Link>
        {s.display_name && (
          <span className="ml-2 text-[13px] text-ink-3">{s.code}</span>
        )}
        {notes.length > 0 && (
          <span className="block text-[13px] text-ink-2">
            {notes.join(" · ")}
          </span>
        )}
      </td>
      <td>
        <NeedTag subject={s} />
      </td>
      <td>
        {p ? (
          <WeekCount due={p.due_this_week} done={p.done_this_week} />
        ) : (
          <None />
        )}
      </td>
      <td>{p?.adherence != null ? <Share value={p.adherence} /> : <None />}</td>
      <td className="whitespace-nowrap">
        <Ago iso={p?.last_session_on ?? s.last_session_at} />
        {s.sessions > 0 && (
          <span className="block text-[13px] text-ink-3">
            {t("sessions", { count: s.sessions })}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap">
        {p ? (
          <>
            {t("weekN", { week: p.week })}
            <span className="block text-[13px] text-ink-3">
              {tClinic(`stage.${p.stage as "core"}`)}
            </span>
          </>
        ) : (
          <span className="text-ink-3">{t("noPath")}</span>
        )}
      </td>
      {carers && (
        <td className="max-w-52 truncate text-[13px]">
          {s.no_carer
            ? tSubjects("noCarer")
            : s.carers.map((c) => c.email).join(", ")}
        </td>
      )}
    </tr>
  );
}

/** The reason in words, on three different papers so that a grey print still tells them. */
export function NeedTag({
  subject: s,
}: {
  subject: Pick<Subject, "needs" | "waiting_since" | "waiting_overdue">;
}) {
  const t = useTranslations("clinic.roster");
  const locale = useFormatLocale();
  if (!s.needs) return <None />;
  return (
    <>
      <span
        className={cn(
          "inline-block rounded-[6px] border px-2 py-0.5 text-[13px] font-semibold",
          s.needs === "stopped" && "border-ink bg-ink text-canvas",
          s.needs === "waiting" && "border-accent bg-accent-soft text-ink",
          s.needs === "behind" && "border-ink-3 text-ink"
        )}
      >
        {t(s.needs)}
      </span>
      {s.waiting_since && (
        <span className="block text-[13px] text-ink-2">
          {t("waitingSince", { date: formatDate(s.waiting_since, locale) })}
          {s.waiting_overdue && ` · ${t("overdue")}`}
        </span>
      )}
    </>
  );
}

/** This week: a mark for each session due, filled once done, and the same in figures. */
export function WeekCount({ due, done }: { due: number; done: number }) {
  const t = useTranslations("clinic.roster");
  if (due === 0)
    return (
      <span className="text-ink-2">
        {done > 0 ? t("extra", { done }) : t("free")}
      </span>
    );
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className="flex gap-1">
        {Array.from({ length: due }, (_, i) => (
          <span
            key={i}
            className="c-dot"
            data-done={i < done ? "" : undefined}
          />
        ))}
      </span>
      {t("weekSaid", { done, due })}
    </span>
  );
}

/** The share of the sessions due that were done, since the path began. */
function Share({ value }: { value: number }) {
  const locale = useFormatLocale();
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden
        className="h-2 w-16 overflow-hidden rounded-full border border-hairline-strong"
      >
        <span
          className="block h-full bg-ink-2"
          style={{ width: `${Math.min(1, value) * 100}%` }}
        />
      </span>
      {value.toLocaleString(locale, {
        style: "percent",
        maximumFractionDigits: 0,
      })}
    </span>
  );
}

export function Ago({ iso }: { iso: string | null | undefined }) {
  const t = useTranslations("clinic.roster");
  const locale = useFormatLocale();
  if (!iso) return <span className="text-ink-3">{t("never")}</span>;
  const days = daysSince(iso);
  return (
    <span title={formatDate(iso, locale)} suppressHydrationWarning>
      {days === 0
        ? t("today")
        : days < 60
          ? t("daysAgo", { days })
          : formatDate(iso, locale)}
    </span>
  );
}

function None() {
  return (
    <span aria-hidden className="text-ink-3">
      –
    </span>
  );
}

/** One of the numbers above the list: what it counts, the count, and of how many. */
export function Tile({
  label,
  value,
  below,
  warn = false,
}: {
  label: string;
  /** A count, or a few words where the figure is a place ("week 3 of 52"). */
  value: number | string;
  below?: React.ReactNode;
  /** Somebody needs a look: the number takes the colour of a notice, the words say why. */
  warn?: boolean;
}) {
  return (
    <div className="c-card rounded-[var(--radius-card)] border border-hairline bg-surface px-4 py-3.5">
      <dt className="text-[14px] font-medium text-ink-2">{label}</dt>
      <dd
        className={cn(
          "mt-1 leading-8 font-bold tabular-nums",
          typeof value === "number" ? "text-[28px]" : "text-[19px]",
          warn ? "text-(--c-warn)" : "text-ink"
        )}
      >
        {value}
      </dd>
      {below && <dd className="mt-1 text-[14px] text-ink-2">{below}</dd>}
    </div>
  );
}
