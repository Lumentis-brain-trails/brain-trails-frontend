"use client";

/**
 * The thread with a patient, on the carer's side (plan V6, sprint 4, gap L22): what the
 * patient wrote and what the carers answered, newest first, with a mark on what still
 * waits. The first message of a day is one a day; answers are free (the backend decides,
 * its refusal is shown). Never a clinical note: the patient reads all of it.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  SectionTitle,
  Skeleton,
  Textarea,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDateTime } from "@/lib/format";
import {
  MESSAGE_MAX,
  useSendSubjectMessage,
  useSubjectMessages,
} from "@/lib/messages";

export function PatientMessages({
  subjectId,
  canWrite,
}: {
  subjectId: string;
  /** The person has an account and their file is open. */
  canWrite: boolean;
}) {
  const t = useTranslations("therapy.messages");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const thread = useSubjectMessages(subjectId);
  const send = useSendSubjectMessage(subjectId);
  const [text, setText] = useState("");
  const body = text.trim();
  return (
    <section>
      <SectionTitle>{t("title")}</SectionTitle>
      {canWrite ? (
        <Card>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (body) send.mutate(body, { onSuccess: () => setText("") });
            }}
          >
            {send.isError && <ErrorBanner message={errorMessage(send.error)} />}
            <Field label={t("write")} hint={t("hint")}>
              <Textarea
                rows={3}
                maxLength={MESSAGE_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <div className="flex justify-end">
              <Button type="submit" disabled={!body || send.isPending}>
                {t("send")}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <p className="text-[14px] text-ink-3">{t("noAccount")}</p>
      )}
      <Card inset className="mt-4">
        {thread.isLoading && <Skeleton className="m-5 h-16" />}
        {thread.isError && (
          <div className="p-5">
            <ErrorBanner message={errorMessage(thread.error)} />
          </div>
        )}
        {thread.data?.length === 0 && (
          <p className="px-5 py-4 text-ink-3">{t("none")}</p>
        )}
        <ul>
          {(thread.data ?? []).map((m) => (
            <li
              key={m.id}
              className="border-b border-hairline px-5 py-4 last:border-b-0"
            >
              <p className="type-caption flex flex-wrap items-center gap-x-2 text-ink-3">
                <span className="font-semibold text-ink-2">
                  {m.side === "patient"
                    ? t("patient")
                    : (m.author ?? t("carer"))}
                </span>
                {/* with its time: two messages of one day, and how long one waited */}
                <time dateTime={m.created_at}>
                  {formatDateTime(m.created_at, locale)}
                </time>
                {m.side === "patient" && m.answered_at === null && (
                  <span className="rounded-full bg-(--accent-soft) px-2 py-0.5 font-semibold text-ink">
                    {t("waits")}
                  </span>
                )}
              </p>
              <p className="mt-1 whitespace-pre-line text-ink">{m.body}</p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
