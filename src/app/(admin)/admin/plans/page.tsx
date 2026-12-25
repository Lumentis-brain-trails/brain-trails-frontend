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
  Field,
  Input,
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
type Given = Row["tier"];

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
      {enabled && <GiveAPlan />}
    </main>
  );
}

/**
 * Pro or Premium for good, by the person's email: for whoever never asked, or is on the
 * 30-day trial and so already "has" Pro. The one just given can be taken back here.
 */
function GiveAPlan() {
  const t = useTranslations("admin.plans.give");
  const tTier = useTranslations("plan.tier");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [tier, setTier] = useState<Given>("pro");
  const people = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => api.get<{ id: string; email: string }[]>("admin/users"),
  });
  const wanted = email.trim().toLowerCase();
  const person = people.data?.find((p) => p.email.toLowerCase() === wanted);
  const again = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-tier-requests"] });
    void queryClient.invalidateQueries({ queryKey: ENTITLEMENTS_QUERY_KEY });
  };
  const back = useMutation({
    mutationFn: (given: { id: string; email: string }) =>
      api.post(`admin/entitlements/${given.id}/revoke`),
    onSuccess: again,
  });
  const give = useMutation({
    mutationFn: async (to: { id: string; email: string; tier: Given }) => {
      const row = await api.post<{ id: string }>(
        `admin/users/${to.id}/entitlements`,
        { tier: to.tier }
      );
      return { id: row.id, email: to.email, tier: to.tier };
    },
    onSuccess: () => {
      setEmail("");
      back.reset();
      again();
    },
  });
  const failed = people.error ?? give.error ?? back.error;
  return (
    <section className="mt-12">
      <h2 className="type-heading">{t("title")}</h2>
      <p className="mt-1 mb-4 text-ink-2">{t("intro")}</p>
      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (person) give.mutate({ ...person, tier });
        }}
      >
        <Field
          label={t("email")}
          htmlFor="give-email"
          className="flex-[1_1_16rem]"
          error={wanted && people.data && !person ? t("unknown") : undefined}
        >
          <Input
            id="give-email"
            type="email"
            list="give-people"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <datalist id="give-people">
          {people.data?.map((p) => (
            <option key={p.id} value={p.email} />
          ))}
        </datalist>
        <Segmented
          label={t("tier")}
          size="md"
          value={tier}
          onChange={setTier}
          options={(["pro", "premium"] as const).map((v) => ({
            value: v,
            label: tTier(v),
          }))}
        />
        <Button type="submit" disabled={!person || give.isPending}>
          {t("submit", { tier: tTier(tier) })}
        </Button>
      </form>
      <div aria-live="polite" className="mt-4">
        {failed != null && <ErrorBanner message={errorMessage(failed)} />}
        {give.data && (
          <p className="flex flex-wrap items-center gap-3 break-words">
            {back.isSuccess
              ? t("undone", { email: give.data.email })
              : t("done", {
                  email: give.data.email,
                  tier: tTier(give.data.tier),
                })}
            {!back.isSuccess && (
              <Button
                size="sm"
                variant="secondary"
                disabled={back.isPending}
                onClick={() => back.mutate(give.data)}
              >
                {t("undo")}
              </Button>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
