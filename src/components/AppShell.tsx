"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMe } from "@/lib/me";
import { SECURITY_PATH, mfaRedirect } from "@/lib/mfa";
import { heldRedirect } from "@/lib/schools";
import { deskFor, detour, frameOf, useSurface } from "@/lib/surface";
import {
  type Workspace,
  useCurrentWorkspace,
  useReloadOnWorkspaceChange,
} from "@/lib/workspace";
import { type ConsentData } from "@/components/account/PrivacyCard";
import { PolicyUpdateGate } from "@/components/PolicyUpdateGate";
import { DeskShell } from "@/components/shell/DeskShell";
import { GlassShell } from "@/components/shell/GlassShell";
import { enterHere, useSeats } from "@/components/shell/OrgSwitch";

/**
 * The signed-in app (rebuilt 2026-12-23): two rooms and nothing else. The person who
 * trains has the glass and its places (`GlassShell`); whoever works has the desk
 * (`DeskShell`), a clinic's column or the admin's. `lib/surface.ts` says who is in which
 * room and where an address of the other one leads; a session with the headband is
 * drawn bare. The rail of the first product, with its protocols, media and recordings,
 * is not mounted by anything (`lib/retired.ts`).
 *
 * Whoever holds a seat in a clinic starts at the desk (`pickCurrent`), and a page of the
 * desk asked for from their own room takes them to work (`deskFor`): the person's
 * welcome, which a first Today leads to, never stands between a carer and the clinic.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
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
  const client = me.data?.shell === "client";
  // A page of the desk, opened by somebody who works in a clinic and is in their own
  // room: the clinic, on that page. Decided once, when this tab first knows its room:
  // a room changed afterwards was changed by choice (the column's "My training"), and
  // that choice is already on its way to its own first page.
  const seats = useSeats();
  const [desk, setDesk] = useState<Workspace | null>();
  if (desk === undefined && surface !== null && !held && !owesFactor)
    setDesk(deskFor(pathname, surface, client, seats));
  useEffect(() => {
    if (desk) enterHere(desk);
  }, [desk]);
  // Each room has its own pages, and somebody's patient has the training pages only:
  // the API would refuse the rest.
  const elsewhere =
    held ??
    (owesFactor || desk
      ? null
      : detour(pathname, surface, client, me.data?.role));
  useEffect(() => {
    if (elsewhere) router.replace(elsewhere);
  }, [elsewhere, router]);

  const workspace = useCurrentWorkspace();

  if (elsewhere || desk) return null;
  if (stale && consent.data) return <PolicyUpdateGate consent={consent.data} />;

  if (owesFactor) return children;
  const frame = frameOf(pathname, surface);
  if (frame === "bare") return children;
  // nothing is drawn until it is known whose room this is: a carer never sees the
  // person's places flash by on the way to the clinic, nor the other way round
  if (frame === null || surface === null) return null;
  if (frame === "glass")
    return <GlassShell surface={surface}>{children}</GlassShell>;
  return (
    <DeskShell clinic={surface === "clinic" ? workspace : undefined}>
      {children}
    </DeskShell>
  );
}
