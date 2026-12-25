"use client";

/** One person who signed up, as a clinic sees its patient (`PersonPage`). */
import { useTranslations } from "next-intl";
import { use } from "react";
import { PersonPage } from "@/components/people/PersonPage";
import { EmptyState, Skeleton } from "@/components/ui";
import { useAppConfig } from "@/lib/features";

export default function AdminPersonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const t = useTranslations("admin.people");
  const config = useAppConfig();
  if (config.isPending)
    return (
      <main className="mx-auto max-w-[1240px] px-4 py-5 md:px-8">
        <Skeleton className="h-64" />
      </main>
    );
  if (config.data?.features?.people_overview !== true)
    return <EmptyState title={t("unavailable")} />;
  return <PersonPage userId={id} />;
}
