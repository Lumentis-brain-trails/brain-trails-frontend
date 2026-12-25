"use client";

/**
 * Whom to call when something does not work (plan V6, sprint 9): the phone number and
 * the address this deployment gives in `GET /config`. Nothing at all when it gives none.
 *
 * The number is large and is a link that dials: it is read by somebody who is stuck.
 */
import { useTranslations } from "next-intl";
import { GlassIcon, Rows } from "@/components/glass";
import { cn } from "@/components/ui";
import { useAppConfig } from "@/lib/features";

/** The contacts, or null when this deployment has none. */
export function useSupport(): { phone?: string; email?: string } | null {
  const config = useAppConfig().data;
  const phone = config?.support_phone?.trim() || undefined;
  const email = config?.support_email?.trim() || undefined;
  return phone || email ? { phone, email } : null;
}

const dial = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/**
 * `glass` under Me; `plain` wherever the page has its own tokens; `column` in the
 * clinic's side column, where it is always in view and so can be small.
 */
export function SupportContacts({
  look = "plain",
  className,
}: {
  look?: "plain" | "glass" | "column";
  className?: string;
}) {
  const t = useTranslations("support");
  const support = useSupport();
  if (!support) return null;
  if (look === "column")
    return (
      <section className={className}>
        <h2 className="text-ink-3">{t("title")}</h2>
        {support.phone && (
          <a
            href={dial(support.phone)}
            className="flex min-h-8 w-fit items-center text-[16px] font-semibold text-ink hover:underline"
          >
            <span className="sr-only">{t("call")} </span>
            {support.phone}
          </a>
        )}
        {support.email && (
          <a
            href={`mailto:${support.email}`}
            className="flex min-h-8 w-fit max-w-full items-center break-all text-ink-2 underline underline-offset-2"
          >
            <span className="sr-only">{t("write")} </span>
            {support.email}
          </a>
        )}
      </section>
    );
  if (look === "glass")
    // rows, as the rest of the page: each says what it does and to whom
    return (
      <Rows label={t("title")} heading>
        {support.phone && (
          <a href={dial(support.phone)} className="g-row pressable">
            <b className="min-w-0 flex-1">{`${t("call")} ${support.phone}`}</b>
            <GlassIcon name="next" size={20} stroke={2.6} />
          </a>
        )}
        {support.email && (
          <a href={`mailto:${support.email}`} className="g-row pressable">
            <b className="min-w-0 flex-1 break-words">
              {`${t("write")} ${support.email}`}
            </b>
            <GlassIcon name="next" size={20} stroke={2.6} />
          </a>
        )}
      </Rows>
    );
  return (
    <section className={cn("text-ink", className)}>
      <h2 className="type-subhead">{t("title")}</h2>
      {support.phone && (
        <a
          href={dial(support.phone)}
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
    </section>
  );
}
