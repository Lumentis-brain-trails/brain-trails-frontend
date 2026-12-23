"use client";

/**
 * The context questionnaire shown before a recording (backend `app/context.py`).
 *
 * A few taps, each answer optional: emotions (several at once), focus, sleep, fatigue
 * and stress on five points from worst to best, and what happened in the last
 * two hours or day. Continue hands the answers to the run, which stores them with the
 * session once Start has created it; Skip hands `null`, which is stored as a skip -
 * a missing answer is information too. The list is the person's own (`/account`).
 */

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ContextFields } from "@/components/context/ContextFields";
import { Button, Card, Skeleton } from "@/components/ui";
import {
  type ContextAnswers,
  askedItems,
  useContextVariables,
} from "@/lib/context";

export function ContextQuestionnaire({
  onDone,
  personaliseHref = "/account#context",
}: {
  /** The answers, or `null` when the person skipped. */
  onDone: (answers: ContextAnswers | null) => void;
  /** Where "Personalise" leads; `null` hides it (the client shell has no account page). */
  personaliseHref?: string | null;
}) {
  const t = useTranslations("context");
  const list = useContextVariables();
  const [answers, setAnswers] = useState<ContextAnswers>({});

  if (list.isError) {
    // The run must not depend on the questionnaire: without a list, carry on unasked.
    return (
      <Card>
        <p className="mb-4 text-ink-2">{t("unavailable")}</p>
        <Button onClick={() => onDone(null)}>{t("continue")}</Button>
      </Card>
    );
  }
  if (!list.data)
    return (
      <Card>
        <div className="space-y-3">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </Card>
    );

  const items = askedItems(list.data.items);
  return (
    <Card>
      <h2 className="type-heading mb-1">{t("title")}</h2>
      <p className="mb-6 text-ink-2">{t("intro")}</p>
      <ContextFields items={items} answers={answers} onChange={setAnswers} />
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        {personaliseHref ? (
          <Link
            href={personaliseHref}
            className="text-[14px] text-accent hover:underline"
          >
            {t("personalise")}
          </Link>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => onDone(null)}>
            {t("skip")}
          </Button>
          <Button onClick={() => onDone(answers)}>{t("continue")}</Button>
        </div>
      </div>
    </Card>
  );
}
