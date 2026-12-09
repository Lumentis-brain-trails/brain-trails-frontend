"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { ClinicHome } from "@/components/therapy/ClinicHome";
import {
  inWorkspace,
  useCurrentWorkspace,
  useWorkspaceConfig,
} from "@/lib/workspace";
import { formatDate, formatDuration } from "@/lib/format";
import { useRecordingTitle } from "@/lib/protocol/official";
import type { Recording } from "@/lib/types";
import { TrailThumb } from "@/components/TrailThumb";
import { UploadDialog } from "@/components/UploadDialog";
import { FreeHome } from "@/components/training/FreeHome";
import { ProgramCard } from "@/components/training/ProgramCard";
import { isTierRequired, useOwnTier } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { useTrainingScreens, useTrainingView } from "@/lib/programs";
import {
  Button,
  buttonClass,
  Card,
  EmptyState,
  ErrorBanner,
  Icon,
  Skeleton,
} from "@/components/ui";

const WEEK_MS = 7 * 24 * 3600 * 1000;
const RECENT = 4;

/**
 * Home: where a signed-in session starts. One way to begin a new trail (the only
 * place a ribbon appears inside the app: a trail is about to start there), the
 * week at a glance, and the latest trails drawn from their own data.
 *
 * With the Free and Pro screens on (plan V5 C3: flags `exercises`, `entitlements`,
 * `programs`) a personal workspace opens on the person's tier instead: Free gets the
 * exercises, today's suggestion and what Pro adds, and never their history; Pro and a
 * clinic's patient get the path, then their sessions; Premium keeps the headband's
 * card too. With any of the flags off the page is exactly as before.
 *
 * Below Premium the personal home carries no way to the headband (decision of
 * 2026-12-09): no card to start a trail, no link to protocols or recordings. Pro's
 * sessions are listed, not opened: a recording's page is Premium's.
 */
