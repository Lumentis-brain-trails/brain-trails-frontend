"use client";

/**
 * A clinic's patient (plan V6, sprint 5; guide 03 §2, board *Clinica-Paziente*): the
 * overview answers "how are they doing", everything else is one tab away. The tab is in
 * the address (`?tab=`), so a row of the roster can lead straight to what it is about.
 *
 * A carer reads the whole file. An owner or admin who is not one gets the roster row -
 * code, carers, dates - and the care team to manage, which is how a person left with no
 * carer is handed over (V4-0001: there is no silent access).
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  ArchiveButton,
  CareTeam,
  Details,
  Invite,
  Notice,
} from "@/components/subjects/SubjectFile";
import { PatientMessages } from "@/components/therapy/PatientMessages";
import {
  Button,
  Card,
  cn,
  Icon,
  SectionTitle,
  Segmented,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { SEES } from "@/lib/clinic";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { type Subject, subjectLabel } from "@/lib/subjects";
import { type Workspace, managesMembers } from "@/lib/workspace";
import { Associations } from "./Associations";
import { PatientLandscape } from "./PatientLandscape";
import { PatientMap } from "./PatientMap";
import { PatientOverview } from "./PatientOverview";
import { PatientSessions } from "./PatientSessions";
import { Reports } from "./Reports";
import { ShareControl } from "./ShareControl";

const TABS = [
  "overview",
  "sessions",
  "map",
  "associations",
  "reports",
  "messages",
  "file",
] as const;
type Tab = (typeof TABS)[number];

/** The periods a timeline can be read over, in weeks (the backend caps at a year). */
const SPANS = ["8", "26", "52"] as const;

