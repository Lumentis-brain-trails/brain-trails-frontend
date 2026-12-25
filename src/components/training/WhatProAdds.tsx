"use client";

/**
 * What Pro adds, said calmly to a Free person (plan V5 C3, decision of 2026-12-07): a
 * path to follow and how it is going, in words. Their rounds are already kept, so
 * nothing is lost by waiting. The one 30-day trial is offered while it is available; a
 * quiet button, not the screen's main one. No countdown, no pressure.
 */
import { useTranslations } from "next-intl";
import {
  BigButton,
  Notice,
  Panel,
  SectionTitle,
  Ticks,
} from "@/components/glass";
import { type MyEntitlements, useStartTrial } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";

export function WhatProAdds({
  entitlements,
}: {
  entitlements: MyEntitlements;
}) {
  const t = useTranslations("training.pro");
  const errorMessage = useErrorMessage();
  const trial = useStartTrial();
  return (
    <Panel className="flex flex-col gap-4">
      <SectionTitle>{t("title")}</SectionTitle>
      <Ticks items={[t("path"), t("progress"), t("kept")]} />
      {entitlements.trial_available && (
        <div className="flex flex-col gap-2">
          <BigButton
            kind="quiet"
            onClick={() => trial.mutate()}
            disabled={trial.isPending}
          >
            {t("trial")}
          </BigButton>
          <p className="g-small m-0 text-center">{t("trialHint")}</p>
        </div>
      )}
      {entitlements.can_ask && (
        <BigButton kind="quiet" href="/account/plan">
          {t("ask")}
        </BigButton>
      )}
      {trial.error && (
        <Notice kind="problem">{errorMessage(trial.error)}</Notice>
      )}
    </Panel>
  );
}
