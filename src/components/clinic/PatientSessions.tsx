"use client";

/**
 * Every session of a patient, with and without the headband (plan V6, sprint 5), newest
 * first; behind each one its values, and the reason where one is missing. Notes are read
 * here on request only: reading them opens the recording, which is audited and takes it
 * off the review list.
 */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { Card, ErrorBanner, Icon, Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate } from "@/lib/format";
import { type Reason, isNamed, useMeasureWords } from "@/lib/measures";
import { type Measure, type TimelineSession, useTimeline } from "@/lib/therapy";

type Note = components["schemas"]["AnnotationOut"];

/** The title the backend gives every session of a path; the page has its own word. */
const PROGRAM_TITLE = "Program session";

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
  const [open, setOpen] = useState<string | null>(null);
  if (timeline.isPending) return <Skeleton className="h-64" />;
  if (timeline.isError)
    return <ErrorBanner message={errorMessage(timeline.error)} />;
  const sessions = [...timeline.data.sessions].reverse();
  if (sessions.length === 0)
    return <Card className="p-4! text-ink-2">{t("none")}</Card>;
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
      <p className="mt-3 text-[13px] text-ink-3">{t("notesHint")}</p>
    </>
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
  const values = Object.keys(s.measures).filter(isNamed).length;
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
        {s.recording_id && (
          <Link
            href={`/recordings/${s.recording_id}`}
            className="font-semibold underline underline-offset-4"
          >
            {t("open")}
          </Link>
        )}
        {s.recording_id && !s.opened && (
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
                <span className="ml-1 text-[12px] font-normal text-ink-3">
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
      {s.notes > 0 && s.recording_id && (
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
