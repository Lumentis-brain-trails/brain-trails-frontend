"use client";

/**
 * The desk: the frame of whoever works (rebuilt 2026-12-23 on the design's clinic boards).
 * A warm, light page with one quiet column: the mark and the clinic's name, the clinic's
 * three sections in words, the admin's pages for an admin, and at the foot whom to call
 * and who is signed in. Dense on purpose: carers read numbers here, many times a day.
 *
 * A clinic's pages, the admin's, and the page that asks for a clinic all stand on it; the
 * column lists a clinic's sections only while the account is working in one. The area is
 * always light and prints without the column (`[data-skin="clinic"]` in `glass.css`).
 * Below `md` the column becomes a drawer behind a slim bar.
 */
import "@/app/glass.css";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { switchTo, useSeats } from "@/components/shell/OrgSwitch";
import {
  ADMIN_SECTIONS,
  CLINIC_SECTIONS,
  type Section,
  isCurrentSection,
} from "@/components/shell/sections";
import { SupportContacts } from "@/components/SupportContacts";
import { BRAND, cn, Icon } from "@/components/ui";
import { useAppConfig } from "@/lib/features";
import { useFocusModeOn } from "@/lib/focus";
import { useMe } from "@/lib/me";
import { useSignOut } from "@/lib/signOut";
import { FIRST } from "@/lib/surface";
import { usePinnedTheme } from "@/lib/theme";
import { type Workspace, useWorkspaces } from "@/lib/workspace";

export function DeskShell({
  clinic,
  children,
}: {
  /** The clinic the account is working in; absent for an admin's or a person's visit. */
  clinic?: Workspace;
  children: React.ReactNode;
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const focused = useFocusModeOn();
  // the drawer belongs to the page it was opened on: following a link closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  usePinnedTheme("light");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div data-skin="clinic" className="min-h-screen">
      <header
        inert={focused}
        className="c-bar sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-hairline bg-canvas px-3 md:hidden"
      >
        <button
          type="button"
          aria-label={t("openNavigation")}
          aria-expanded={open}
          onClick={() => setOpenOn(pathname)}
          className="pressable flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink-2 hover:bg-surface-2"
        >
          <Icon name="menu" className="h-5 w-5" />
        </button>
        <Logo size={26} />
        <span className="min-w-0 truncate font-semibold">
          {clinic?.name ?? BRAND}
        </span>
      </header>
      {open && (
        <button
          type="button"
          aria-label={t("closeNavigation")}
          onClick={() => setOpenOn(null)}
          className="c-bar fixed inset-0 z-40 bg-(--scrim) md:hidden"
        />
      )}
      <Column clinic={clinic} open={open} inert={focused} />
      <div className="c-main md:pl-[228px]">{children}</div>
    </div>
  );
}

function Column({
  clinic,
  open,
  inert,
}: {
  clinic?: Workspace;
  open: boolean;
  inert: boolean;
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const signOut = useSignOut();
  const me = useMe();
  const tSwitch = useTranslations("app.switch");
  // the other clinics this account works in: one line each leads there
  const others = useSeats().filter((w) => w.id !== clinic?.id);
  const workspaces = useWorkspaces().data;
  const own = Array.isArray(workspaces)
    ? workspaces.find((w) => w.kind === "personal")
    : undefined;
  const admin = me.data?.role === "admin";
  const features = useAppConfig().data?.features;
  // the admin's pages open out while one of them is on screen; elsewhere one line leads in
  const adminSections = !admin
    ? []
    : pathname === "/admin" || pathname.startsWith("/admin/")
      ? ADMIN_SECTIONS.filter((s) => !s.feature || features?.[s.feature])
      : ADMIN_SECTIONS.slice(0, 1);
  const front = clinic ? FIRST.clinic : FIRST.glass;
  return (
    <aside
      aria-label={t("sections")}
      inert={inert}
      className={cn(
        "c-side fixed inset-y-0 left-0 z-50 flex w-[228px] flex-col gap-4 overflow-y-auto border-r border-hairline bg-canvas px-3 py-5",
        // out of the way, and out of the keyboard's reach, until it is opened
        !open && "max-md:invisible max-md:-translate-x-full"
      )}
    >
      <div className="flex items-start gap-2.5 px-1">
        <Link href={front} aria-label={BRAND} className="shrink-0">
          <Logo size={38} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-5 font-bold text-ink">{BRAND}</p>
          <p className="truncate text-[14px] leading-5 text-ink-2">
            {clinic?.name ?? (admin ? t("nav.admin") : "")}
          </p>
        </div>
      </div>

      {clinic && (
        <nav className="flex flex-col gap-1">
          {CLINIC_SECTIONS.map((s) => (
            <Entry
              key={s.href}
              section={s}
              current={isCurrentSection(pathname, s.href, CLINIC_SECTIONS)}
            />
          ))}
        </nav>
      )}
      {adminSections.length > 0 && (
        <nav
          aria-label={t("nav.admin")}
          className={cn(
            "flex flex-col gap-1",
            clinic && "border-t border-hairline pt-3"
          )}
        >
          {adminSections.map((s) => (
            <Entry
              key={s.href}
              section={s}
              current={isCurrentSection(pathname, s.href, adminSections)}
            />
          ))}
        </nav>
      )}
      <nav
        aria-label={t("you")}
        className="flex flex-col gap-1 border-t border-hairline pt-3"
      >
        <Entry
          section={{ href: "/account", key: "account", icon: "shield" }}
          current={isCurrentSection(pathname, "/account")}
        />
        {others.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => switchTo(w)}
            className={ENTRY}
          >
            <Icon name="people" />
            {tSwitch("work", { name: w.name })}
          </button>
        ))}
        {own &&
          (clinic ? (
            <button
              type="button"
              onClick={() => switchTo(own)}
              className={ENTRY}
            >
              <Icon name="flag" />
              {t("ownTraining")}
            </button>
          ) : (
            <Link href={FIRST.glass} className={ENTRY}>
              <Icon name="flag" />
              {t("ownTraining")}
            </Link>
          ))}
      </nav>

      <div className="mt-auto space-y-3 border-t border-hairline pt-3 text-[13px]">
        <SupportContacts look="column" className="px-2" />
        {me.data && (
          <p className="truncate px-2 text-ink-3" title={me.data.email}>
            {me.data.email}
          </p>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className={cn(ENTRY, "w-full")}
        >
          <Icon name="signout" />
          {t("signOut")}
        </button>
      </div>
    </aside>
  );
}

const ENTRY =
  "pressable flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-left text-[15px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink";

function Entry({ section, current }: { section: Section; current: boolean }) {
  const t = useTranslations("shell.nav");
  return (
    <Link
      href={section.href}
      aria-current={current ? "page" : undefined}
      className={cn(ENTRY, current && "bg-surface-2 font-semibold text-ink")}
    >
      <Icon name={section.icon} />
      {t(section.key)}
    </Link>
  );
}
