"use client";

/**
 * The way back from a page that several others lead to: where the person came from, as
 * the phone app's; `href` for whoever arrived straight here, by a link of their own.
 */
import { useRouter } from "next/navigation";
import { BackPill } from "@/components/glass";
import { hasInAppHistory } from "@/lib/appHistory";

export function WayBack({ href }: { href: string }) {
  const router = useRouter();
  return (
    <BackPill
      onClick={() => (hasInAppHistory() ? router.back() : router.push(href))}
    />
  );
}
