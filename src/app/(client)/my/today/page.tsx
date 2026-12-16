"use client";

/**
 * Today's session of a clinic patient's program, from the client shell (plan V5 M1);
 * see `TodaySession`. Back, Done and stopping lead to `/my`. As in the app, the page
 * asks for nothing where the flags of the Free and Pro screens are off.
 */
import { useTranslations } from "next-intl";
import { TodaySession } from "@/components/training/TodaySession";
import { Card, EmptyState } from "@/components/ui";
import { useTrainingScreens } from "@/lib/programs";

export default function MyTodayPage() {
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
  return <TodaySession backHref="/my" base="/my/exercises" />;
}
