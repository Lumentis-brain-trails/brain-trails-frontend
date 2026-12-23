"use client";

/**
 * The account's plan (backend V5-0004): Free, Pro or Premium, and why.
 *
 * Shows the tier in force, the grants behind it (the 30-day trial, an admin's grant,
 * the beta, a clinic's licence) and, while the person has never used it, the button
 * that starts their one Pro trial. Hidden while the `entitlements` flag is off: then
 * everyone is Premium and there is nothing to choose.
 */
import { useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useToast } from "@/components/Toast";
import {
  Button,
  Card,
  ErrorBanner,
  ListRow,
  SectionTitle,
} from "@/components/ui";
import { useEntitlements, useStartTrial } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate } from "@/lib/format";

export function PlanCard() {
  const t = useTranslations("plan");
  const locale = useFormatLocale();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const me = useEntitlements();

  const trial = useStartTrial();

  if (!me.data?.enabled) return null;
  const data = me.data;

  return (
    <section>
      <SectionTitle>{t("title")}</SectionTitle>
      <Card inset>
        <ListRow className="justify-between">
          <span>
            <span className="block">{t(`tier.${data.tier}`)}</span>
            <span className="type-caption text-ink-3">
              {t(`about.${data.tier}`)}
            </span>
          </span>
        </ListRow>
        {data.grants.map((g) => (
          <ListRow key={g.id} className="justify-between">
            <span className="type-caption text-ink-2">
              {t(`source.${g.source}`, { tier: t(`tier.${g.tier}`) })}
            </span>
            <span className="type-caption text-ink-3">
              {g.ends_at
                ? t("until", { date: formatDate(g.ends_at, locale) })
                : t("noEnd")}
            </span>
          </ListRow>
        ))}
        {data.trial_available && (
          <ListRow className="flex-wrap justify-between">
            <span>
              <span className="block">{t("trialTitle")}</span>
              <span className="type-caption text-ink-3">{t("trialHint")}</span>
            </span>
            <Button
              onClick={() =>
                trial.mutate(undefined, {
                  onSuccess: () => toast("success", t("trialStarted")),
                })
              }
              disabled={trial.isPending}
            >
              {t("startTrial")}
            </Button>
          </ListRow>
        )}
      </Card>
      {trial.error && (
        <div className="mt-3">
          <ErrorBanner message={errorMessage(trial.error)} />
        </div>
      )}
    </section>
  );
}
