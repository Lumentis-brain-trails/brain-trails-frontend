/**
 * What the clinic sees, item by item, in plain words (plan V6, sprint 4). The keys are
 * the backend's; whoever shows this list to be agreed to checks `unknownSees` first, so
 * nobody agrees to something the page did not say. The lines are always in the same
 * order, whatever order the backend sends them in.
 */
import { useTranslations } from "next-intl";
import { Ticks } from "@/components/glass";
import { SEES } from "@/lib/clinic";

export function SeesList({ sees }: { sees: readonly string[] }) {
  const t = useTranslations("app.sees");
  return (
    <Ticks
      items={SEES.filter((key) => sees.includes(key)).map((key) => t(key))}
    />
  );
}
