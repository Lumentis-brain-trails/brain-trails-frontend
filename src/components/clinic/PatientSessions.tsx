"use client";

/**
 * Every session of a patient, with and without the headband (plan V6, sprint 5), newest
 * first; behind each one its values, and the reason where one is missing. Notes are read
 * here on request only: reading them opens the recording, which is audited and takes it
 * off the review list.
 *
 * A session stopped before its end keeps the games that were finished in it: the row
 * says how many, and their values are behind it like any other session's. Under the
 * sessions, the games the person played on their own (`PlayedAlone`): what somebody
 * plays outside a session is theirs to play and the clinic's to see (V6-0002).
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { Card, ErrorBanner, Icon, Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  type Reason,
  isGameMeasure,
  isNamed,
  useMeasureWords,
} from "@/lib/measures";
import { useResultsSource } from "@/lib/resultsSource";
import {
  type Measure,
  PROGRAM_TITLE,
  type TimelineRound,
  type TimelineSession,
  useTimeline,
} from "@/lib/therapy";

type Note = components["schemas"]["AnnotationOut"];

export function PatientSessions({
  subjectId,
  weeks,
}: {
  subjectId: string;
  weeks: number;
}) {
  const t = useTranslations("clinic.sessions");
  const errorMessage = useErrorMessage();
  const timeline = useTimeline(subjectId, true, weeks);
  const { recordings } = useResultsSource();
  const [open, setOpen] = useState<string | null>(null);
  if (timeline.isPending) return <Skeleton className="h-64" />;
  if (timeline.isError)
    return <ErrorBanner message={errorMessage(timeline.error)} />;
  const sessions = [...timeline.data.sessions].reverse();
  const alone = (
    <PlayedAlone
      rounds={timeline.data.rounds ?? []}
      measures={timeline.data.measures}
    />
  );
  if (sessions.length === 0)
    return (
      <>
        <Card className="p-4! text-ink-2">{t("none")}</Card>
        {alone}
      </>
    );
  return (
    <>
      <Card inset className="relative overflow-x-auto">
        <table className="c-table min-w-[720px]">
          <thead>
            <tr>
              <th scope="col">{t("head.session")}</th>
              <th scope="col">{t("head.how")}</th>
              <th scope="col">{t("head.signal")}</th>
              <th scope="col">{t("head.minutes")}</th>
              <th scope="col">{t("head.values")}</th>
              <th scope="col">
                <span className="sr-only">{t("open")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <Fragment key={s.id}>
                <Row
                  session={s}
                  open={open === s.id}
                  onToggle={() => setOpen(open === s.id ? null : s.id)}
                />
                {open === s.id && (
                  <tr>
                    <td colSpan={6} className="bg-surface-2">
                      <Values session={s} measures={timeline.data.measures} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
      {recordings && (
        <p className="mt-3 text-[13px] text-ink-3">{t("notesHint")}</p>
      )}
      {alone}
    </>
  );
}

/**
 * The games played outside a session, newest first: when, which, at what level, what
 * the game showed (stars, right answers) and the round's value where the game sent it.
 */
