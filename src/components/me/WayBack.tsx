"use client";

/**
 * The way back: where the person came from, as in the phone app; `href` for whoever
 * arrived straight here, by a link of their own, and has nothing of the app behind them.
 */
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { BackPill, BigButton } from "@/components/glass";
import { hasInAppHistory } from "@/lib/appHistory";

/** Goes back where the person came from; to `href` when that is not a page of ours. */
export function useWayBack(href: string): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (hasInAppHistory()) router.back();
    else router.push(href);
  }, [href, router]);
}

export function WayBack({
  href,
  home,
}: {
  href: string;
  /** Off where there is no Today yet: nobody is signed in. */
  home?: boolean;
}) {
  return <BackPill onClick={useWayBack(href)} home={home} />;
}

/** "Done", "Close", "Back to Today": the large button that ends what was opened. */
export function BackButton({
  href,
  kind,
  children,
}: {
  href: string;
  kind?: "main" | "quiet";
  children: React.ReactNode;
}) {
  return (
    <BigButton kind={kind} onClick={useWayBack(href)}>
      {children}
    </BigButton>
  );
}
