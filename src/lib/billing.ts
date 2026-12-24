/**
 * Buying Pro or Premium (backend ADR V6-0006, flag `billing`).
 *
 * The app never sees a card: the backend opens a page of Stripe's for the person
 * (`POST /billing/checkout`) and the browser goes there. Stripe sends them back to
 * `/account/plan?outcome=success|cancel|portal`; the tier itself reaches the backend
 * from Stripe on its own, a few seconds later at most, so the page asks again until
 * it shows (`CONFIRM_EVERY_MS`, `CONFIRM_FOR_MS`).
 *
 * Whether a purchase may be offered at all is the backend's answer (`can_buy`), with
 * one rule of this side: inside the native shell nothing is sold and no page of
 * Stripe's is opened, because a store's app has its own rules about that. A plan
 * bought on the website is still shown there.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useFeature } from "@/lib/features";
import { isNativeShell } from "@/lib/muse/nativeBluetooth";

export type Plans = components["schemas"]["PlansOut"];
export type Plan = components["schemas"]["PlanOut"];
export type Subscription = components["schemas"]["SubscriptionOut"];
export type PaidTier = Plan["tier"];
export type Period = Plan["period"];

/** Where Stripe's pages come back with: `?outcome=` on the plan page. */
export type Outcome = "success" | "cancel" | "portal";

export const PLANS_QUERY_KEY = ["me", "billing", "plans"] as const;

/** How often the plan is asked again after a payment, and for how long. */
export const CONFIRM_EVERY_MS = 2000;
export const CONFIRM_FOR_MS = 16_000;

/**
 * What can be bought here and what the person has. Asked only with the flag on;
 * `confirming` asks again every two seconds until a subscription shows.
 */
export function usePlans({ confirming = false } = {}) {
  const billing = useFeature("billing");
  return useQuery({
    queryKey: PLANS_QUERY_KEY,
    queryFn: () => api.get<Plans>("billing/plans?platform=web"),
    enabled: billing,
    staleTime: 30_000,
    refetchInterval: (query) =>
      confirming && !query.state.data?.subscription ? CONFIRM_EVERY_MS : false,
  });
}

/** The address of Stripe's page for this plan. */
export function useCheckout() {
  return useMutation({
    mutationFn: (plan: { tier: PaidTier; period: Period }) =>
      api.post<{ url: string }>("billing/checkout", {
        ...plan,
        platform: "web",
      }),
  });
}

/** The address of Stripe's page where a plan is changed or ended. */
export function usePortal() {
  return useMutation({
    mutationFn: () =>
      api.post<{ url: string }>("billing/portal", { platform: "web" }),
  });
}

/** Whether this window may sell and open Stripe's pages: a browser, not the shell. */
export function sellsHere(): boolean {
  return !isNativeShell();
}

/** The plan on offer for a tier and a period, if there is one. */
export function planFor(
  plans: Plan[],
  tier: PaidTier,
  period: Period
): Plan | null {
  return plans.find((p) => p.tier === tier && p.period === period) ?? null;
}

/** A price as the person reads it: "9,90 €", "€9.90". `amount` is in cents. */
export function price(
  plan: Pick<Plan, "amount" | "currency">,
  locale: string
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: plan.currency.toUpperCase(),
  }).format(plan.amount / 100);
}

/** The `outcome` an address carries, if it is one Stripe's pages come back with. */
export function outcomeOf(value: string | null): Outcome | null {
  return value === "success" || value === "cancel" || value === "portal"
    ? value
    : null;
}

/**
 * The day a subscription's line names: the next payment while it renews, the day it
 * stops once it was cancelled. Null when the backend gives neither.
 */
export function turningDay(subscription: Subscription): string | null {
  return subscription.cancel_at_period_end
    ? (subscription.ends_at ?? subscription.renews_at)
    : subscription.renews_at;
}

/**
 * Leave for a page of Stripe's. The address comes from our backend; anything that is
 * not a web address is refused all the same, so nothing else can ever be opened here.
 *
 * @returns Whether the browser was sent.
 */
export function leaveFor(url: string): boolean {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") return false;
  window.location.assign(target.href);
  return true;
}
