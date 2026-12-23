import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Backdrop, GlassRoot } from "@/components/glass";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { Logo } from "@/components/Logo";
import { BRAND } from "@/components/ui";

/**
 * The way in stands on the same landscape as the app it leads to (rebuilt 2026-12-23,
 * board *Web-Accedi*): the sky, the hills and the trail, the name on the sky, the forms
 * on a pane of glass (`AuthPanel`). The glass skin carries the tokens of `globals.css`,
 * so every primitive inside reads as it does in the app, by day and by evening.
 */
export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = await getTranslations("public.footer");
  return (
    <GlassRoot className="relative isolate flex min-h-[100svh] flex-col text-ink">
      {/* no trail here: forms and help lines stand on the hills, dots would cross them */}
      <Backdrop
        fixed
        horizon={330}
        sun={{ x: 0.82, y: 0.5, r: 70 }}
        trail={false}
      />
      <header className="g-on-sky flex h-20 w-full items-center justify-between px-6 md:px-10">
        <Link href="/" className="g-heading flex items-center gap-2.5">
          <Logo size={44} />
          {BRAND}
        </Link>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
      <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4 pt-6 pb-5 text-[14px] font-semibold text-(--g-ink)">
        <span>{t("nonClinical")}</span>
        <span aria-hidden>·</span>
        <Link href="/privacy" className="underline underline-offset-4">
          {t("privacy")}
        </Link>
        <span aria-hidden>·</span>
        <LanguageSwitch variant="links" />
      </footer>
    </GlassRoot>
  );
}