function PlayedAlone({
  rounds,
  measures,
}: {
  rounds: readonly TimelineRound[];
  measures: readonly Measure[];
}) {
  const t = useTranslations("clinic.alone");
  const words = useMeasureWords();
  const locale = useFormatLocale();
  const unitOf = (key: string) => measures.find((m) => m.key === key)?.unit;
  const newest = [...rounds].sort((a, b) => (a.at < b.at ? 1 : -1));
  return (
    <section id="alone" className="mt-8 scroll-mt-6">
      <h3 className="type-heading">{t("title")}</h3>
      <p className="mt-1 max-w-[90ch] text-[13px] text-ink-3">{t("intro")}</p>
      {newest.length === 0 ? (
        <Card className="mt-2 p-4! text-ink-2">{t("none")}</Card>
      ) : (
        <Card inset className="mt-2 overflow-x-auto">
          <table className="c-table min-w-[720px]">
            <thead>
              <tr>
                <th scope="col">{t("head.when")}</th>
                <th scope="col">{t("head.game")}</th>
                <th scope="col">{t("head.level")}</th>
                <th scope="col">{t("head.stars")}</th>
                <th scope="col">{t("head.right")}</th>
                <th scope="col">{t("head.value")}</th>
              </tr>
            </thead>
            <tbody>
              {newest.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">
                    <time dateTime={r.at}>{formatDateTime(r.at, locale)}</time>
                  </td>
                  <td className="font-semibold">
                    {words.where(`game.${r.exercise}.level`) ?? r.exercise}
                  </td>
                  <td className="tabular-nums">{r.level}</td>
                  <td className="tabular-nums">{r.stars}</td>
                  <td className="tabular-nums">
                    {r.right != null && r.total != null
                      ? t("right", { right: r.right, total: r.total })
                      : "–"}
                  </td>
                  <td>
                    {r.key != null && r.value != null ? (
                      <>
                        <span className="font-semibold whitespace-nowrap">
                          {words.value(r.key, r.value, unitOf(r.key))}
                        </span>
                        <span className="block text-[13px] text-ink-3">
                          {[words.what(r.key), words.unit(r.key, unitOf(r.key))]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </>
                    ) : (
                      <span className="text-ink-3">{t("noValue")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}

function Row({
  session: s,
  open,
  onToggle,
}: {
  session: TimelineSession;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("clinic.sessions");
  const tTherapy = useTranslations("therapy");
  const locale = useFormatLocale();
  const { recordings } = useResultsSource();
  const values = Object.keys(s.measures).filter(isNamed).length;
  const games = Object.keys(s.measures).filter(isGameMeasure).length;
  return (
    <tr>
      <td>
        <span className="font-semibold">
          {formatDate(s.started_at, locale)}
        </span>
        <span className="block text-[13px] text-ink-3">
          {[
            s.order !== null && t("n", { n: s.order }),
            s.title === PROGRAM_TITLE ? t("program") : s.title,
            s.status === "aborted" && t("stopped"),
            // what was finished before it was stopped is kept, and said
            s.status === "aborted" && games > 0 && t("finished", { n: games }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </td>
      <td>{s.capture === "none" ? t("noBand") : t("band")}</td>
      <td>
        {s.recording_id
          ? tTherapy(`verdict.${(s.verdict ?? "unknown") as "good"}`)
          : "–"}
      </td>
      <td>
        {s.minutes !== null
          ? s.minutes.toLocaleString(locale, { maximumFractionDigits: 1 })
          : "–"}
      </td>
      <td>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="pressable inline-flex min-h-8 items-center gap-1.5 underline underline-offset-4"
        >
          {t("values", { n: values })}
          <Icon
            name="chevron"
            className={open ? "-rotate-90 text-ink-3" : "rotate-90 text-ink-3"}
          />
        </button>
      </td>
      <td className="text-right whitespace-nowrap">
        {recordings && s.recording_id && !s.opened && (
          <span className="block text-[13px] text-ink-3">{t("new")}</span>
        )}
      </td>
    </tr>
  );
}

function Values({
  session: s,
  measures,
}: {
  session: TimelineSession;
  measures: readonly Measure[];
}) {
  const words = useMeasureWords();
  const { recordings } = useResultsSource();
  const unitOf = (key: string) => measures.find((m) => m.key === key)?.unit;
  const values = Object.entries(s.measures).filter(([key]) => isNamed(key));
  const reasons = Object.entries(s.reasons ?? {}).filter(([key]) =>
    isNamed(key)
  );
  return (
    <div className="space-y-3 py-1">
      <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
        {values.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-4">
            <dt className="text-ink-2">{words.name(key)}</dt>
            <dd className="font-semibold whitespace-nowrap">
              {words.value(key, value, unitOf(key))}
              {words.unit(key, unitOf(key)) && (
                <span className="ml-1 text-[13px] font-normal text-ink-3">
                  {words.unit(key, unitOf(key))}
                </span>
              )}
            </dd>
          </div>
        ))}
        {reasons.map(([key, reason]) => (
          <div key={key} className="flex justify-between gap-4 text-ink-3">
            <dt>{words.name(key)}</dt>
            <dd className="text-right">{words.reason(reason as Reason)}</dd>
          </div>
        ))}
      </dl>
      {recordings && s.notes > 0 && s.recording_id && (
        <Notes recordingId={s.recording_id} count={s.notes} />
      )}
    </div>
  );
}

function Notes({ recordingId, count }: { recordingId: string; count: number }) {
  const t = useTranslations("clinic.sessions");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const [asked, setAsked] = useState(false);
  const notes = useQuery({
    queryKey: ["annotations", recordingId],
    queryFn: () => api.get<Note[]>(`recordings/${recordingId}/annotations`),
    enabled: asked,
  });
  if (!asked)
    return (
      <button
        type="button"
        onClick={() => setAsked(true)}
        className="pressable font-semibold underline underline-offset-4"
      >
        {t("readNotes", { n: count })}
      </button>
    );
  if (notes.isPending) return <Skeleton className="h-8" />;
  if (notes.isError) return <ErrorBanner message={errorMessage(notes.error)} />;
  return (
    <ul className="space-y-2">
      {notes.data.map((n) => (
        <li key={n.id}>
          <span className="text-[13px] text-ink-3">
            {formatDate(n.created_at, locale)}
          </span>
          <p className="whitespace-pre-line">{n.body}</p>
        </li>
      ))}
    </ul>
  );
}
