"use client";

/**
 * What Pro adds, said calmly to a Free person (plan V5 C3, decision of 2026-12-07):
 * a path to follow and their own sessions shown back to them. Their sessions are
 * already kept, so nothing is lost by waiting. The one 30-day trial is offered while
 * it is available (`POST /me/entitlements/trial`); afterwards the card only says what
 * Pro is. No countdown, no pressure: a quiet button, not the screen's main one.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Card, ErrorBanner } from "@/components/ui";
import { api } from "@/lib/api";
import {
  ENTITLEMENTS_QUERY_KEY,
  type MyEntitlements,
} from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";

export function WhatProAdds({
  entitlements,
}: {
  entitlements: MyEntitlements;
}) {
  const t = useTranslations("training.pro");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const trial = useMutation({
    mutationFn: () => api.post<MyEntitlements>("me/entitlements/trial"),
    onSuccess: (data) => {
      queryClient.setQueryData(ENTITLEMENTS_QUERY_KEY, data);
      // the program, the history and the rest ask again: the screen becomes Pro's
      void queryClient.invalidateQueries();
    },
  });

  return (
    <Card className="p-7">
      <h2 className="type-heading text-[22px]">{t("title")}</h2>
      <ul className="mt-4 space-y-3 text-[18px] text-ink-2">
        <li>{t("path")}</li>
        <li>{t("history")}</li>
      </ul>
      <p className="mt-4 text-[16px] text-ink-3">{t("kept")}</p>
      {entitlements.trial_available && (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Button
            variant="secondary"
            size="lg"
            className="h-14 text-[18px]"
            onClick={() => trial.mutate()}
            disabled={trial.isPending}
          >
            {t("trial")}
          </Button>
          <span className="text-[16px] text-ink-3">{t("trialHint")}</span>
        </div>
      )}
      {trial.error && (
        <div className="mt-4">
          <ErrorBanner message={errorMessage(trial.error)} />
        </div>
      )}
    </Card>
  );
}
