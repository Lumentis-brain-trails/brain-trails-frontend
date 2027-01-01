"use client";

/**
 * Everybody who signed up and how far they are (backend flag `people_overview`): the
 * clinic's desk, for whoever follows how the app is used. Reading only.
 */
import { useTranslations } from "next-intl";
import { PeopleList } from "@/components/people/PeopleList";
import { EmptyState, Skeleton } from "@/components/ui";
import { useAppConfig } from "@/lib/features";

export default function AdminPeoplePage() {
  const t = useTranslations("admin.people");
  const config = useAppConfig();
  const on = config.data?.features?.people_overview === true;
  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 md:px-8">
      <header className="mb-6">
        <h1 className="type-title">{t("title")}</h1>
        <p className="mt-2 max-w-xl text-ink-2">{t("intro")}</p>
      </header>
      {config.isPending ? (
        <Skeleton className="h-64" />
      ) : on ? (
        <PeopleList />
      ) : (
        <EmptyState title={t("unavailable")} />
      )}
    </main>
  );
}
