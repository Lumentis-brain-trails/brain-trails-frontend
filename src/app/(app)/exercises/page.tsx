"use client";

/**
 * The exercises (plan V5 C3): every published exercise, to play freely, for every
 * tier. Behind the flags of the Free and Pro screens (`exercises`, `entitlements`,
 * `programs`); with any of them off the page says it is not open here.
 */
import { useTranslations } from "next-intl";
import { Card, EmptyState } from "@/components/ui";
import { ExerciseGrid } from "@/components/training/ExerciseGrid";
import { useTrainingScreens } from "@/lib/programs";

export default function ExercisesPage() {
  const t = useTranslations("training.catalogue");
  const on = useTrainingScreens();
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10 md:px-10 md:py-12">
      <h1 className="type-display text-[clamp(2.25rem,4.5vw,3rem)]">
        {t("title")}
      </h1>
      <p className="mt-2 mb-8 text-[18px] text-ink-2">{t("intro")}</p>
      {on === null ? null : on ? (
        <ExerciseGrid base="/exercises" />
      ) : (
        <Card inset>
          <EmptyState title={t("closed")} />
        </Card>
      )}
    </main>
  );
}
