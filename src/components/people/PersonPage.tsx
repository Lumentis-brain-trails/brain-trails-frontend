"use client";

/**
 * One person who signed up, as a clinic sees its patient (`PatientPage`) and with nothing
 * to do: who they are, how far they are, their sessions over time and their brain
 * landscape with its trails. The parts are the clinic's own components, reading through
 * the admin's door (`ADMIN_SOURCE`).
 *
 * A clinic's patient is counted here like everybody else; what they did and their map are
 * their clinic's to read (`open: false`, 403 `kept_by_clinic`), and the page says so. The
 * backend audits each reading of a timeline or a map (V6-0013): neither is asked before
 * its part is opened.
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageTabs, type Span } from "@/components/clinic/PageTabs";
import { PatientLandscape } from "@/components/clinic/PatientLandscape";
import { PatientMeasures } from "@/components/clinic/PatientOverview";
import { PatientSessions } from "@/components/clinic/PatientSessions";
import { Ago, Tile, WeekCount } from "@/components/clinic/Roster";
import { TechnicalMap } from "@/components/clinic/TechnicalMap";
import { Card, ErrorBanner, Icon, Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { ApiRequestError } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import {
  type Person as PersonData,
  notStarted,
  personLabel,
  sessionWeeks,
  storyPoint,
  usePerson,
} from "@/lib/people";
import { ADMIN_SOURCE, ResultsSourceProvider } from "@/lib/resultsSource";
import { useSubjectLandscape, useTimeline } from "@/lib/therapy";
import { ActiveDays } from "./ActiveDays";
import { useTierName } from "./useTierName";

const TABS = ["overview", "sessions", "map"] as const;

export function PersonPage({ userId }: { userId: string }) {
  const t = useTranslations("admin.people");
  const errorMessage = useErrorMessage();
  const person = usePerson(userId);
  return (
    <main className="mx-auto max-w-[1240px] px-4 py-5 md:px-8">
      <Link
        href="/admin/people"
        className="c-noprint pressable inline-flex min-h-8 items-center gap-1 text-[14px] text-ink-2 hover:text-ink"
      >
        <Icon name="back" /> {t("title")}
      </Link>
      {person.isError ? (
        <ErrorBanner message={errorMessage(person.error)} />
      ) : person.data ? (
        <ResultsSourceProvider value={ADMIN_SOURCE}>
          <Person person={person.data} />
        </ResultsSourceProvider>
      ) : (
        <Skeleton className="mt-3 h-64" />
      )}
    </main>
  );
}

function Person({ person: p }: { person: PersonData }) {
  const t = useTranslations("admin.people");
  const tTab = useTranslations("clinic.patient.tab");
  const tStatus = useTranslations("admin.statuses");
  const tierName = useTierName();
  const locale = useFormatLocale();
  const wanted = useSearchParams().get("tab");
  const [span, setSpan] = useState<Span>("8");
  const tab = TABS.find((key) => key === wanted) ?? "overview";
  const weeks = Number(span);
  return (
    <>
      <header className="mt-1 mb-4">
        <h1 className="type-title break-words">{personLabel(p)}</h1>
        <p className="mt-0.5 text-[14px] break-words text-ink-2">
          {[
            p.name && p.email,
            t("onPlan", { tier: tierName(p.tier) }),
            t("since", { date: formatDate(p.member_since, locale) }),
            p.status !== "active" &&
              (tStatus.has(p.status as "active")
                ? tStatus(p.status as "active")
                : p.status),
            p.clinic && t("ofClinic", { name: p.clinic }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      <HowFar person={p} />
      {!p.open ? (
        <Card className="mt-5 p-4!">
          <h2 className="type-heading">{t("kept.title")}</h2>
          <p className="mt-1 max-w-[70ch] text-ink-2">
            {p.clinic
              ? t("kept.text", { clinic: p.clinic })
              : t("kept.textNoName")}
          </p>
        </Card>
      ) : notStarted(p) ? (
        // an account never opened has no timeline to ask for (409), nor anything in one
        <Card className="mt-5 p-4! text-ink-2">{t("nothingYet")}</Card>
      ) : (
        <>
          <PageTabs
            tabs={TABS.map((key) => ({ key, label: tTab(key) }))}
            current={tab}
            span={span}
            onSpan={tab === "map" ? undefined : setSpan}
          />
          {tab === "overview" && (
            <div className="space-y-5">
              <SessionWeeks userId={p.user_id} weeks={weeks} />
              <PatientMeasures subjectId={p.user_id} weeks={weeks} />
            </div>
          )}
          {tab === "sessions" && (
            <PatientSessions subjectId={p.user_id} weeks={weeks} />
          )}
          {tab === "map" && <PersonMap person={p} />}
        </>
      )}
    </>
  );
}

/** Where they have got to, in six figures: the story, the program, the days, the rest. */
function HowFar({ person: p }: { person: PersonData }) {
  const t = useTranslations("admin.people");
  const tFar = useTranslations("admin.people.far");
  const tPage = useTranslations("story.page");
  const tStage = useTranslations("clinic.stage");
  const locale = useFormatLocale();
  const point = storyPoint(p, useLocale());
  const here = point?.progress.here;
  const g = p.program;
  return (
    <section aria-label={tFar("title")}>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <Tile
          label={tFar("story")}
          value={
            here
              ? tPage("where", {
                  notebook: here.notebook,
                  page: here.pageInNotebook,
                })
              : tFar("noStory")
          }
          below={
            here &&
            [
              here.book?.title,
              tFar("turned", { n: point.progress.pagesTurned }),
            ]
              .filter(Boolean)
              .join(" · ")
          }
        />
        <Tile
          label={tFar("program")}
          value={
            g
              ? t("week", { week: g.week, total: g.weeks_total })
              : t("noProgram")
          }
          below={
            g && (
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {tStage.has(g.stage as "core") && tStage(g.stage as "core")}
                <WeekCount due={g.due_this_week} done={g.done_this_week} />
                {g.adherence !== null && (
                  <span>
                    {tFar("share", {
                      share: g.adherence.toLocaleString(locale, {
                        style: "percent",
                        maximumFractionDigits: 0,
                      }),
                    })}
                  </span>
                )}
              </span>
            )
          }
        />
        <Tile
          label={tFar("sessions")}
          value={p.sessions_done}
          below={t("inMonth", { n: p.sessions_28d })}
        />
        <Tile
          label={tFar("days")}
          value={t("days.count", { n: p.active_days.length })}
          below={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <ActiveDays days={p.active_days} />
              <span>
                {tFar("last")} <Ago iso={p.last_active_at} />
              </span>
            </span>
          }
        />
        <Tile
          label={tFar("games")}
          value={t("rounds", { n: p.rounds })}
          below={t("games", { n: p.games_played })}
        />
        <Tile
          label={tFar("band")}
          value={t("minutes", { n: Math.round(p.eeg_minutes) })}
          below={[
            tFar("recordings", { n: p.recordings }),
            p.landscape
              ? tFar("map", {
                  date: formatDate(p.landscape.built_at, locale),
                })
              : t("noMap"),
          ].join(" · ")}
        />
      </dl>
    </section>
  );
}

