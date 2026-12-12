/**
 * The caller's tier (backend V5-0004): Free, Pro or Premium, and where it comes from.
 *
 * Tiers are a second axis beside roles: they decide what a person sees of their *own*
 * data, never what a carer sees of a patient's. The backend answers `GET
 * /me/entitlements` with the tier in force now, the grants behind it and whether the
 * one-time 30-day Pro trial is still available. With the `entitlements` flag off the
 * backend reports everyone as Premium, so the UI never hides anything it should not.
 */
import { useQuery } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";

export type Tier = "free" | "pro" | "premium";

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
