"use client";

/**
 * Whom to call when something does not work (plan V6, sprint 9): the phone number and
 * the address this deployment gives in `GET /config`. Nothing at all when it gives none.
 *
 * The number is large and is a link that dials: it is read by somebody who is stuck.
 */
import { useTranslations } from "next-intl";
import { Panel } from "@/components/glass";
import { cn } from "@/components/ui";
import { useAppConfig } from "@/lib/features";

/** The contacts, or null when this deployment has none. */
export function useSupport(): { phone?: string; email?: string } | null {
  const config = useAppConfig().data;
  const phone = config?.support_phone?.trim() || undefined;
  const email = config?.support_email?.trim() || undefined;
  return phone || email ? { phone, email } : null;
}

/** `glass` under Me; `plain` wherever the page has its own tokens. */
export function SupportContacts({
  look = "plain",
  className,
}: {
  look?: "plain" | "glass";
  className?: string;
}) {
  const t = useTranslations("support");
  const support = useSupport();
  if (!support) return null;
  const inside = (
    <>
      <h2 className={look === "glass" ? "g-heading m-0" : "type-subhead"}>
        {t("title")}
      </h2>
      {support.phone && (
        <a
          href={`tel:${support.phone.replace(/[^\d+]/g, "")}`}
          className="flex min-h-14 w-fit items-center text-[1.6em] leading-tight font-bold underline decoration-2 underline-offset-4"
        >
          <span className="sr-only">{t("call")} </span>
          {support.phone}
        </a>
      )}
      {support.email && (
        <a
          href={`mailto:${support.email}`}
          className="flex min-h-11 w-fit max-w-full items-center font-semibold break-all underline underline-offset-4"
        >
          <span className="sr-only">{t("write")} </span>
          {support.email}
        </a>
      )}
    </>
  );
  return look === "glass" ? (
    <Panel as="section" tone="strong" className={className}>
      {inside}
    </Panel>
  ) : (
    <section className={cn("text-ink", className)}>{inside}</section>
  );
}
