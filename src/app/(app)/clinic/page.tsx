"use client";

/**
 * A clinic's day, the first page of the desk: who to look at first, what waits to be
 * read, what is due (`components/therapy/ClinicHome`). Only a clinic has it; the shell
 * sends everybody else to their own first page (`lib/surface.ts`).
 */
import { useTranslations } from "next-intl";
import { ClinicHome } from "@/components/therapy/ClinicHome";
import { Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useCurrentWorkspace } from "@/lib/workspace";

export default function ClinicDayPage() {
  const t = useTranslations("clinic.home");
  const locale = useFormatLocale();
  const workspace = useCurrentWorkspace();
  const today = new Date().toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 py-6 md:px-8">
      <h1 className="type-title">{t("title")}</h1>
      <p className="mt-1 mb-6 text-ink-2" suppressHydrationWarning>
        {today}
      </p>
      {workspace?.kind === "practice" ? (
        <ClinicHome workspace={workspace} />
      ) : (
        <Skeleton className="h-64" />
      )}
    </main>
  );
}
