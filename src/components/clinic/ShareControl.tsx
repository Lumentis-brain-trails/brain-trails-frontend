"use client";

/** What the patient sees of the headband (backend T6, V6-0004): the carer decides. */
import { useTranslations } from "next-intl";
import { Card, ErrorBanner, Segmented, SectionTitle } from "@/components/ui";
import { useErrorMessage } from "@/lib/errorMessage";
import type { Subject } from "@/lib/subjects";
import { SHARE_LEVELS, type ShareLevel, useShare } from "@/lib/therapy";

export function ShareControl({ subject: s }: { subject: Subject }) {
  const t = useTranslations("therapy.share");
  const errorMessage = useErrorMessage();
  const share = useShare(s.id);
  const level = (share.data?.share_results ??
    s.share_results ??
    "nothing") as ShareLevel;
  return (
    <section>
      <SectionTitle>{t("title")}</SectionTitle>
      <Card className="space-y-3 p-4!">
        <p className="text-[14px] text-ink-2">{t("intro")}</p>
        <Segmented
          label={t("title")}
          value={level}
          onChange={(v) => share.mutate(v)}
          options={SHARE_LEVELS.map((l) => ({ value: l, label: t(l) }))}
        />
        <p className="text-[14px] text-ink-2">{t(`${level}Hint`)}</p>
        {!s.has_account && (
          <p className="text-[14px] text-ink-3">{t("noAccount")}</p>
        )}
        {share.isError && <ErrorBanner message={errorMessage(share.error)} />}
      </Card>
    </section>
  );
}
