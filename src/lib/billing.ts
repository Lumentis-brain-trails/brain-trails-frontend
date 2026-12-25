"use client";

/**
 * Buying Pro or Premium (backend ADR V6-0006, flag `billing`); twin of the phone app's
 * `lib/billing.ts`.
 *
 * The site never sees a card: the backend opens a page of Stripe's for the person
 * (`checkout`) and the browser goes there. Stripe sends them back through the backend
 * to `/account/plan?outcome=…`, where the plan is read again; the tier itself arrives
 * from Stripe to the backend on its own, a few seconds later at most.
 *
 * Whether the purchase is offered at all is the backend's answer (`can_buy`): it is
 * false where billing is off, for a clinic's patient, and on a platform it does not
 * list. This site names itself `web`.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useFeature } from "@/lib/features";

export type Period = "month" | "year";
export type PaidTier = "pro" | "premium";

export interface Plan {
  tier: PaidTier;
  period: Period;
  /** In the currency's smallest unit (cents). */
  amount: number;
  currency: string;
}

export interface Subscription {
  tier: PaidTier;
  period: Period;
  status: "active" | "trialing" | "past_due" | "canceled";
  renews_at: string | null;
  ends_at: string | null;
  cancel_at_period_end: boolean;
}

export interface Plans {
  enabled: boolean;
  can_buy: boolean;
  plans: Plan[];
  subscription: Subscription | null;
}

/** How this site names itself to the backend. */
export const PLATFORM = "web";

export const PLANS_QUERY_KEY = ["me", "billing", "plans"] as const;

/** What can be bought here and what the person has; asked only with the flag on. */
export function usePlans() {
  const billing = useFeature("billing");
  return useQuery({
    queryKey: PLANS_QUERY_KEY,
    queryFn: () => api.get<Plans>(`billing/plans?platform=${PLATFORM}`),
    enabled: billing,
    staleTime: 30_000,
  });
}

/** The address of Stripe's page for this plan. */
export function useCheckout() {
  return useMutation({
    mutationFn: (plan: { tier: PaidTier; period: Period }) =>
      api.post<{ url: string }>("billing/checkout", {
        ...plan,
        platform: PLATFORM,
      }),
  });
}

/** The address of Stripe's page where a plan is changed or ended. */
export function usePortal() {
  return useMutation({
    mutationFn: () =>
      api.post<{ url: string }>("billing/portal", { platform: PLATFORM }),
  });
}

/** A price as the person reads it: "9,00 €", "€9.00". */
export function price(
  plan: Pick<Plan, "amount" | "currency">,
  locale: string
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: plan.currency.toUpperCase(),
  }).format(plan.amount / 100);
}

/** What the person set out to buy, kept in this tab while they are on Stripe's page. */
const BUYING = "bt-plan-buying";
const PAID: readonly string[] = ["pro", "premium"];

/**
 * Leave for a page of Stripe's. A browser has one page: the person goes there and comes
 * back to `/account/plan`, so what they were buying is remembered by this tab alone.
 * Anything that is not a web address is refused: the backend's answer is a link, and
 * only a link is followed.
 */
export function leaveForPayment(url: string, tier?: PaidTier): boolean {
  if (!/^https?:\/\/\S+$/i.test(url)) return false;
  try {
    if (tier) window.sessionStorage.setItem(BUYING, tier);
    else window.sessionStorage.removeItem(BUYING);
  } catch {
    // a tab that keeps nothing: the plan is still read again on the way back
  }
  window.location.assign(url);
  return true;
}

/** Forget what was being bought: somebody else is here. */
export function forgetBuying(): void {
  try {
    window.sessionStorage.removeItem(BUYING);
  } catch {
    // nothing was kept
  }
}

/** What the person was buying when they left, read once; null when it is not known. */
export function takeBuying(): PaidTier | null {
  try {
    const kept = window.sessionStorage.getItem(BUYING);
    window.sessionStorage.removeItem(BUYING);
    return kept !== null && PAID.includes(kept) ? (kept as PaidTier) : null;
  } catch {
    return null;
  }
}

export type Outcome = "success" | "cancel" | "portal";

/** `outcome` of the address Stripe's pages came back with (`GET /billing/return`). */
export function outcomeOf(search: string): Outcome | null {
  const found = /[?&]outcome=([a-z_]+)/.exec(search)?.[1];
  return found === "success" || found === "cancel" || found === "portal"
    ? found
    : null;
}
