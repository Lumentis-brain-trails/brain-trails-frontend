"use client";

/**
 * The exercises (plan V5 C3): every published exercise, to play freely, for every
 * tier, on the picture-book games' trail (APK 0.2, 2026-12-15). Behind the flag `exercises` alone: playing freely needs neither tiers nor
 * programs, so the page opens wherever exercises are published, before the Free and
 * Pro screens are (the rail's entry comes with those).
 */
import { useTranslations } from "next-intl";
import { Card, EmptyState } from "@/components/ui";
import { Trail } from "@/components/training/Trail";
import { useAppConfig } from "@/lib/features";

export default function ExercisesPage() {
  const t = useTranslations("training.catalogue");
  const config = useAppConfig();
  // null while the flags are asked: the page waits rather than say "closed" for a moment
  const on = config.isPending
    ? null
    : config.data?.features?.exercises === true;
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10 md:px-10 md:py-12">
      <h1 className="type-display text-[clamp(2.25rem,4.5vw,3rem)]">
        {t("title")}
      </h1>
      <p className="mt-2 mb-8 text-[18px] text-ink-2">{t("intro")}</p>
      {on === null ? null : on ? (
        <Trail />
      ) : (
        <Card inset>
          <EmptyState title={t("closed")} />
        </Card>
      )}
    </main>
  );
}
