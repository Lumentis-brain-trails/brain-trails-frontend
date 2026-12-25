"use client";

/**
 * One person an organisation records: a clinic's patient (`PatientPage`, plan V6 sprint
 * 5) or a laboratory's participant, known by a code. The address is one, so the person's
 * own workspace says which page they get, not the one the reader has open.
 */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { use } from "react";
import { PatientPage } from "@/components/clinic/PatientPage";
import {
  ArchiveButton,
  Assignments,
  Details,
  Invite,
  Notice,
  Sessions,
} from "@/components/subjects/SubjectFile";
import { ErrorBanner, Icon, Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { type Subject, subjectLabel, subjectQueryKey } from "@/lib/subjects";
import { useWorkspaces } from "@/lib/workspace";

export default function SubjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const errorMessage = useErrorMessage();
  const subject = useQuery({
    queryKey: subjectQueryKey(id),
    queryFn: () => api.get<Subject>(`subjects/${id}`),
    retry: false,
  });
  const workspaces = useWorkspaces();
  const workspace = (workspaces.data ?? []).find(
    (w) => w.id === subject.data?.workspace_id
  );
  if (subject.isError)
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <ErrorBanner message={errorMessage(subject.error)} />
      </main>
    );
  if (!subject.data || workspaces.isPending)
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <Skeleton className="h-40" />
      </main>
    );
  return workspace?.kind === "lab" ? (
    <ParticipantPage subject={subject.data} />
  ) : (
    <PatientPage subject={subject.data} workspace={workspace} />
  );
}

/** A laboratory's participant: a file, what is assigned, the sessions. */
function ParticipantPage({ subject: s }: { subject: Subject }) {
  const t = useTranslations("subjects");
  const locale = useFormatLocale();
  const assignmentsOn = useFeature("assignments");
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href="/patients"
        className="pressable inline-flex items-center gap-1 text-[14px] text-ink-2 hover:text-ink"
      >
        <Icon name="back" /> {t("participants.title")}
      </Link>
      <header className="mt-4 mb-8">
        <p className="type-caption text-ink-3">{t("participants.one")}</p>
        <h1 className="type-title">{subjectLabel(s)}</h1>
        <p className="mt-1 text-ink-2">
          {[
            s.display_name ? t("page.code", { code: s.code }) : null,
            t("page.since", { date: formatDate(s.created_at, locale) }),
            s.archived_at ? t("archivedBadge") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      <div className="space-y-10">
        {s.no_carer && (
          <Notice title={t("page.noCarerTitle")} text={t("page.noCarerText")} />
        )}
        {!s.readable ? (
          <Notice title={t("page.rosterTitle")} text={t("page.rosterText")} />
        ) : (
          <>
            <Details subject={s} lab />
            {assignmentsOn && <Assignments subject={s} />}
            {assignmentsOn && !s.minor && <Invite subject={s} />}
            <Sessions subject={s} />
            <ArchiveButton subject={s} />
          </>
        )}
      </div>
    </main>
  );
}