/** The sessions of the period, a column a week; one left before its end is hollow. */
function SessionWeeks({ userId, weeks }: { userId: string; weeks: number }) {
  const t = useTranslations("admin.people.weeks");
  const locale = useFormatLocale();
  const timeline = useTimeline(userId, true, weeks);
  // the measures under it say what is awaited or went wrong, once for both
  if (!timeline.data) return null;
  const columns = sessionWeeks(timeline.data);
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
    });
  const most = Math.max(1, ...columns.map((w) => w.done + w.left));
  return (
    <Card className="c-card p-4!">
      <h3 className="text-[15px] font-semibold">{t("title")}</h3>
      <p className="text-[13px] text-ink-3">{t("legend")}</p>
      {timeline.data.sessions.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("none")}</p>
      ) : (
        <>
          <ol className="mt-3 flex gap-1">
            {columns.map((w) => (
              <li
                key={w.from}
                aria-label={t("said", {
                  date: day(w.from),
                  done: w.done,
                  left: w.left,
                })}
                title={t("said", {
                  date: day(w.from),
                  done: w.done,
                  left: w.left,
                })}
                className="flex max-w-9 min-w-0 flex-1 flex-col-reverse gap-px border-b border-hairline-strong pb-px"
                style={{ height: Math.max(48, most * 13) }}
              >
                {Array.from({ length: w.done + w.left }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden
                    className={`h-3 shrink-0 rounded-[2px] border border-accent ${
                      i < w.done ? "bg-accent" : ""
                    }`}
                  />
                ))}
              </li>
            ))}
          </ol>
          <p
            aria-hidden
            className="mt-1 flex justify-between text-[13px] text-ink-3"
            style={{ maxWidth: `${columns.length * 2.5}rem` }}
          >
            <span>{day(columns[0].from)}</span>
            <span>{day(timeline.data.until)}</span>
          </p>
        </>
      )}
    </Card>
  );
}

/**
 * Their landscape: every trail on the surface, and under it the clinic's technical map
 * where this deployment has it. Asked here first, because "there is no map yet", "their clinic
 * keeps it" and "it could not be read" are three different answers.
 */
function PersonMap({ person: p }: { person: PersonData }) {
  const t = useTranslations("admin.people");
  const tMap = useTranslations("clinic.map");
  const errorMessage = useErrorMessage();
  const technical = useFeature("technical_map");
  const landscape = useSubjectLandscape(p.user_id);
  if (landscape.data)
    return (
      <div className="space-y-5">
        <PatientLandscape subjectId={p.user_id} />
        {technical && <TechnicalMap subjectId={p.user_id} />}
      </div>
    );
  if (landscape.isPending) return <Skeleton className="h-96" />;
  const { error } = landscape;
  const code = error instanceof ApiRequestError ? error.error.code : null;
  if (code === "kept_by_clinic")
    return <Card className="p-4!">{t("kept.textNoName")}</Card>;
  if (code === "not_ready")
    return (
      <Card className="p-4!">
        {p.recordings > 0 ? t("mapWaiting") : tMap("none")}
      </Card>
    );
  return <ErrorBanner message={errorMessage(error)} />;
}
