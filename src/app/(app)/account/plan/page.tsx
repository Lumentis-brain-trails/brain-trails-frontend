"use client";

/**
 * The person's plan: the three tiers side by side in words, which one is theirs and
 * since when, the free trial, and, where the backend says this site may sell, buying
 * one (guide 02 §2: "one calm page saying what Pro adds"; the phone app's `PlanScreen`
 * is the same page).
 *
 * No countdown, no pressure, nothing greyed to make another look better. The purchase
 * happens on Stripe's page (`lib/billing.ts`): the site asks the backend for that page,
 * goes there, and on the way back (`?outcome=…`) reads the plan again. The tier arrives
 * from Stripe to the backend on its own; if that takes more than a few seconds the page
 * says so and the plan changes by itself.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BigButton, Notice, Panel, Segments, Ticks } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import {
  type PaidTier,
  type Period,
  type Plans,
  leaveForPayment,
  outcomeOf,
  price,
  takeBuying,
  useCheckout,
  usePlans,
  usePortal,
} from "@/lib/billing";
import {
  ENTITLEMENTS_QUERY_KEY,
  type MyEntitlements,
  type Tier,
  atLeast,
  endingGrant,
  useAskForTier,
  useEntitlements,
  useStartTrial,
} from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatLongDate } from "@/lib/format";

const TIERS: Tier[] = ["free", "pro", "premium"];
/** How long the plan is asked again after a payment, and how often. */
const CONFIRM_TRIES = 8;
export const CONFIRM_EVERY_MS = 2000;

type Paying =
  | { at: "idle" }
  | { at: "opening" | "confirming" }
  | { at: "bought"; tier: Tier }
  | { at: "not_bought" | "slow" };

