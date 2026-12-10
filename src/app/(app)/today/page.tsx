"use client";

/**
 * Today's session of the person's program, from the app (plan V5 M1); see
 * `TodaySession`. Behind the flags of the Free and Pro screens (`exercises`,
 * `entitlements`, `programs`): the page waits for them and asks for nothing where they
 * are off.
 */
import { useTranslations } from "next-intl";
import { TodaySession } from "@/components/training/TodaySession";
import { Card, EmptyState } from "@/components/ui";
import { useTrainingScreens } from "@/lib/programs";

export default function TodayPage() {
  const t = useTranslations("training.session");
  const on = useTrainingScreens();
  if (on === null) return null;
  if (!on)
    return (
      <main className="mx-auto w-full max-w-2xl px-6 py-10">
        <Card inset>
          <EmptyState title={t("closed")} />
        </Card>
      </main>
    );
  return <TodaySession backHref="/home" base="/exercises" />;
}
