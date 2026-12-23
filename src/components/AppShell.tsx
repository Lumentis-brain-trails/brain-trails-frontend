"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import {
  type LandscapeStatus,
  isRedrawn,
  readSeenEpoch,
  subscribeSeenEpoch,
} from "@/lib/landscapeStatus";
import { useOwnTier } from "@/lib/entitlements";
import { useFeature } from "@/lib/features";
import { useFocusModeOn } from "@/lib/focus";
import { useMe } from "@/lib/me";
import { useTrainingScreens } from "@/lib/programs";
import { SECURITY_PATH, mfaRedirect } from "@/lib/mfa";
import { heldRedirect, taughtSchools } from "@/lib/schools";
import { ClassGameCall } from "@/components/classgame/ClassGameCall";
import { useSignOut } from "@/lib/signOut";
import { detour, frameOf, useSurface } from "@/lib/surface";
import { setTheme, useTheme } from "@/lib/theme";
import {
  useCurrentWorkspace,
  useEdition,
  useReloadOnWorkspaceChange,
  useSelectedWorkspaceId,
  useWorkspaces,
} from "@/lib/workspace";
import { Logo } from "@/components/Logo";
import { BRAND, cn, Icon, type IconName } from "@/components/ui";
import { type ConsentData } from "@/components/account/PrivacyCard";
import { PolicyUpdateGate } from "@/components/PolicyUpdateGate";
import { ClinicShell } from "@/components/clinic/ClinicShell";
import { GlassShell } from "@/components/shell/GlassShell";
import { switchTo } from "@/components/shell/OrgSwitch";
import {
  type Section,
  isCurrentSection,
  sectionsFor,
} from "@/components/shell/sections";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";

/**
 * The signed-in chrome: a rail of icons on the left that opens into labels on
 * hover or keyboard focus, drawn over the page so nothing underneath moves (the
 * motion lives in globals.css, `.app-sidebar`). Below `md` the rail becomes a
 * drawer behind a slim top bar. The person who trains has another frame, the glass and
 * its places (`GlassShell`), and a clinic has a labelled column (`ClinicShell`);
 * `lib/surface.ts` says who gets which, and where an address of the other one leads.
 *
 * The rail also holds the appearance switch and the account, so the page itself
 * carries no chrome at all; focus mode (`useFocusMode`) slides it away.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations("shell");
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  useReloadOnWorkspaceChange();

  // Whether this account still agrees to the note as published (V3-0011). Deliberately
  // fails open: while this is loading, or if the call fails, the app renders as usual.
  // A gate that closes on a network blip locks people out of their own data, which is a
  // worse privacy outcome than asking them again one session later.
  const consent = useQuery({
    queryKey: ["me-consent"],
    queryFn: () => api.get<ConsentData>("auth/me/consent"),
    staleTime: 60_000,
    retry: false,
  });
  const stale =
    consent.data !== undefined &&
    consent.data.core_version !== consent.data.current_version;

  const router = useRouter();
  const me = useMe();
  const surface = useSurface();

  // A school student's account waiting for the teacher, refused, or owing its own
  // consent at 18 (backend V4-0012): the API refuses everything else, so the shell shows
  // the one page that works instead of a screen of errors.
  // it stays so for as long as that page is open: the frame changing under it would
  // start it again, and the spare codes it is showing exist only there
  const mfa = me.data?.mfa;
  const [owesFactor, setOwesFactor] = useState(false);
  if (mfa === "required" && !owesFactor) setOwesFactor(true);
  if (owesFactor && mfa && mfa !== "required" && pathname !== SECURITY_PATH)
    setOwesFactor(false);
  const held =
    heldRedirect(me.data?.hold, pathname) ??
    // whoever can open other people's data and owes a second factor: that page alone
    mfaRedirect(mfa, pathname);
  // Somebody's patient has the training pages and no other: the API would refuse the
  // rest. And each surface has its own first page.
  const elsewhere =
    held ??
    (owesFactor
      ? null
      : detour(pathname, surface, me.data?.shell === "client"));
  useEffect(() => {
    if (elsewhere) router.replace(elsewhere);
  }, [elsewhere, router]);

  // Following a link inside the drawer closes it: the state resets when the path
  // it was opened on is no longer the current one.
  if (open && openedAt !== pathname) setOpen(false);
  // In focus mode the chrome is off screen (globals.css); `inert` also takes it away
  // from the keyboard and from a screen reader, which sliding alone does not.
  const focused = useFocusModeOn();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // the clinic's own frame (plan V6, sprint 5); while a saved choice of workspace is still
  // being looked up nothing is drawn, so the rail never flashes by on the way to it
  const workspace = useCurrentWorkspace();
  const chosen = useSelectedWorkspaceId() !== null;
  const workspacesFailed = useWorkspaces().isError;

  if (elsewhere) return null;
  if (stale && consent.data) return <PolicyUpdateGate consent={consent.data} />;

  if (owesFactor) return children;
  const frame = frameOf(pathname, surface);
  if (frame === null) return null;
  if (frame === "bare") return children;
  if (frame === "glass")
    return (
      <>
        <GlassShell surface={surface}>{children}</GlassShell>
        <ClassGameCall />
      </>
    );
  if (workspace?.kind === "practice")
    return (
      <>
        <ClinicShell workspace={workspace}>{children}</ClinicShell>
        <ClassGameCall />
      </>
    );
  if (workspace === undefined && chosen && !workspacesFailed) return null;

  return (
    <>
      <header
        inert={focused}
        className="app-topbar material-glass fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-hairline px-4 md:hidden"
      >
        <button
          type="button"
          aria-label={t("openNavigation")}
          aria-expanded={open}
          onClick={() => {
            setOpenedAt(pathname);
            setOpen(true);
          }}
          className="pressable -ml-1 flex h-10 w-10 items-center justify-center rounded-xl text-ink-2 hover:bg-accent-soft hover:text-ink"
        >
          <Icon name="menu" className="h-5 w-5" />
        </button>
        <Link
          href="/home"
          className="type-heading flex items-center gap-2 text-[17px]"
        >
          {BRAND}
        </Link>
        <span className="w-10" aria-hidden />
      </header>

      {open && (
        <button
          type="button"
          aria-label={t("closeNavigation")}
          onClick={() => setOpen(false)}
          className="enter-fade fixed inset-0 z-40 bg-(--scrim) md:hidden"
        />
      )}

      <Sidebar pathname={pathname} open={open} inert={focused} />

      <div className="app-main flex min-h-screen flex-col pt-14 md:pt-0 md:pl-16">
        {children}
      </div>
      <ClassGameCall />
    </>
  );
}

/**
 * Whether the Brain Landscape was redrawn since this browser last showed it. Asked once
 * per page load and kept for a while, never polled: the status is a database read, and
 * the dev and prod databases must be left to sleep (backend decision 0014).
 */
