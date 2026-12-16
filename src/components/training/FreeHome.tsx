"use client";

/**
 * Free's home (plan V5 C3, decision of 2026-12-07): exercises only. Today's
 * suggestion first, with the screen's one main button; the catalogue below, to play
 * freely; then, quietly, what Pro adds. No program, no history, no trend: a Free
 * person's sessions are kept, never shown.
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Card, SectionTitle, Skeleton } from "@/components/ui";
import type { MyEntitlements } from "@/lib/entitlements";
import {
  exerciseHref,
  localized,
  suggestionFor,
  useExerciseLevels,
  useExercises,
} from "@/lib/exercises/catalogue";
import { BIG_BUTTON } from "./calm";
import { ExerciseGrid } from "./ExerciseGrid";
import { WhatProAdds } from "./WhatProAdds";

export function FreeHome({
  entitlements,
  base = "/exercises",
}: {
  entitlements: MyEntitlements;
  base?: "/exercises" | "/my/exercises";
}) {
  const t = useTranslations("training");
  return (
    <div className="flex flex-col gap-12">
      <Suggestion base={base} />
      <section>
        <SectionTitle>{t("catalogue.title")}</SectionTitle>
        <p className="mb-5 text-[18px] text-ink-2">{t("catalogue.intro")}</p>
        <ExerciseGrid base={base} />
      </section>
      <WhatProAdds entitlements={entitlements} />
    </div>
  );
}

function Suggestion({ base }: { base: "/exercises" | "/my/exercises" }) {
  const t = useTranslations("training.suggestion");
  const locale = useLocale();
  const exercises = useExercises();
  const levels = useExerciseLevels();
  if (exercises.isPending || levels.isPending)
    return <Skeleton className="h-56" />;
  // without the levels every exercise counts as new: still a fair suggestion
  const pick = suggestionFor(
    exercises.data ?? [],
    levels.data ?? [],
    new Date()
  );
  if (!pick)
    return (
      <Card className="p-8">
        <p className="type-eyebrow text-ink-3">{t("eyebrow")}</p>
        <p className="mt-3 text-[20px] text-ink-2">{t("none")}</p>
      </Card>
    );
  const title = localized(pick.title, locale) || pick.slug;
  const summary = localized(pick.summary, locale);
  return (
    <Card className="flex flex-col gap-6 p-8">
      <div>
        <p className="type-eyebrow text-ink-3">{t("eyebrow")}</p>
        <h2 className="type-title mt-2 text-[28px]">{title}</h2>
        {summary && <p className="mt-3 text-[20px] text-ink-2">{summary}</p>}
      </div>
      <Link
        href={exerciseHref(base, pick.slug, { version: pick.version })}
        className={BIG_BUTTON}
      >
        {t("play")}
      </Link>
    </Card>
  );
}
