"use client";

/**
 * The person's plan and what each one adds, calmly (guide 02 §2: "one calm page saying
 * what Pro adds"). The trial is offered once and never pressed.
 *
 * Where payment is on (backend V6-0006, flag `billing`) and this window may sell, each
 * plan above the person's own carries its price and a button. The purchase happens on
 * a page of Stripe's: the browser leaves for it and comes back here with `?outcome=`,
 * which is read once and taken off the address. The tier reaches the backend from
 * Stripe on its own, so after a payment the page asks again for a little while and
 * says so; if that takes longer, the plan changes by itself the next time it is read.
 * No countdown, no pressure, nothing greyed to make another plan look better.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { BigButton, Notice, Panel, Segments, Ticks } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFormatLocale } from "@/i18n/formatLocale";
import {
  CONFIRM_FOR_MS,
  type PaidTier,
  type Period,
  type Subscription,
  leaveFor,
  outcomeOf,
  planFor,
  price,
  sellsHere,
  turningDay,
  useCheckout,
  usePlans,
  usePortal,
} from "@/lib/billing";
import {
  type Tier,
  atLeast,
  useEntitlements,
  useStartTrial,
} from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDate } from "@/lib/format";

const TIERS: Tier[] = ["free", "pro", "premium"];

/** Here; on the way to a page of Stripe's; or given an address that is not a page. */
type Way = "here" | "leaving" | "refused";