function useLandscapeRedrawn(): boolean {
  const status = useQuery({
    queryKey: ["landscape-status"],
    queryFn: () => api.get<LandscapeStatus>("landscape/status"),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const seen = useSyncExternalStore(
    subscribeSeenEpoch,
    readSeenEpoch,
    () => null
  );
  return isRedrawn(status.data, seen);
}

function Sidebar({
  pathname,
  open,
  inert,
}: {
  pathname: string;
  open: boolean;
  /** Focus mode: out of reach of the keyboard and of a reader, not only of the eye. */
  inert: boolean;
}) {
  const signOut = useSignOut();
  const theme = useTheme();
  const t = useTranslations("shell");
  const tLandscape = useTranslations("landscape");
  const redrawn = useLandscapeRedrawn();
  const multi = useFeature("workspaces_multi");
  const edition = useEdition();
  const me = useMe();
  const schoolsFlag = useFeature("schools");
  const workspaces = useWorkspaces();
  const teaches = schoolsFlag && taughtSchools(workspaces.data).length > 0;
  const nfFlag = useFeature("neurofeedback");
  const liveFlag = useFeature("live");
  const neurofeedback = nfFlag && liveFlag;
  const exercises = useTrainingScreens() === true;
  const tier = useOwnTier();
  // a carer's own training, when they have one: the glass side of the same account
  const own =
    (exercises || me.data?.is_client === true) && edition !== "personal"
      ? workspaces.data?.find((w) => w.kind === "personal")
      : undefined;
  const home = useSurface() === "glass" ? "/today" : "/home";
  const secondary: Section[] = [
    // a teacher's school: the class code and the students (backend V4-0012)
    ...(teaches
      ? [{ href: "/school", key: "school", icon: "people" } as const]
      : []),
    // short interactive lessons for a class (Encoding first)
    { href: "/learning", key: "learning", icon: "learn" },
    { href: "/account", key: "account", icon: "person" },
    ...(me.data?.role === "admin"
      ? [{ href: "/admin", key: "admin", icon: "shield" } as const]
      : []),
  ];
  const next = theme === "dark" ? "light" : "dark";

  return (
    <aside
      aria-label={t("sections")}
      data-open={open}
      inert={inert}
      className={cn(
        "app-sidebar fixed inset-y-0 left-0 z-50 isolate flex w-16 flex-col items-center gap-1 py-3",
        open ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}
    >
      <Link
        href={home}
        className="pressable relative mb-4 flex h-10 w-10 items-center justify-center rounded-xl text-ink"
      >
        <Logo size={38} />
        <span className="reveal type-heading absolute left-12 text-[18px] whitespace-nowrap">
          {BRAND}
        </span>
      </Link>

      {multi && <WorkspaceSwitcher />}

      <nav className="flex flex-col items-center gap-1">
        {sectionsFor(multi ? edition : "personal", {
          neurofeedback,
          exercises,
          tier,
        }).map((s) => (
          <RailLink
            key={s.href}
            section={s.key === "home" ? { ...s, href: home } : s}
            label={t(`nav.${s.key}`)}
            current={isCurrentSection(pathname, s.href)}
            mark={
              s.href === "/landscape" && redrawn
                ? tLandscape("sidebarRedrawn")
                : null
            }
          />
        ))}
      </nav>

      <div className="my-2 h-px w-8 bg-hairline" aria-hidden />

      <nav aria-label={t("you")} className="flex flex-col items-center gap-1">
        {own && (
          <RailButton
            icon="flag"
            label={t("ownTraining")}
            onClick={() => switchTo(own, "/today")}
          />
        )}
        {secondary.map((s) => (
          <RailLink
            key={s.href}
            section={s}
            label={t(`nav.${s.key}`)}
            current={isCurrentSection(pathname, s.href)}
          />
        ))}
      </nav>

      <div className="mt-auto flex flex-col items-center gap-1">
        <RailButton
          icon={theme === "dark" ? "sun" : "moon"}
          label={theme === "dark" ? t("lightAppearance") : t("darkAppearance")}
          onClick={() => setTheme(next)}
        />
        <RailButton
          icon="signout"
          label={t("signOut")}
          onClick={() => void signOut()}
        />
        {me.data && (
          <div className="relative mt-2 flex h-10 w-10 items-center justify-center">
            <span
              aria-hidden
              className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline-strong bg-surface-2 text-[13px] font-semibold text-ink uppercase"
            >
              {me.data.email.charAt(0)}
            </span>
            <span className="reveal type-caption absolute left-12 max-w-[168px] truncate text-ink-3">
              {me.data.email}
            </span>
          </div>
        )}
      </div>
    </aside>
  );
}

const ITEM =
  "pressable group/item relative flex h-10 w-10 items-center justify-center rounded-xl";
const LABEL =
  "reveal absolute left-12 text-[14px] font-medium whitespace-nowrap";

function RailLink({
  section,
  label,
  current,
  mark = null,
}: {
  section: Section;
  /** The section's name in the reader's language. */
  label: string;
  current: boolean;
  /** Something new behind the link: a dot on the icon, the words after the label. */
  mark?: string | null;
}) {
  return (
    <Link
      href={section.href}
      aria-current={current ? "page" : undefined}
      aria-label={mark ? `${label} · ${mark}` : undefined}
      className={cn(
        ITEM,
        current
          ? "bg-ink text-canvas"
          : "text-ink-2 hover:bg-accent-soft hover:text-ink"
      )}
    >
      <Icon name={section.icon} className="h-5 w-5" />
      {mark && (
        <span
          aria-hidden
          className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-canvas"
        />
      )}
      <span
        className={cn(
          LABEL,
          current ? "text-ink" : "text-ink-2 group-hover/item:text-ink"
        )}
      >
        {label}
        {mark && (
          <span
            aria-hidden
            className="ml-2 text-[12px] font-normal text-accent"
          >
            {mark}
          </span>
        )}
      </span>
    </Link>
  );
}

function RailButton({
  icon,
  label,
  onClick,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(ITEM, "text-ink-2 hover:bg-accent-soft hover:text-ink")}
    >
      <Icon name={icon} className="h-5 w-5" />
      <span className={cn(LABEL, "text-ink-2 group-hover/item:text-ink")}>
        {label}
      </span>
    </button>
  );
}