export default function PlanPage() {
  const t = useTranslations("app.me.plan");
  const tBuy = useTranslations("app.me.plan.buy");
  const tAsk = useTranslations("app.me.plan.ask");
  const tPlan = useTranslations("plan");
  const locale = useFormatLocale();
  const language = useLocale();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const plan = useEntitlements();
  const plans = usePlans();
  const trial = useStartTrial();
  const ask = useAskForTier();
  const checkout = useCheckout();
  const portal = usePortal();
  const [period, setPeriod] = useState<Period>("month");
  const [paying, setPaying] = useState<Paying>({ at: "idle" });

  // Back from one of Stripe's pages: how it went is in the address, read once. The
  // address is then the page's own again, so a reload says nothing twice.
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const outcome = outcomeOf(window.location.search);
    if (!outcome) return;
    const tier = takeBuying();
    router.replace("/account/plan");
    /** Ask the plan again until the payment shows, for a little while. */
    const confirm = async () => {
      setPaying({ at: "confirming" });
      for (let i = 0; i < CONFIRM_TRIES; i += 1) {
        try {
          const now = await api.get<MyEntitlements>("me/entitlements");
          // what was being bought, where this tab still knows; else any paid plan
          if (atLeast(now.tier, tier ?? "pro")) {
            queryClient.setQueryData(ENTITLEMENTS_QUERY_KEY, now);
            void queryClient.invalidateQueries();
            return setPaying({ at: "bought", tier: now.tier });
          }
        } catch {
          // asked again below
        }
        await new Promise((done) => setTimeout(done, CONFIRM_EVERY_MS));
      }
      void queryClient.invalidateQueries();
      setPaying({ at: "slow" });
    };
    /** Cancelled, or back from the portal: the plan may still have changed. */
    const readAgain = async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      if (outcome === "cancel") setPaying({ at: "not_bought" });
    };
    void (outcome === "success" ? confirm() : readAgain());
  }, [queryClient, router]);

  const buy = async (tier: PaidTier) => {
    setPaying({ at: "opening" });
    try {
      const { url } = await checkout.mutateAsync({ tier, period });
      // the page is left here: it comes back by `?outcome=`
      if (!leaveForPayment(url, tier)) setPaying({ at: "idle" });
    } catch {
      // said below, from the mutation's error
      setPaying({ at: "idle" });
    }
  };
  const manage = async () => {
    try {
      const { url } = await portal.mutateAsync();
      leaveForPayment(url);
    } catch {
      // said below, from the mutation's error
    }
  };

  const data = plan.data;
  const offer = plans.data;
  const subscription = offer?.subscription ?? null;
  const canBuy = offer?.can_buy === true && offer.plans.length > 0;
  // what the plan comes from is said only when it ends, and only by a name we have
  const ending = data?.enabled ? endingGrant(data.grants) : null;
  const sourced =
    ending && tPlan.has(`source.${ending.source}`)
      ? tPlan(`source.${ending.source}`, { tier: tPlan(`tier.${ending.tier}`) })
      : null;
  const busy = paying.at === "opening" || paying.at === "confirming";
  const failed = trial.error ?? ask.error ?? checkout.error ?? portal.error;
  return (
    <SubPage title={t("title")}>
      {plan.isError && (
        <Notice kind="problem">{errorMessage(plan.error)}</Notice>
      )}
      {paying.at === "bought" && (
        <Notice kind="done">
          {tBuy("bought", { tier: tPlan(`tier.${paying.tier}`) })}
        </Notice>
      )}
      {paying.at === "not_bought" && <Notice>{tBuy("notBought")}</Notice>}
      {paying.at === "slow" && <Notice>{tBuy("slow")}</Notice>}
      {busy && (
        <div aria-live="polite">
          <Notice>{tBuy(paying.at)}</Notice>
        </div>
      )}
      {failed != null && <Notice kind="problem">{errorMessage(failed)}</Notice>}
      {subscription && (
        <Subscribed
          subscription={subscription}
          day={(iso) => formatLongDate(iso, locale)}
        />
      )}
      {subscription && (
        <BigButton
          kind="quiet"
          disabled={portal.isPending}
          onClick={() => void manage()}
        >
          {tBuy("manage")}
        </BigButton>
      )}
      {!subscription && ending?.ends_at && sourced && (
        <Notice>
          {`${sourced}, ${tPlan("until", { date: formatLongDate(ending.ends_at, locale) })}`}
        </Notice>
      )}
      {data?.enabled &&
        canBuy &&
        !subscription &&
        offer.plans.some((one) => one.period === "year") && (
          <Segments
            // read by a screen reader only: the two answers say the rest
            legend={t("title")}
            options={[
              { value: "month" as const, label: tBuy("monthly") },
              { value: "year" as const, label: tBuy("yearly") },
            ]}
            value={period}
            onChange={setPeriod}
          />
        )}
      {data?.enabled &&
        TIERS.map((tier) => {
          const current = data.tier === tier;
          const offered =
            tier !== "free" &&
            canBuy &&
            !subscription &&
            !atLeast(data.tier, tier)
              ? priceOf(offer, tier, period)
              : null;
          // never beside a price: where a plan is sold it is bought, not asked for
          const asks =
            tier !== "free" &&
            data.can_ask === true &&
            !canBuy &&
            !subscription &&
            !atLeast(data.tier, tier);
          const asked = data.request?.tier === tier ? data.request : null;
          return (
            <Panel
              as="section"
              key={tier}
              tone={current ? "sun" : "glass"}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="g-heading m-0">{tPlan(`tier.${tier}`)}</h2>
                <span className="g-small font-bold">
                  {current ? t("yours") : t(`note.${tier}`)}
                </span>
              </div>
              <Ticks items={[t(`${tier}.a`), t(`${tier}.b`), t(`${tier}.c`)]} />
              {tier === "pro" && data.trial_available && (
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
              {asks && asked && (
                <p className="g-body m-0 font-bold" role="status">
                  {tAsk(asked.status === "pending" ? "waiting" : "rejected", {
                    tier: tPlan(`tier.${tier}`),
                  })}
                </p>
              )}
              {asks && asked?.status !== "pending" && (
                <>
                  <BigButton
                    kind="quiet"
                    disabled={ask.isPending}
                    onClick={() => ask.mutate(tier as PaidTier)}
                  >
                    {tAsk("button", { tier: tPlan(`tier.${tier}`) })}
                  </BigButton>
                  <p className="g-small m-0">{tAsk("hint")}</p>
                </>
              )}
              {offered && (
                <>
                  <p className="g-body m-0 font-bold">
                    {tBuy(period, { price: price(offered, language) })}
                  </p>
                  <BigButton
                    kind={
                      tier === "pro" && data.trial_available ? "quiet" : "main"
                    }
                    disabled={busy}
                    onClick={() => void buy(tier as PaidTier)}
                  >
                    {tBuy("choose", { tier: tPlan(`tier.${tier}`) })}
                  </BigButton>
                </>
              )}
            </Panel>
          );
        })}
      {data?.enabled && canBuy && !subscription && (
        <p className="g-small m-0">{tBuy("pay")}</p>
      )}
    </SubPage>
  );
}

function priceOf(offer: Plans, tier: Tier, period: Period) {
  return (
    offer.plans.find((p) => p.tier === tier && p.period === period) ?? null
  );
}

/** The subscription the person has: when it renews or ends, or what its payment needs. */
function Subscribed({
  subscription,
  day,
}: {
  subscription: NonNullable<Plans["subscription"]>;
  day: (iso: string) => string;
}) {
  const tTier = useTranslations("plan.tier");
  const tBuy = useTranslations("app.me.plan.buy");
  const until = subscription.cancel_at_period_end
    ? (subscription.ends_at ?? subscription.renews_at)
    : subscription.renews_at;
  return (
    <Notice
      kind={subscription.status === "past_due" ? "problem" : "info"}
      title={tBuy("subscription", { tier: tTier(subscription.tier) })}
    >
      {subscription.status === "past_due"
        ? tBuy("pastDue")
        : until
          ? tBuy(subscription.cancel_at_period_end ? "ends" : "renews", {
              date: day(until),
            })
          : null}
    </Notice>
  );
}