export default function PlanPage() {
  const t = useTranslations("app.me.plan");
  const tPlan = useTranslations("plan");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const search = useSearchParams();
  // how the person came back from Stripe, kept while the address is cleaned of it
  const [arrived] = useState(() => outcomeOf(search.get("outcome")));
  const [slow, setSlow] = useState(false);
  const [period, setPeriod] = useState<Period>("month");
  const [way, setWay] = useState<Way>("here");

  const plan = useEntitlements();
  const offer = usePlans({ confirming: arrived === "success" && !slow });
  const trial = useStartTrial();
  const checkout = useCheckout();
  const portal = usePortal();

  const data = plan.data;
  const subscription = offer.data?.subscription ?? null;
  const paid = arrived === "success" && subscription !== null;
  const confirming = arrived === "success" && subscription === null && !slow;

  // a reload must not thank twice, nor a shared link carry the outcome
  useEffect(() => {
    if (arrived) router.replace("/account/plan");
  }, [arrived, router]);

  useEffect(() => {
    if (!confirming) return;
    const id = window.setTimeout(() => setSlow(true), CONFIRM_FOR_MS);
    return () => window.clearTimeout(id);
  }, [confirming]);

  // the plan changed: every page that depends on it asks again
  useEffect(() => {
    if (paid) void queryClient.invalidateQueries();
  }, [paid, queryClient]);

  // back from Stripe's page by the browser's own button: the buttons work again
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setWay("here");
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);

  const shop = sellsHere();
  const plans = offer.data?.plans ?? [];
  const canBuy = shop && offer.data?.can_buy === true && plans.length > 0;
  const selling = canBuy && subscription === null;
  const busy =
    checkout.isPending || portal.isPending || way === "leaving" || confirming;
  const failed = trial.error ?? checkout.error ?? portal.error;
  const leave = ({ url }: { url: string }) =>
    setWay(leaveFor(url) ? "leaving" : "refused");
  /** The price shown for a tier: the chosen period's, else the only one it has. */
  const offered = (tier: PaidTier) =>
    planFor(plans, tier, period) ??
    planFor(plans, tier, period === "month" ? "year" : "month");

  return (
    <SubPage title={t("title")}>
      {plan.isError && (
        <Notice kind="problem">{errorMessage(plan.error)}</Notice>
      )}
      {paid && (
        <Notice kind="done">
          {t("bought", { tier: tPlan(`tier.${subscription.tier}`) })}
        </Notice>
      )}
      {arrived === "cancel" && <Notice>{t("notBought")}</Notice>}
      {confirming && <Notice>{t("confirming")}</Notice>}
      {arrived === "success" && subscription === null && slow && (
        <Notice>{t("slow")}</Notice>
      )}
      {way === "leaving" && <Notice>{t("leaving")}</Notice>}
      {failed != null && <Notice kind="problem">{errorMessage(failed)}</Notice>}
      {way === "refused" && (
        <Notice kind="problem">{errorMessage(null)}</Notice>
      )}
      {trial.isSuccess && <Notice kind="done">{tPlan("trialStarted")}</Notice>}
      {subscription && (
        <Subscribed
          subscription={subscription}
          manage={
            shop ? (
              <BigButton
                kind="quiet"
                disabled={busy}
                onClick={() => portal.mutate(undefined, { onSuccess: leave })}
              >
                {t("manage")}
              </BigButton>
            ) : undefined
          }
        />
      )}
      {selling && (
        <Panel tone="strong" className="flex flex-col gap-3">
          {plans.some((p) => p.period === "year") && (
            <Segments
              legend={t("period")}
              options={[
                { value: "month" as const, label: t("monthly") },
                { value: "year" as const, label: t("yearly") },
              ]}
              value={period}
              onChange={setPeriod}
            />
          )}
          <p className="g-small m-0">{t("pay")}</p>
        </Panel>
      )}
      {data?.enabled &&
        TIERS.map((tier) => {
          const current = data.tier === tier;
          const grant = data.grants.find((g) => g.tier === tier);
          const tryIt = tier === "pro" && data.trial_available;
          const buyable =
            tier !== "free" && selling && !atLeast(data.tier, tier)
              ? offered(tier)
              : null;
          return (
            <Panel
              as="section"
              key={tier}
              tone={current ? "sun" : "glass"}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="g-title m-0 text-[1.35em]">
                  {tPlan(`tier.${tier}`)}
                </h2>
                <span className="g-small font-bold">
                  {current ? t("yours") : t(`note.${tier}`)}
                </span>
              </div>
              {current &&
                grant &&
                !(grant.source === "stripe" && subscription) && (
                  <p className="g-small m-0">
                    {tPlan(`source.${grant.source}`, {
                      tier: tPlan(`tier.${tier}`),
                    })}
                    {grant.ends_at &&
                      ` · ${tPlan("until", { date: formatDate(grant.ends_at, locale) })}`}
                  </p>
                )}
              <Ticks items={[t(`${tier}.a`), t(`${tier}.b`), t(`${tier}.c`)]} />
              {tryIt && (
                <>
                  <BigButton
                    onClick={() => trial.mutate()}
                    disabled={trial.isPending || busy}
                  >
                    {t("try")}
                  </BigButton>
                  <p className="g-small m-0">{t("tryHint")}</p>
                </>
              )}
              {buyable && (
                <>
                  <p className="g-body m-0 font-bold">
                    {t(buyable.period === "year" ? "perYear" : "perMonth", {
                      price: price(buyable, locale),
                    })}
                  </p>
                  <BigButton
                    kind={tryIt ? "quiet" : "main"}
                    disabled={busy}
                    onClick={() =>
                      checkout.mutate(
                        { tier: buyable.tier, period: buyable.period },
                        { onSuccess: leave }
                      )
                    }
                  >
                    {t("choose", { tier: tPlan(`tier.${tier}`) })}
                  </BigButton>
                </>
              )}
            </Panel>
          );
        })}
    </SubPage>
  );
}

/** The subscription in a sentence, and the way to change or end it. */
function Subscribed({
  subscription,
  manage,
}: {
  subscription: Subscription;
  /** Absent inside the native shell, which opens none of Stripe's pages. */
  manage?: React.ReactNode;
}) {
  const t = useTranslations("app.me.plan");
  const tPlan = useTranslations("plan");
  const locale = useFormatLocale();
  const day = turningDay(subscription);
  const pastDue = subscription.status === "past_due";
  return (
    <Notice
      kind={pastDue ? "problem" : "info"}
      title={t("subscription", {
        tier: tPlan(`tier.${subscription.tier}`),
      })}
      action={manage}
    >
      {pastDue
        ? t("pastDue")
        : day &&
          t(subscription.cancel_at_period_end ? "ends" : "renews", {
            date: formatDate(day, locale),
          })}
      {!manage && ` ${t("manageOnSite")}`}
    </Notice>
  );
}