export default function HomePage() {
  const t = useTranslations("home");
  // A run of an official protocol is titled after it: shown in the reader's language.
  const titleOf = useRecordingTitle();
  const locale = useFormatLocale();
  const [showUpload, setShowUpload] = useState(false);
  const workspace = useCurrentWorkspace();
  // a practice with the therapy edition opens on the clinic's day (T6); a practice waits
  // for its flags before choosing, so a carer never sees the personal home flash by
  const workspaceConfig = useWorkspaceConfig();
  const practice = workspace?.kind === "practice";
  const personal = workspace?.kind === "personal";
  // the headband's surfaces are Premium's in one's own workspace (2026-12-09)
  const ownTier = useOwnTier();
  const premium = !personal || ownTier === "premium";
  // a personal home also waits for the flags of the Free and Pro screens (plan V5
  // C3), so a Free person's history is never asked for, nor flashes by
  const trainingFlags = useTrainingScreens();
  const deciding =
    workspace === undefined ||
    (practice && workspaceConfig.isPending) ||
    (!practice && trainingFlags === null) ||
    (personal && ownTier === null);
  const clinic = practice && workspaceConfig.data?.features?.therapy === true;
  const errorMessage = useErrorMessage();
  const trainingOn = trainingFlags === true && personal;
  const training = useTrainingView(trainingOn);
  // Free never sees their history: the list is not even asked for
  const history =
    !trainingOn ||
    ((training.kind === "program" || training.kind === "waiting") &&
      training.history);
  const headband = premium;
  const recordings = useQuery({
    queryKey: ["recordings", workspace?.id],
    queryFn: () => api.get<Recording[]>(inWorkspace("recordings", workspace)),
    enabled: !deciding && !clinic && history,
    refetchInterval: (query) =>
      query.state.data?.some(
        (r) => r.status === "uploaded" || r.status === "processing"
      )
        ? 2000
        : false,
  });
  const list = recordings.data ?? [];
  // the backend may keep a list of recordings for Premium: then Pro's home has none
  const refused = isTierRequired(recordings.error);
  const recent = [...list]
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
    .slice(0, RECENT);
  // "This week" is fixed when the page opens, not re-evaluated every render.
  const [weekAgo] = useState(() => Date.now() - WEEK_MS);
  const thisWeek = list.filter((r) => +new Date(r.created_at) >= weekAgo);
  const today = new Date().toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10 md:px-10 md:py-12">
      <header className="enter-up mb-10">
        <p className="type-eyebrow text-ink-3" suppressHydrationWarning>
          {today}
        </p>
        <h1 className="type-display mt-2 text-[clamp(2.25rem,4.5vw,3rem)]">
          {t("welcome")}
        </h1>
      </header>

      {deciding || (trainingOn && training.kind === "loading") ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-[250px] lg:col-span-2" />
          <Skeleton className="h-[250px]" />
        </div>
      ) : clinic && workspace ? (
        <ClinicHome workspace={workspace} />
      ) : trainingOn && training.kind === "error" ? (
        <ErrorBanner message={errorMessage(training.error)} />
      ) : trainingOn && training.kind === "free" ? (
        <FreeHome entitlements={training.entitlements} />
      ) : (
        <>
          {trainingOn && training.kind === "program" && (
            <section className="mb-12">
              <ProgramCard program={training.program} base="/exercises" />
            </section>
          )}
          {headband && (
            <div className="stagger grid gap-5 lg:grid-cols-3">
              <Card className="relative isolate flex min-h-[250px] flex-col justify-between gap-8 overflow-hidden p-8 lg:col-span-2">
                <div
                  aria-hidden
                  className="ribbon-glow -top-[64px] -right-[150px] -z-10 rotate-[-18deg]"
                />
                <div>
                  <h2 className="type-heading text-[26px] tracking-[-0.02em]">
                    {t("start.title")}
                  </h2>
                  <p className="mt-2 text-ink-2">{t("start.text")}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/protocols"
                    className={buttonClass("primary", "lg")}
                  >
                    <span
                      className="h-2 w-2 rounded-full bg-danger"
                      aria-hidden
                    />
                    {t("start.record")}
                  </Link>
                  <Link
                    href="/library"
                    className={buttonClass("secondary", "lg")}
                  >
                    {t("start.pick")}
                  </Link>
                  <Button variant="ghost" onClick={() => setShowUpload(true)}>
                    <Icon name="plus" /> {t("start.upload")}
                  </Button>
                </div>
              </Card>

              <Card className="flex flex-col p-7">
                <h2 className="type-eyebrow text-ink-3">{t("week.title")}</h2>
                <dl className="mt-5 flex flex-1 flex-col justify-between gap-4">
                  <WeekRow label={t("week.sessions")} value={thisWeek.length} />
                  <WeekRow
                    label={t("week.signal")}
                    value={formatDuration(
                      thisWeek.reduce((a, r) => a + (r.duration_s ?? 0), 0)
                    )}
                  />
                  <WeekRow label={t("week.all")} value={list.length} last />
                </dl>
              </Card>
            </div>
          )}

          {history && !refused && (
            <section className={headband ? "mt-12" : undefined}>
              <div className="mb-5 flex items-end justify-between gap-4">
                <h2 className="type-heading text-[22px]">
                  {premium ? t("recent.title") : t("recent.sessionsTitle")}
                </h2>
                {premium && list.length > RECENT && (
                  <Link
                    href="/recordings"
                    className="text-[14px] font-medium text-ink-2 hover:text-ink"
                  >
                    {t("recent.all")}
                  </Link>
                )}
              </div>

              {recordings.isPending && (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-[200px]" />
                  ))}
                </div>
              )}
              {recordings.isError && (
                <Card>
                  <p className="text-ink-2">{t("recent.loadFailed")}</p>
                </Card>
              )}
              {recordings.isSuccess && list.length === 0 && (
                <Card inset>
                  {premium ? (
                    <EmptyState
                      title={t("recent.emptyTitle")}
                      text={t("recent.emptyText")}
                      action={
                        <Link href="/protocols" className={buttonClass()}>
                          {t("recent.emptyAction")}
                        </Link>
                      }
                    />
                  ) : (
                    <EmptyState
                      title={t("recent.sessionsEmptyTitle")}
                      text={t("recent.sessionsEmptyText")}
                      action={
                        <Link href="/exercises" className={buttonClass()}>
                          {t("recent.sessionsEmptyAction")}
                        </Link>
                      }
                    />
                  )}
                </Card>
              )}
              {recent.length > 0 && (
                <ul className="stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {recent.map((r) => {
                    const body = (
                      <>
                        <TrailThumb recording={{ ...r, title: titleOf(r) }} />
                        <p className="mt-3 truncate font-semibold group-hover:underline">
                          {titleOf(r)}
                        </p>
                        <p className="type-caption mt-0.5 text-ink-3">
                          {t("recent.meta", {
                            date: formatDate(r.created_at, locale),
                            duration: formatDuration(r.duration_s),
                          })}
                        </p>
                      </>
                    );
                    return (
                      <li key={r.id}>
                        {premium ? (
                          <Link
                            href={`/recordings/${r.id}`}
                            className="pressable group block"
                          >
                            {body}
                          </Link>
                        ) : (
                          <div className="block">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {showUpload && <UploadDialog onClose={() => setShowUpload(false)} />}
    </main>
  );
}

function WeekRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className={
        "flex items-baseline justify-between gap-4" +
        (last ? "" : " border-b border-hairline pb-4")
      }
    >
      <dt className="text-[14px] text-ink-2">{label}</dt>
      <dd className="type-figure text-[24px]">{value}</dd>
    </div>
  );
}
