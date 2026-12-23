"use client";

/**
 * The person's plan and what each one adds, calmly (guide 02 §2: "one calm page saying
 * what Pro adds"). The trial is offered once and never pressed; no price is shown,
 * because none is decided.
 */
import { useTranslations } from "next-intl";
import { BigButton, Notice, Panel, Ticks } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFormatLocale } from "@/i18n/formatLocale";
import { type Tier, useEntitlements, useStartTrial } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate } from "@/lib/format";

const TIERS: Tier[] = ["free", "pro", "premium"];

export default function PlanPage() {
  const t = useTranslations("app.me.plan");
  const tPlan = useTranslations("plan");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const plan = useEntitlements();
  const trial = useStartTrial();
  const data = plan.data;
  return (
    <SubPage title={t("title")}>
      {plan.isError && (
        <Notice kind="problem">{errorMessage(plan.error)}</Notice>
      )}
      {data?.enabled &&
        TIERS.map((tier) => {
          const current = data.tier === tier;
          const grant = data.grants.find((g) => g.tier === tier);
          return (
            <Panel
              as="section"
              key={tier}
              tone={current ? "sun" : "glass"}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="g-title m-0 text-[1.35em]">
                  {tPlan(`tier.${tier}`)}
                </h2>
                <span className="g-small font-bold">
                  {current ? t("yours") : t(`note.${tier}`)}
                </span>
              </div>
              {current && grant && (
                <p className="g-small m-0">
                  {tPlan(`source.${grant.source}`, {
                    tier: tPlan(`tier.${tier}`),
                  })}
                  {grant.ends_at &&
                    ` · ${tPlan("until", { date: formatDate(grant.ends_at, locale) })}`}
                </p>
              )}
              <Ticks items={[t(`${tier}.a`), t(`${tier}.b`), t(`${tier}.c`)]} />
              {tier === "pro" && data.trial_available && (
                <>
                  <BigButton
                    onClick={() => trial.mutate()}
                    disabled={trial.isPending}
                  >
                    {t("try")}
                  </BigButton>
                  <p className="g-small m-0">{t("tryHint")}</p>
                </>
              )}
            </Panel>
          );
        })}
      {trial.isSuccess && <Notice kind="done">{tPlan("trialStarted")}</Notice>}
      {trial.isError && (
        <Notice kind="problem">{errorMessage(trial.error)}</Notice>
      )}
    </SubPage>
  );
}
