"use client";

/**
 * The Premium sections of the personal workspace, below Premium (decision of
 * 2026-12-09): Protocols, My media, Recordings, the Brain Landscape and the rest of the
 * headband's pages (`PREMIUM_SECTIONS`) are Premium's. A Free or Pro person who types
 * one of their addresses gets a calm card saying so, with the way back home, instead
 * of a silent redirect or a screen of errors.
 *
 * Two signals close a page: the tier, once known (`useOwnTier`), and the backend
 * refusing any of the page's calls with 403 `tier_required`, which covers a tier that
 * changed since it was asked. An organisation's workspace is never gated here: a
 * carer sees what their seat allows, whatever their own tier. While the tier or the
 * workspace is still being asked the page renders as usual (the backend stays the
 * guard), so nobody waits on a check that can only fail open.
 */
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Card, buttonClass } from "@/components/ui";
import { isPremiumPath, isTierRequired, useOwnTier } from "@/lib/entitlements";
import { useCurrentWorkspace } from "@/lib/workspace";

export function PremiumGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tier = useOwnTier();
  const personal = useCurrentWorkspace()?.kind === "personal";
  const gated = personal && isPremiumPath(pathname);
  const refusedAt = useTierRefusal(gated ? pathname : null);
  const closed =
    gated && ((tier !== null && tier !== "premium") || refusedAt === pathname);
  return closed ? <PremiumRequired /> : <>{children}</>;
}

/**
 * The path on which a call was last refused with `tier_required`, watched only while
 * `pathname` is a gated one (null otherwise). Queries and mutations both count: a
 * page may fail on a list it reads or on the session it starts.
 */
function useTierRefusal(pathname: string | null): string | null {
  const queryClient = useQueryClient();
  const [refusedAt, setRefusedAt] = useState<string | null>(null);
  const current = useRef(pathname);
  useEffect(() => {
    current.current = pathname;
  }, [pathname]);
  const watching = pathname !== null;
  useEffect(() => {
    if (!watching) return;
    const refuse = (error: unknown) => {
      if (current.current !== null && isTierRequired(error))
        setRefusedAt(current.current);
    };
    const queries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error")
        refuse(event.action.error);
    });
    const mutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error")
        refuse(event.action.error);
    });
    return () => {
      queries();
      mutations();
    };
  }, [queryClient, watching]);
  return refusedAt;
}

/** The card itself: what this is part of, and the way back home. */
export function PremiumRequired() {
  const t = useTranslations("plan.premiumOnly");
  const tErrors = useTranslations("errors");
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16 md:px-10">
      <Card className="flex flex-col gap-6 p-8">
        <div>
          <p className="type-eyebrow text-ink-3">{t("eyebrow")}</p>
          <h1 className="type-title mt-2 text-[28px]">{t("title")}</h1>
          <p className="mt-3 text-[18px] text-ink-2">{t("text")}</p>
          <p className="type-caption mt-3 text-ink-3">
            {tErrors("tier_required")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/today" className={buttonClass("primary", "lg")}>
            {t("home")}
          </Link>
          <Link href="/account" className={buttonClass("secondary", "lg")}>
            {t("plan")}
          </Link>
        </div>
      </Card>
    </main>
  );
}