export function PatientPage({
  subject: s,
  workspace,
}: {
  subject: Subject;
  workspace: Workspace | undefined;
}) {
  const t = useTranslations("clinic.patient");
  const tSubjects = useTranslations("subjects");
  const locale = useFormatLocale();
  const wanted = useSearchParams().get("tab");
  const therapy = useFeature("therapy");
  const programs = useFeature("programs");
  const statistics = useFeature("statistical_report");
  const [weeks, setWeeks] = useState<(typeof SPANS)[number]>("8");
  const manager = managesMembers(workspace);

  const has: Record<Tab, boolean> = {
    overview: therapy || programs,
    sessions: true,
    map: therapy,
    associations: statistics,
    reports: statistics,
    messages: programs,
    file: true,
  };
  const tabs = TABS.filter((k) => has[k]);
  const tab = tabs.find((k) => k === wanted) ?? tabs[0];
  const age = s.birth_year
    ? t("years", { years: new Date().getFullYear() - s.birth_year })
    : null;

  return (
    <main
      className={cn(
        "mx-auto max-w-[1240px] px-4 py-5 md:px-8 print:max-w-none print:p-0",
        // the overview fits one sheet; the map prints at its own size
        tab === "overview" && "c-sheet"
      )}
    >
      <Link
        href="/patients"
        className="c-noprint pressable inline-flex min-h-8 items-center gap-1 text-[14px] text-ink-2 hover:text-ink"
      >
        <Icon name="back" /> {t("back")}
      </Link>
      <header className="mt-1 flex print:mb-3 flex-wrap items-end gap-x-6 gap-y-2">
        <div className="min-w-60 flex-1">
          <h1 className="type-title">{subjectLabel(s)}</h1>
          <p className="mt-0.5 text-[14px] text-ink-2">
            {[
              s.display_name && s.code,
              // only the year is known, so the age is the one turned this year
              age,
              s.minor && tSubjects("page.minor"),
              tSubjects("page.since", {
                date: formatDate(s.created_at, locale),
              }),
              s.archived_at && tSubjects("archivedBadge"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {s.readable && tab === "overview" && (
          <Button
            size="sm"
            variant="secondary"
            className="c-noprint"
            onClick={() => window.print()}
          >
            {t("print")}
          </Button>
        )}
      </header>

      {!s.readable ? (
        <div className="mt-5 space-y-6">
          {s.no_carer && (
            <Notice
              title={tSubjects("page.noCarerTitle")}
              text={tSubjects("page.noCarerText")}
            />
          )}
          <Notice
            title={tSubjects("page.rosterTitle")}
            text={tSubjects("page.rosterText")}
          />
          <CareTeam subject={s} manager={manager} />
        </div>
      ) : (
        <>
          <div className="c-noprint mt-3 mb-5 flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-hairline-strong">
            <nav aria-label={t("tabs")} className="flex flex-wrap gap-1">
              {tabs.map((key) => (
                <Link
                  key={key}
                  href={`?tab=${key}`}
                  replace
                  scroll={false}
                  aria-current={tab === key ? "page" : undefined}
                  className={cn(
                    "pressable -mb-px flex min-h-11 items-center gap-2 border-b-[3px] px-3 text-[15px]",
                    tab === key
                      ? "border-accent font-semibold text-ink"
                      : "border-transparent text-ink-2 hover:text-ink"
                  )}
                >
                  {t(`tab.${key}`)}
                  {key === "messages" && s.waiting_since && (
                    <span className="rounded-[6px] border border-accent bg-accent-soft px-1.5 text-[12px] font-semibold text-ink">
                      {t("waits")}
                    </span>
                  )}
                </Link>
              ))}
            </nav>
            {(tab === "overview" || tab === "sessions") && therapy && (
              <div className="ml-auto pb-1.5">
                <Segmented
                  label={t("span")}
                  value={weeks}
                  onChange={setWeeks}
                  options={SPANS.map((w) => ({
                    value: w,
                    label:
                      w === "52" ? t("year") : t("weeks", { weeks: Number(w) }),
                  }))}
                />
              </div>
            )}
          </div>
          {tab === "overview" && (
            <>
              <PatientOverview subject={s} weeks={Number(weeks)} />
              <p className="mt-4 hidden text-[9pt] text-ink-3 print:block">
                {t("printed", {
                  date: formatDate(new Date().toISOString(), locale),
                })}
              </p>
            </>
          )}
          {tab === "sessions" && (
            <SessionsTab subject={s} weeks={Number(weeks)} timeline={therapy} />
          )}
          {tab === "map" && (
            <PatientMap
              subjectId={s.id}
              workspaceId={s.workspace_id}
              code={s.code}
              fallback={<PatientLandscape subjectId={s.id} />}
            />
          )}
          {tab === "associations" && <Associations subjectId={s.id} />}
          {tab === "reports" && <Reports subject={s} />}
          {tab === "messages" && (
            <div className="max-w-3xl">
              <PatientMessages
                subjectId={s.id}
                canWrite={(s.has_account ?? false) && s.archived_at == null}
              />
            </div>
          )}
          {tab === "file" && (
            <FileTab subject={s} manager={manager} therapy={therapy} />
          )}
        </>
      )}
    </main>
  );
}

/**
 * The sessions the person did, one line each with its values (`PatientSessions`). The
 * first product's ways in from here (assign a protocol, record with one, watch a run in
 * the remote console) are not part of the app any more (`lib/retired.ts`).
 */
function SessionsTab({
  subject: s,
  weeks,
  timeline,
}: {
  subject: Subject;
  weeks: number;
  /** The clinic's timeline of sessions (flag `therapy`); off, there is nothing to list. */
  timeline: boolean;
}) {
  if (!timeline) return null;
  return <PatientSessions subjectId={s.id} weeks={weeks} />;
}

/** Who the person is, who follows them, their account and what they agreed to. */
function FileTab({
  subject: s,
  manager,
  therapy,
}: {
  subject: Subject;
  manager: boolean;
  therapy: boolean;
}) {
  const t = useTranslations("clinic.account");
  const tSubjects = useTranslations("subjects");
  const locale = useFormatLocale();
  const assignments = useFeature("assignments");
  const programs = useFeature("programs");
  const invites = assignments || programs;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        {s.reconsent_required && (
          <Notice
            title={tSubjects("page.reconsentTitle")}
            text={tSubjects("page.reconsentText")}
          />
        )}
        <Details subject={s} lab={false} />
        {invites && !s.minor && <Invite subject={s} />}
        {invites && s.minor && !s.has_account && (
          <Notice
            title={tSubjects("invite.minorTitle")}
            text={tSubjects("invite.minorText")}
          />
        )}
        {s.has_account && programs && (
          <section>
            <SectionTitle>{t("sees")}</SectionTitle>
            <Card className="space-y-2 p-4!">
              <p className="font-semibold">
                {s.accepted_at
                  ? t("accepted", { date: formatDate(s.accepted_at, locale) })
                  : t("pending")}
              </p>
              <p className="text-[14px] text-ink-2">{t("read")}</p>
              <SeenByClinic />
              {s.headband_stopped_at && (
                <p>
                  {t("band", {
                    date: formatDate(s.headband_stopped_at, locale),
                  })}
                </p>
              )}
              {s.left_at && (
                <p>{t("left", { date: formatDate(s.left_at, locale) })}</p>
              )}
            </Card>
          </section>
        )}
      </div>
      <div className="space-y-6">
        <CareTeam subject={s} manager={manager} />
        {therapy && s.archived_at == null && <ShareControl subject={s} />}
        <ArchiveButton subject={s} />
      </div>
    </div>
  );
}

/** The list the person agrees to, in the same words they read. */
function SeenByClinic() {
  const t = useTranslations("app.sees");
  return (
    <ul className="list-disc space-y-0.5 pl-5 text-[14px] text-ink-2">
      {SEES.map((key) => (
        <li key={key}>{t(key)}</li>
      ))}
    </ul>
  );
}
