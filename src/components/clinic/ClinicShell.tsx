"use client";

/**
 * The frame of a clinic (plan V6, sprint 5; guide 04): a white column with the mark and
 * the clinic's name, its sections in words, and at the foot whom to call and who is
 * signed in. Neutral, light and dense: carers read numbers here, many times a day.
 *
 * The area is always light and prints without the column (`[data-skin="clinic"]` in
 * `glass.css`). Below `md` the column becomes a drawer behind a slim bar.
 */
import "@/app/glass.css";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { GLASS_FONTS } from "@/components/glass/fonts";
import { Logo } from "@/components/Logo";
import { switchTo } from "@/components/shell/OrgSwitch";
import {
  type Section,
  isCurrentSection,
  sectionsFor,
} from "@/components/shell/sections";
import { SupportContacts } from "@/components/SupportContacts";
import { cn, Icon } from "@/components/ui";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import { useFeature } from "@/lib/features";
import { useFocusModeOn } from "@/lib/focus";
import { useMe } from "@/lib/me";
import { useTrainingScreens } from "@/lib/programs";
import { taughtSchools } from "@/lib/schools";
import { useSignOut } from "@/lib/signOut";
import { usePinnedTheme } from "@/lib/theme";
import { type Workspace, useWorkspaces } from "@/lib/workspace";

export function ClinicShell({
  workspace,
  children,
}: {
  workspace: Workspace;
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
    <div data-skin="clinic" className={cn(GLASS_FONTS, "min-h-screen")}>
      <header
        inert={focused}
        className="c-bar sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-hairline bg-surface px-3 md:hidden"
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
        <span className="min-w-0 truncate font-semibold">{workspace.name}</span>
      </header>
      {open && (
        <button
          type="button"
          aria-label={t("closeNavigation")}
          onClick={() => setOpenOn(null)}
          className="c-bar fixed inset-0 z-40 bg-(--scrim) md:hidden"
        />
      )}
      <Column workspace={workspace} open={open} inert={focused} />
      <div className="c-main md:pl-[228px]">{children}</div>
    </div>
  );
}

function Column({
  workspace,
  open,
  inert,
}: {
  workspace: Workspace;
  open: boolean;
  inert: boolean;
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const signOut = useSignOut();
  const me = useMe();
  const multi = useFeature("workspaces_multi");
  const schools = useFeature("schools");
  const workspaces = useWorkspaces().data;
  const training = useTrainingScreens() === true;
  const own =
    training || me.data?.is_client === true
      ? workspaces?.find((w) => w.kind === "personal")
      : undefined;
  const second: Section[] = [
    ...(schools && taughtSchools(workspaces).length > 0
      ? [{ href: "/school", key: "school", icon: "people" } as const]
      : []),
    { href: "/learning", key: "learning", icon: "learn" },
    { href: "/account", key: "account", icon: "shield" },
    ...(me.data?.role === "admin"
      ? [{ href: "/admin", key: "admin", icon: "lock" } as const]
      : []),
  ];
  return (
    <aside
      aria-label={t("sections")}
      inert={inert}
      className={cn(
        "c-side fixed inset-y-0 left-0 z-50 flex w-[228px] flex-col gap-4 overflow-y-auto border-r border-hairline bg-surface px-3 py-4",
        // out of the way, and out of the keyboard's reach, until it is opened
        !open && "max-md:invisible max-md:-translate-x-full"
      )}
    >
      <div className="flex items-start gap-2">
        <Link href="/home" aria-label={t("nav.home")} className="shrink-0 pt-1">
          <Logo size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          {multi ? (
            <WorkspaceSwitcher look="column" />
          ) : (
            <p className="px-2 py-2 font-semibold">{workspace.name}</p>
          )}
        </div>
      </div>

      <nav className="flex flex-col gap-0.5">
        {sectionsFor("therapy").map((s) => (
          <Entry
            key={s.href}
            section={s}
            current={isCurrentSection(pathname, s.href)}
          />
        ))}
      </nav>
      <nav
        aria-label={t("you")}
        className="flex flex-col gap-0.5 border-t border-hairline pt-3"
      >
        {second.map((s) => (
          <Entry
            key={s.href}
            section={s}
            current={isCurrentSection(pathname, s.href)}
          />
        ))}
        {own && (
          <button
            type="button"
            onClick={() => switchTo(own, "/today")}
            className={ENTRY}
          >
            <Icon name="flag" />
            {t("ownTraining")}
          </button>
        )}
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
  "pressable flex min-h-10 items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 text-left text-[15px] text-ink-2 hover:bg-surface-2 hover:text-ink";

function Entry({ section, current }: { section: Section; current: boolean }) {
  const t = useTranslations("shell.nav");
  return (
    <Link
      href={section.href}
      aria-current={current ? "page" : undefined}
      className={cn(ENTRY, current && "bg-accent-soft font-semibold text-ink")}
    >
      <Icon name={section.icon} />
      {t(section.key)}
    </Link>
  );
}
