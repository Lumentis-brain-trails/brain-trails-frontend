"use client";

/**
 * The client shell (backend V4-0006, sprint T3): what someone's patient or participant
 * sees, and all of it - their sessions, Play, their account. No rail, no catalog, no
 * library, no recordings: the account cannot read them, and the shell does not pretend.
 *
 * A thin bar with the brand, the two places, the language and sign out; the page below
 * at reading width. A person who also has the app (a private user who is a clinic's
 * patient, V4 question A8) gets a way back to it.
 */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { useFocusModeOn } from "@/lib/focus";
import { useSignOut } from "@/lib/signOut";
import type { UserInfo } from "@/lib/types";
import { type ConsentData } from "@/components/account/PrivacyCard";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { Logo } from "@/components/Logo";
import { PolicyUpdateGate } from "@/components/PolicyUpdateGate";
import { BRAND, cn } from "@/components/ui";

export function ClientShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("my.nav");
  const pathname = usePathname();
  const signOut = useSignOut();
  const focused = useFocusModeOn();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<UserInfo>("auth/me"),
    staleTime: 60_000,
    retry: false,
  });
  // As in the app (V3-0011): a person who has not agreed to the note as published now
  // records nothing more until they read it and agree. Fails open, like the app's gate.
  const consent = useQuery({
    queryKey: ["me-consent"],
    queryFn: () => api.get<ConsentData>("auth/me/consent"),
    staleTime: 60_000,
    retry: false,
  });
  const stale =
    consent.data !== undefined &&
    consent.data.core_version !== consent.data.current_version;
  const link = (href: string, label: string) => (
    <Link
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      className={cn(
        "pressable rounded-full px-3 py-1.5 text-[14px] font-medium",
        pathname === href ? "bg-ink text-canvas" : "text-ink-2 hover:text-ink"
      )}
    >
      {label}
    </Link>
  );
  if (stale && consent.data) return <PolicyUpdateGate consent={consent.data} />;
  return (
    <div className="flex min-h-screen flex-col">
      {/* `app-topbar` / `app-main`: in focus mode the bar steps aside and its room goes
          with it, so a run has the black stage alone (globals.css); `inert` also takes
          it away from the keyboard and from a screen reader */}
      <header
        inert={focused}
        className="app-topbar material-glass fixed inset-x-0 top-0 z-40 border-b border-hairline"
      >
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
          <Link
            href="/my"
            className="type-heading mr-2 flex items-center gap-2 text-[17px]"
          >
            <Logo size={30} />
            <span className="hidden sm:inline">{BRAND}</span>
          </Link>
          <nav className="flex items-center gap-1">
            {link("/my", t("home"))}
            {link("/my/account", t("account"))}
            {me.data?.shell === "app" && link("/home", t("app"))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch account />
            <button
              type="button"
              className="pressable rounded-full px-3 py-1.5 text-[14px] text-ink-2 hover:text-ink"
              onClick={() => void signOut()}
            >
              {t("signOut")}
            </button>
          </div>
        </div>
      </header>
      <div className="app-main flex-1 pt-14">{children}</div>
    </div>
  );
}
