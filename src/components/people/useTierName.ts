import { useTranslations } from "next-intl";

/** A plan by its name; one this site does not know yet stays as the backend calls it. */
export function useTierName(): (tier: string) => string {
  const t = useTranslations("plan.tier");
  return (tier) => (t.has(tier as "pro") ? t(tier as "pro") : tier);
}
