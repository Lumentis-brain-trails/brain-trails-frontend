/**
 * The caller's tier (backend V5-0004): Free, Pro or Premium, and where it comes from.
 *
 * Tiers are a second axis beside roles: they decide what a person sees of their *own*
 * data, never what a carer sees of a patient's. The backend answers `GET
 * /me/entitlements` with the tier in force now, the grants behind it and whether the
 * one-time 30-day Pro trial is still available. With the `entitlements` flag off the
 * backend reports everyone as Premium, so the UI never hides anything it should not.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import { useAppConfig } from "@/lib/features";

export type Tier = "free" | "pro" | "premium";
type PaidTier = Exclude<Tier, "free">;

export interface Grant {
  id: string;
  tier: Exclude<Tier, "free">;
  source: "self_trial" | "admin" | "beta" | "licence";
  starts_at: string;
  ends_at: string | null;
}

export interface MyEntitlements {
  enabled: boolean;
  tier: Tier;
  grants: Grant[];
  trial_available: boolean;
  /** Pro and Premium are asked for here, and an admin decides (backend V6-0012). */
  can_ask?: boolean;
  /** What was asked last, while it waits or after it was declined. */
  request?: { tier: PaidTier; status: "pending" | "rejected" } | null;
}

export const ENTITLEMENTS_QUERY_KEY = ["me", "entitlements"] as const;

const RANK: Record<Tier, number> = { free: 0, pro: 1, premium: 2 };

/** Whether `tier` opens what `needed` asks for. */
export function atLeast(tier: Tier, needed: Tier): boolean {
  return RANK[tier] >= RANK[needed];
}

/** The caller's tier and grants; asks nothing while `enabled` is false. */
export function useEntitlements(enabled = true) {
  return useQuery({
    queryKey: ENTITLEMENTS_QUERY_KEY,
    queryFn: () => api.get<MyEntitlements>("me/entitlements"),
    staleTime: 60_000,
    enabled,
  });
}

/** Start the one 30-day trial of Pro. Every page that waited for it asks again. */
export function useStartTrial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<MyEntitlements>("me/entitlements/trial"),
    onSuccess: (data) => {
      queryClient.setQueryData(ENTITLEMENTS_QUERY_KEY, data);
      void queryClient.invalidateQueries();
    },
  });
}

/** Ask for Pro or Premium: the answer comes later, from an admin. */
export function useAskForTier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tier: PaidTier) =>
      api.post<MyEntitlements>("me/entitlements/request", { tier }),
    onSuccess: (data) => queryClient.setQueryData(ENTITLEMENTS_QUERY_KEY, data),
  });
}

/**
 * The caller's tier for their own surfaces: `premium` while the `entitlements` flag is
 * off (everyone is), the tier once `GET /me/entitlements` answers, null while either is
 * being asked. A failed answer counts as Premium: the shell fails open and the backend,
 * which refuses with 403 `tier_required`, stays the guard.
 */
export function useOwnTier(): Tier | null {
  const config = useAppConfig();
  const on = config.data?.features?.entitlements === true;
  const entitlements = useEntitlements(on);
  if (config.isPending) return null;
  if (!on) return "premium";
  if (entitlements.data) return entitlements.data.tier;
  return entitlements.isError ? "premium" : null;
}

/**
 * The personal workspace's sections that need Premium (decision of 2026-12-09): the
 * headband's, from the protocols it runs to the brain landscape it draws. Free and Pro
 * train without a headband: exercises, and for Pro their program and history.
 */
export const PREMIUM_SECTIONS = [
  "/protocols",
  "/media",
  "/recordings",
  "/landscape",
  "/neurofeedback",
  "/neurometrics",
] as const;

/** Whether `pathname` is one of the Premium sections or below one. */
export function isPremiumPath(pathname: string): boolean {
  return PREMIUM_SECTIONS.some(
    (href) => pathname === href || pathname.startsWith(`${href}/`)
  );
}

/**
 * Whether an error is the backend refusing a surface the caller's tier does not open
 * (403 `tier_required`), so a page can offer the upgrade instead of an error.
 */
export function isTierRequired(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 403 &&
    error.error.code === "tier_required"
  );
}

/** The grant that ends last among those in force (the one worth naming), if any ends. */
export function endingGrant(grants: Grant[]): Grant | null {
  const ending = grants.filter((g) => g.ends_at !== null);
  if (ending.length === 0 || ending.length < grants.length) return null;
  return ending.reduce((a, b) => (a.ends_at! > b.ends_at! ? a : b));
}
