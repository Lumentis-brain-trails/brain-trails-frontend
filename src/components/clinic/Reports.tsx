"use client";

/**
 * The statistical reports of a patient (plan V6, sprint 8): ask for one on a session or
 * a period, follow it while it is written, open its files, take it back, correct it.
 *
 * Nothing is ever replaced in silence. A withdrawn report keeps its line and its reason,
 * and a correction is a new report that names the one it takes the place of.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  Icon,
  Input,
  Segmented,
  Select,
  Skeleton,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { type AppLocale, LOCALES, LOCALE_NAMES } from "@/i18n/locales";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate } from "@/lib/format";
import {
  type Report,
  type ReportFile,
  type ReportIn,
  WITHDRAW_REASONS,
  type WithdrawReason,
  splitFiles,
  useCreateReport,
  useReportDownload,
  useReports,
  useWithdrawReport,
} from "@/lib/reports";
import type { Subject } from "@/lib/subjects";
import { useTimeline } from "@/lib/therapy";

export function Reports({ subject: s }: { subject: Subject }) {
  const t = useTranslations("clinic.report");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const reports = useReports(s.id);
  const [asking, setAsking] = useState<Report | "new" | null>(null);
  const [taking, setTaking] = useState<Report | null>(null);
  const list = reports.data ?? [];
  // the backend refuses these three anyway; the page says why before anybody tries
  const barred = s.headband_stopped_at
    ? t("barred.band", { date: formatDate(s.headband_stopped_at, locale) })
    : s.accepted_at == null
      ? t("barred.accept")
      : null;
  const open = s.archived_at == null && barred === null;
  return (
    <section aria-label={t("title")} className="space-y-4">
      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-60 flex-1">
          <h2 className="type-heading">{t("title")}</h2>
          <p className="mt-1 max-w-[76ch] text-[14px] text-ink-2">
            {t("intro")}
          </p>
        </div>
        {open && (
          <Button onClick={() => setAsking("new")}>
            <Icon name="plus" /> {t("new")}
          </Button>
        )}
      </header>
      {barred && <Card className="bg-surface-2 p-4!">{barred}</Card>}
      {reports.isPending && <Skeleton className="h-32" />}
      {reports.isError && <ErrorBanner message={errorMessage(reports.error)} />}
      {reports.isSuccess && list.length === 0 && (
        <Card className="p-4! text-ink-2">{t("none")}</Card>
      )}
      <ul className="space-y-3" aria-live="polite">
        {list.map((r) => (
          <li key={r.id}>
            <Line
              report={r}
              all={list}
              subjectId={s.id}
              onCorrect={open ? () => setAsking(r) : undefined}
              onWithdraw={() => setTaking(r)}
            />
          </li>
        ))}
      </ul>
      {asking && (
        <Ask
          subjectId={s.id}
          correcting={asking === "new" ? null : asking}
          onClose={() => setAsking(null)}
        />
      )}
      {taking && (
        <Withdraw
          subjectId={s.id}
          report={taking}
          onClose={() => setTaking(null)}
        />
      )}
    </section>
  );
}

function Line({
  report: r,
  all,
  subjectId,
  onCorrect,
  onWithdraw,
}: {
  report: Report;
  all: readonly Report[];
  subjectId: string;
  onCorrect?: () => void;
  onWithdraw: () => void;
}) {
  const t = useTranslations("clinic.report");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const download = useReportDownload(subjectId);
  const { documents, signals } = splitFiles(r.files);
  const pdf = documents.find((f) => f.name === "report.pdf");
  const corrects = all.find((o) => o.id === r.supersedes);
  const correctedBy = all.find((o) => o.supersedes === r.id);
  const get = (f: ReportFile) => download.mutate({ id: r.id, name: f.name });
  return (
    <Card className="c-card p-4!">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-60 flex-1">
          <h3 className="font-semibold">
            {t("number", { n: r.number })}
            <span className="ml-2 inline-block rounded-[6px] border border-hairline-strong px-2 text-[13px] font-semibold">
              {t(`state.${r.state as "ready"}`)}
            </span>
          </h3>
          <p className="mt-0.5 text-[14px] text-ink-2">
            {[
              r.kind === "period" && r.since && r.until
                ? t("period", {
                    since: formatDate(r.since, locale),
                    until: formatDate(r.until, locale),
                  })
                : t("sessionOnly"),
              LOCALE_NAMES[r.locale as AppLocale] ?? r.locale,
              formatDate(r.created_at, locale),
              corrects && t("corrects", { n: corrects.number }),
              correctedBy && t("correctedBy", { n: correctedBy.number }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {pdf && (
            <Button
              size="sm"
              onClick={() => get(pdf)}
              disabled={download.isPending}
            >
              {t("pdf")}
            </Button>
          )}
          {r.state === "ready" && onCorrect && (
            <Button size="sm" variant="secondary" onClick={onCorrect}>
              {t("correct")}
            </Button>
          )}
          {r.state !== "withdrawn" && (
            <Button size="sm" variant="ghost" onClick={onWithdraw}>
              {t("withdraw")}
            </Button>
          )}
        </div>
      </div>
      {r.state === "queued" && (
        <p className="mt-2 text-[14px] text-ink-2">{t("queuedText")}</p>
      )}
      {r.state === "failed" && (
        <p className="mt-2 text-[14px]">{t("failedText")}</p>
      )}
      {r.state === "withdrawn" && r.withdrawn_at && (
        <p className="mt-2 text-[14px]">
          {t("withdrawnOn", {
            date: formatDate(r.withdrawn_at, locale),
            reason: t(
              `reasons.${(r.withdrawn_reason ?? "other") as WithdrawReason}`
            ),
          })}
        </p>
      )}
      {download.isError && (
        <div className="mt-2">
          <ErrorBanner message={errorMessage(download.error)} />
        </div>
      )}
      {documents.length > 0 && (
        <Files
          title={t("files", { n: documents.length })}
          files={documents}
          onGet={get}
        />
      )}
      {signals.length > 0 && (
        <Files
          title={t("signals", { n: signals.length })}
          files={signals}
          onGet={get}
        />
      )}
    </Card>
  );
}

/** 1198331 -> "1.1 MB": enough to know whether to wait for it. */
function size(bytes: number, locale: string): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 0.1
    ? `${mb.toLocaleString(locale, { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(locale)} kB`;
}

