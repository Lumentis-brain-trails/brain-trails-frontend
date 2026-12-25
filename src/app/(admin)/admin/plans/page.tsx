"use client";

/**
 * Who asks for Pro or Premium, and the answer (backend V6-0012, flag `tier_requests`).
 * Accepting turns the tier on at once, open-ended, and the person is told by email;
 * declining leaves their account as it is, and they may ask again. It gives the admin
 * nothing of theirs: a tier only opens a person's own data to that person.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  ListRow,
  Segmented,
  Skeleton,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { ENTITLEMENTS_QUERY_KEY } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";

type Row = components["schemas"]["TierRequestRow"];
type Decision = components["schemas"]["TierDecisionIn"]["decision"];

const TABS = ["pending", "approved", "rejected"] as const;
type Tab = (typeof TABS)[number];

export default function AdminPlansPage() {
  const t = useTranslations("admin.plans");
  const tTier = useTranslations("plan.tier");
  const errorMessage = useErrorMessage();
  const locale = useFormatLocale();
  const enabled = useFeature("tier_requests");
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("pending");

  const rows = useQuery({
    queryKey: ["admin-tier-requests", tab],
    queryFn: () =>
      api.get<Row[]>(`admin/tier-requests?status=${tab}&limit=200`),
    enabled,
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: Decision }) =>
      api.post<Row>(`admin/tier-requests/${id}/decide`, { decision }),
    // after a refusal too: another admin may have answered first
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-tier-requests"] });
      // an admin may ask for their own account
      void queryClient.invalidateQueries({ queryKey: ENTITLEMENTS_QUERY_KEY });
    },
  });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="type-title">{t("title")}</h1>
          <p className="mt-1 text-ink-2">{t("intro")}</p>
        </div>
        <Segmented
          label={t("title")}
          value={tab}
          onChange={setTab}
          options={TABS.map((v) => ({ value: v, label: t(`tabs.${v}`) }))}
        />
      </header>

      {!enabled && <EmptyState title={t("unavailable")} />}
      {decide.isError && <ErrorBanner message={errorMessage(decide.error)} />}
      {rows.isLoading && <Skeleton className="h-32" />}
      {rows.isError && <ErrorBanner message={errorMessage(rows.error)} />}
      {rows.data?.length === 0 && <EmptyState title={t(`empty.${tab}`)} />}
      {rows.data && rows.data.length > 0 && (
        <Card inset>
          {rows.data.map((row) => (
            // on a phone the two answers go under the address, which stays whole
            <ListRow key={row.id} className="flex-wrap">
              <span className="min-w-0 flex-[1_1_16rem]">
                <span className="block font-medium break-words">
                  {row.email}
                </span>
                <span className="block text-[13px] text-ink-2">
                  {t("line", {
                    asked: tTier(row.tier),
                    current: tTier(row.current_tier),
                    date: formatDate(row.created_at, locale),
                  })}
                </span>
              </span>
              {tab === "pending" && (
                <span className="flex gap-2">
                  <Button
                    variant="secondary"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({ id: row.id, decision: "reject" })
                    }
                  >
                    {t("reject")}
                  </Button>
                  <Button
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({ id: row.id, decision: "approve" })
                    }
                  >
                    {t("approve")}
                  </Button>
                </span>
              )}
            </ListRow>
          ))}
        </Card>
      )}
    </main>
  );
}
