/**
 * The places of an account (plan V6, guide 02 §3): never more than five, and one that
 * does not exist for somebody is absent, not greyed.
 *
 * Today, the games and Me are everybody's; the path and how it is going come with a
 * program, a clinic's or Pro's. A clinic's patient has the same places as Pro: "nothing
 * else differs". The clinic's messages are reached from Today and from Me.
 */
import type { GlassIconName } from "@/components/glass";
import { type Tier, atLeast } from "@/lib/entitlements";
import type { Surface } from "@/lib/surface";

export type PlaceKey = "today" | "path" | "games" | "progress" | "me" | "home";

export interface PlaceDef {
  key: PlaceKey;
  href: string;
  icon: GlassIconName;
  /** Every address that belongs to it, its own first. */
  roots: string[];
}

const PLACES: Record<PlaceKey, PlaceDef> = {
  today: { key: "today", href: "/today", icon: "today", roots: ["/today"] },
  path: { key: "path", href: "/path", icon: "path", roots: ["/path"] },
  games: {
    key: "games",
    href: "/exercises",
    icon: "games",
    roots: ["/exercises"],
  },
  progress: {
    key: "progress",
    href: "/progress",
    icon: "progress",
    roots: ["/progress"],
  },
  me: {
    key: "me",
    href: "/account",
    icon: "me",
    roots: ["/account", "/messages", "/island"],
  },
  // the plain app's own, for a page of games opened from the rail
  home: { key: "home", href: "/home", icon: "back", roots: ["/home"] },
};

export function placesFor({
  surface,
  tier,
  program,
  exercises,
}: {
  surface: Surface;
  /** The person's own tier; null where tiers are off. */
  tier: Tier | null;
  /** Whether a carer or the plan gives them a program, ready or being prepared. */
  program: boolean;
  /** The games are open here (flag `exercises`). */
  exercises: boolean;
}): PlaceDef[] {
  if (surface === "classic") return [PLACES.home, PLACES.games];
  const path = program || (tier !== null && atLeast(tier, "pro"));
  return [
    PLACES.today,
    ...(path ? [PLACES.path] : []),
    ...(exercises ? [PLACES.games] : []),
    ...(path ? [PLACES.progress] : []),
    PLACES.me,
  ];
}

/** Whether an address belongs to a place. */
export function isPlace(place: PlaceDef, pathname: string): boolean {
  return place.roots.some(
    (root) => pathname === root || pathname.startsWith(`${root}/`)
  );
}