function Files({
  title,
  files,
  onGet,
}: {
  title: string;
  files: ReportFile[];
  onGet: (f: ReportFile) => void;
}) {
  const t = useTranslations("clinic.report");
  const locale = useFormatLocale();
  const label = (name: string) => {
    const signal = /^signal\/(\d+)-(raw|clean)\./.exec(name);
    if (signal)
      return t(`file.${signal[2] as "raw" | "clean"}`, { n: signal[1] });
    const key = `file.${name.replace(".", "_")}`;
    return t.has(key as never) ? t(key as "file.report_pdf") : name;
  };
  return (
    <details className="mt-2 text-[14px]">
      <summary className="min-h-8 w-fit cursor-pointer py-1 text-ink-2 hover:text-ink">
        {title}
      </summary>
      <ul className="mt-1 max-h-80 overflow-y-auto border-t border-hairline">
        {files.map((f) => (
          <li key={f.name} className="border-b border-hairline last:border-b-0">
            <button
              type="button"
              onClick={() => onGet(f)}
              aria-label={t("download", { name: label(f.name) })}
              className="pressable flex min-h-10 w-full items-center gap-3 px-1 text-left hover:bg-surface-2"
            >
              <Icon name="download" className="text-ink-3" />
              <span className="min-w-0 flex-1">{label(f.name)}</span>
              <span className="font-mono text-[13px] text-ink-3 max-sm:hidden">
                {f.name}
              </span>
              <span className="w-16 text-right text-[13px] text-ink-3 tabular-nums">
                {size(f.size, locale)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** `YYYY-MM-DD` of an instant, in the reader's own time zone. */
function dayOf(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

const WEEKS_BACK = 12;

function Ask({
  subjectId,
  correcting,
  onClose,
}: {
  subjectId: string;
  correcting: Report | null;
  onClose: () => void;
}) {
  const t = useTranslations("clinic.report");
  const locale = useFormatLocale();
  const language = useLocale();
  const errorMessage = useErrorMessage();
  const create = useCreateReport(subjectId);
  const timeline = useTimeline(subjectId, true, 52);
  const sessions = (timeline.data?.sessions ?? [])
    .filter((x) => x.capture === "upload" && x.status === "done")
    .reverse();
  const [kind, setKind] = useState<"period" | "session">(
    correcting?.kind === "session" ? "session" : "period"
  );
  const [session, setSession] = useState(correcting?.session_id ?? "");
  const [today] = useState(() => dayOf(new Date()));
  const [since, setSince] = useState(() =>
    dayOf(
      correcting?.since
        ? new Date(correcting.since)
        : new Date(Date.now() - WEEKS_BACK * 7 * 86_400_000)
    )
  );
  const [until, setUntil] = useState(() =>
    dayOf(correcting?.until ? new Date(correcting.until) : new Date())
  );
  const [written, setWritten] = useState(correcting?.locale ?? language);
  const chosen = session || sessions[0]?.id || "";
  const ready = kind === "session" ? chosen !== "" : since !== "";
  return (
    <Sheet
      title={correcting ? t("correct") : t("new")}
      onClose={onClose}
      className="max-w-lg"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const body: Partial<ReportIn> = {
            kind,
            locale: written,
            supersedes: correcting?.id,
            ...(kind === "session"
              ? { session_id: chosen }
              : {
                  since: new Date(`${since}T00:00:00`).toISOString(),
                  // up to now when the last day is today; whole days otherwise
                  until:
                    until && until < today
                      ? new Date(`${until}T23:59:59.999`).toISOString()
                      : undefined,
                }),
          };
          create.mutate(body, { onSuccess: onClose });
        }}
      >
        {create.isError && <ErrorBanner message={errorMessage(create.error)} />}
        {correcting && (
          <p className="text-[14px] text-ink-2">
            {t("correctText", { n: correcting.number })}
          </p>
        )}
        <div className="flex items-center gap-3">
          <span className="text-[14px] text-ink-2">{t("about")}</span>
          <Segmented
            label={t("about")}
            value={kind}
            onChange={setKind}
            options={[
              { value: "period", label: t("aboutPeriod") },
              { value: "session", label: t("aboutSession") },
            ]}
          />
        </div>
        {kind === "period" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("since")}>
              <Input
                type="date"
                required
                max={today}
                value={since}
                onChange={(e) => setSince(e.target.value)}
              />
            </Field>
            <Field label={t("until")}>
              <Input
                type="date"
                required
                min={since}
                max={today}
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </Field>
          </div>
        ) : timeline.isSuccess && sessions.length === 0 ? (
          <p className="text-[14px]">{t("noSession")}</p>
        ) : (
          <Field label={t("which")}>
            <Select
              value={chosen}
              onChange={(e) => setSession(e.target.value)}
              disabled={timeline.isPending}
            >
              {sessions.map((x) => (
                <option key={x.id} value={x.id}>
                  {[x.order, formatDate(x.started_at, locale)]
                    .filter((v) => v !== null)
                    .join(" · ")}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t("language")}>
          <Select value={written} onChange={(e) => setWritten(e.target.value)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_NAMES[l]}
              </option>
            ))}
          </Select>
        </Field>
        <SheetButtons onClose={onClose}>
          <Button type="submit" disabled={create.isPending || !ready}>
            {t("create")}
          </Button>
        </SheetButtons>
      </form>
    </Sheet>
  );
}

function Withdraw({
  subjectId,
  report: r,
  onClose,
}: {
  subjectId: string;
  report: Report;
  onClose: () => void;
}) {
  const t = useTranslations("clinic.report");
  const errorMessage = useErrorMessage();
  const withdraw = useWithdrawReport(subjectId);
  const [reason, setReason] = useState<WithdrawReason>("mistake");
  return (
    <Sheet
      title={`${t("withdraw")}: ${t("number", { n: r.number })}`}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          withdraw.mutate({ id: r.id, reason }, { onSuccess: onClose });
        }}
      >
        {withdraw.isError && (
          <ErrorBanner message={errorMessage(withdraw.error)} />
        )}
        <p className="text-[14px]">{t("withdrawText")}</p>
        <Field label={t("why")}>
          <Select
            value={reason}
            onChange={(e) => setReason(e.target.value as WithdrawReason)}
          >
            {WITHDRAW_REASONS.map((code) => (
              <option key={code} value={code}>
                {t(`reasons.${code}`)}
              </option>
            ))}
          </Select>
        </Field>
        <SheetButtons onClose={onClose}>
          <Button type="submit" variant="danger" disabled={withdraw.isPending}>
            {t("withdraw")}
          </Button>
        </SheetButtons>
      </form>
    </Sheet>
  );
}

function SheetButtons({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("clinic.program");
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onClick={onClose}>
        {t("cancel")}
      </Button>
      {children}
    </div>
  );
}
