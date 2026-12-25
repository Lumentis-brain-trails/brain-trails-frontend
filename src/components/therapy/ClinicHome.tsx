"use client";

/**
 * The clinic home: a carer's day in three lists (plan V6, sprint 5) - whom to look at
 * first and why, the sessions waiting to be read, and what was assigned for today.
 * "Waiting for review" empties itself: opening a recording is what takes it off (the read
 * audit of T3). Each list loads, fails and empties on its own.
 */

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Ago, NeedTag } from "@/components/clinic/Roster";
import {
  Card,
  ErrorBanner,
  ListRow,
  SectionTitle,
  Skeleton,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { type Assignment, subjectLabel, useSubjects } from "@/lib/subjects";
import { type ReviewItem, useReviewQueue } from "@/lib/therapy";
import type { Workspace } from "@/lib/workspace";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Enough for a morning; the whole list is one tap away. */
const FIRST = 8;

const ROW =
  "pressable flex items-center gap-3 border-b border-hairline px-4 py-2.5 last:border-b-0 hover:bg-surface-2";

export function ClinicHome({ workspace }: { workspace: Workspace }) {
  const t = useTranslations("therapy.home");
  const tClinic = useTranslations("clinic");
  const locale = useFormatLocale();
  const assigns = useFeature("assignments");
  const patients = useSubjects(workspace.id, { sort: "needs" });
  const assignments = useQuery({
    queryKey: ["assignments", workspace.id, "home"],
    queryFn: () =>
      api.get<Assignment[]>(
        `workspaces/${workspace.id}/assignments?open=true&limit=100`
      ),
    enabled: assigns,
  });
  const review = useReviewQueue(workspace.id);
  const call = (patients.data ?? []).filter((p) => p.needs);
  // due before the end of today, overdue first; "now" is fixed when the page opens
  const [{ now, endOfToday }] = useState(() => ({
    now: Date.now(),
    endOfToday: new Date().setHours(23, 59, 59, 999),
  }));
  const due = (assignments.data ?? [])
    .filter((a) => a.due_at && +new Date(a.due_at) <= endOfToday)
    .sort((a, b) => +new Date(a.due_at ?? 0) - +new Date(b.due_at ?? 0));

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-label={tClinic("home.call")}>
        <SectionTitle
          action={
            <Link
              href="/patients"
              className="text-[14px] text-ink-2 underline underline-offset-4 hover:text-ink"
            >
              {tClinic("home.callAll")}
            </Link>
          }
        >
          {tClinic("home.call")}
        </SectionTitle>
        <Card inset>
          {patients.isPending && <Skeleton className="m-4 h-16" />}
          {patients.isError && <Failed message={tClinic("home.callFailed")} />}
          {patients.isSuccess && call.length === 0 && (
            <p className="px-4 py-3 text-ink-2">{tClinic("home.callNone")}</p>
          )}
          {call.slice(0, FIRST).map((p) => (
            <Link
              key={p.id}
              href={`/patients/${p.id}${p.needs === "waiting" && p.readable ? "?tab=messages" : ""}`}
              className={ROW}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {subjectLabel(p)}
                </span>
                <span className="block text-[13px] text-ink-3">
                  {tClinic("roster.head.last")}:{" "}
                  <Ago iso={p.program?.last_session_on ?? p.last_session_at} />
                </span>
              </span>
              <span className="text-right">
                <NeedTag subject={p} />
              </span>
            </Link>
          ))}
        </Card>
      </section>

      <div className="space-y-6">
        <section aria-label={t("review")}>
          <SectionTitle>{t("review")}</SectionTitle>
          <Card inset className="max-h-[26rem] overflow-y-auto">
            {review.isPending && <Skeleton className="m-4 h-16" />}
            {review.isError && <Failed message={t("reviewFailed")} />}
            {review.isSuccess && review.data.length === 0 && (
              <p className="px-4 py-3 text-ink-2">{t("reviewNone")}</p>
            )}
            {byPatient(review.data ?? []).map((of) => (
              <Link
                key={of[0].subject_id}
                // one session opens; several are chosen from the patient's list
                href={
                  of.length === 1
                    ? `/recordings/${of[0].recording_id}`
                    : `/patients/${of[0].subject_id}?tab=sessions`
                }
                className={ROW}
              >
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {of[0].display_name || of[0].subject_code}
                </span>
                <span className="text-[13px] text-ink-2">
                  {tClinic("home.toRead", {
                    n: of.length,
                    date: formatDate(of[0].started_at, locale),
                  })}
                </span>
              </Link>
            ))}
          </Card>
        </section>
        {assigns && (
          <section aria-label={t("today")}>
            <SectionTitle>{t("today")}</SectionTitle>
            <Card inset>
              {assignments.isPending && <Skeleton className="m-4 h-10" />}
              {assignments.isError && <Failed message={t("todayFailed")} />}
              {assignments.isSuccess && due.length === 0 && (
                <p className="px-4 py-3 text-ink-2">{t("todayNone")}</p>
              )}
              {due.map((a) => (
                <ListRow key={a.id} className="px-4 py-2.5">
                  <Link
                    href={`/patients/${a.subject_id}`}
                    className="min-w-0 flex-1 truncate font-semibold hover:underline"
                  >
                    {a.subject_code}
                  </Link>
                  <span className="truncate text-[13px] text-ink-2">
                    {a.protocol_title}
                    {a.due_at && +new Date(a.due_at) < now - DAY_MS / 2
                      ? ` · ${t("late")}`
                      : ""}
                  </span>
                </ListRow>
              ))}
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}

/** The sessions to read, a list for each patient; the newest first, as they come. */
function byPatient(items: readonly ReviewItem[]): ReviewItem[][] {
  const by = new Map<string, ReviewItem[]>();
  for (const item of items)
    by.set(item.subject_id, [...(by.get(item.subject_id) ?? []), item]);
  return [...by.values()];
}

function Failed({ message }: { message: string }) {
  return (
    <div className="p-3">
      <ErrorBanner message={message} />
    </div>
  );
}
