/**
 * The workspaces the signed-in user belongs to, and the one they are working in
 * (backend V3-0001; organisations from V4 sprint T2, V4-0001 and V4-0006).
 *
 * Everything the backend stores belongs to a workspace; every list call names the one it
 * wants with `?workspace=`. An account has its personal workspace and, with
 * `workspaces_multi` on, the clinics and laboratories it holds a seat in. The switcher
 * chooses one; the choice is this browser's (localStorage). Where nothing usable was
 * chosen - a first sign-in, a seat given up, a request still pending - whoever holds a
 * seat in a clinic is at work there and everybody else is in their personal workspace
 * (`pickCurrent`), as is everything while the flag is off.
 *
 * **A tab keeps the workspace it loaded with.** The choice is read once per page load and
 * changed only by `selectWorkspace` in that tab. A switch in another tab reloads this one
 * (`useReloadOnWorkspaceChange`, mounted by the shell) instead of retargeting it in
 * place: a protocol being saved in one tab must never land in another tab's library.
 *
 * The **edition** is the kind of the current workspace: the shell, the navigation and
 * the words are chosen from it, never from a second set of pages.
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { type AppConfig, useAppConfig } from "@/lib/features";

export type Workspace = components["schemas"]["WorkspaceOut"];

/** The three faces of one product: today's private app, and the two V4 editions. */
export type Edition = "personal" | "therapy" | "research";

/** A seat in an organisation, highest first (backend `app.organisations.SEATS`). */
export type Seat = "owner" | "admin" | "member";
export const SEATS: readonly Seat[] = ["owner", "admin", "member"];

export const WORKSPACES_QUERY_KEY = ["workspaces"] as const;

/** localStorage key of the chosen workspace id. */
export const SELECTED_WORKSPACE_KEY = "bt-workspace";
const CHANGE_EVENT = "bt-workspace-change";

/** How often a pending request is asked about again while the app is open. */
export const PENDING_POLL_MS = 60_000;

/** Whether any of the caller's organisations still waits for an admin's decision. */
export function anyPending(workspaces: Workspace[] | undefined): boolean {
  return (
    Array.isArray(workspaces) && workspaces.some((w) => w.status === "pending")
  );
}

/**
 * The caller's workspaces, personal first; cached for five minutes. While a request
 * is pending the list is never fresh and is asked again every minute, so an approval
 * (made in the console or another tab) reaches the sidebar without a reload.
 */
export function useWorkspaces() {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEY,
    queryFn: () => api.get<Workspace[]>("workspaces"),
    staleTime: (query) => (anyPending(query.state.data) ? 0 : 5 * 60_000),
    refetchInterval: (query) =>
      anyPending(query.state.data) ? PENDING_POLL_MS : false,
  });
}

/**
 * Whether the caller can work in it: their personal workspace always; a clinic once it
 * is active and they hold a seat there (a request has no seat yet). A laboratory and a
 * school are not places of the app any more (rebuilt 2026-12-23, `lib/retired.ts`):
 * their data stays where it is and nothing here opens it.
 */
export function isUsable(workspace: Workspace): boolean {
  if (workspace.kind === "personal") return true;
  if (workspace.kind !== "practice") return false;
  return workspace.status === "active" && workspace.relations.length > 0;
}

/**
 * The workspace to work in: the one chosen in this browser, while it is still usable.
 *
 * Where nothing usable was chosen (a first sign-in, another account's choice left
 * behind, a seat given up), whoever holds a seat in a clinic is at work there, and
 * everybody else is in their personal workspace, which the API lists first. A carer's
 * first sign-in used to open their own training instead: the person's welcome and its
 * trial offer stood between them and the desk, and every page of the clinic led back to
 * it. Their own training is one choice away (the desk's column), and that choice is kept.
 *
 * `organisations: false` (the flag is off) is the personal workspace, whatever was
 * chosen and whatever seats the list holds.
 */
export function pickCurrent(
  workspaces: Workspace[] | undefined,
  selectedId: string | null,
  organisations = true
): Workspace | undefined {
  if (!Array.isArray(workspaces)) return undefined;
  const usable = workspaces.filter(isUsable);
  if (!organisations) return usable[0];
  return (
    usable.find((w) => w.id === selectedId) ??
    usable.find((w) => w.kind === "practice" && seatOf(w) !== null) ??
    usable[0]
  );
}

/** The edition a workspace kind mounts (V4-0006). */
export function editionOf(kind: string | undefined): Edition {
  if (kind === "practice") return "therapy";
  if (kind === "lab") return "research";
  return "personal";
}

/** The caller's seat in an organisation, or null outside one. */
export function seatOf(workspace: Workspace | undefined): Seat | null {
  if (!workspace) return null;
  return SEATS.find((s) => workspace.relations.includes(s)) ?? null;
}

/** Owners and admins manage seats and invitations (backend `can_manage_members`). */
export function managesMembers(workspace: Workspace | undefined): boolean {
  const seat = seatOf(workspace);
  return seat === "owner" || seat === "admin";
}

/** This tab's choice: read from storage once, then changed only here. */
let pinned: { id: string | null } | undefined;

function readStored(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_WORKSPACE_KEY);
  } catch {
    return null; // storage blocked: the personal workspace, every time
  }
}

function readSelected(): string | null {
  pinned ??= { id: readStored() };
  return pinned.id;
}

function subscribeSelected(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** Choose the workspace to work in, in this browser; every open hook of this tab follows. */
export function selectWorkspace(id: string): void {
  pinned = { id };
  try {
    window.localStorage.setItem(SELECTED_WORKSPACE_KEY, id);
  } catch {
    /* storage blocked: the choice lasts until the page reloads */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Forget this tab's pinned choice (tests; a real tab forgets it by reloading). */
export function resetPinnedWorkspace(): void {
  pinned = undefined;
}

/**
 * Reload this tab when another tab switches workspace. The `storage` event fires only in
 * the *other* tabs, so the tab that switched is untouched (it navigates on its own). A
 * page with unsaved work keeps its `beforeunload` prompt; if the person stays, the tab
 * still works in the workspace it loaded with, never in the new one.
 */
export function useReloadOnWorkspaceChange(): void {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SELECTED_WORKSPACE_KEY && e.newValue !== e.oldValue)
        window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
}

/** The id the switcher last chose, or null (server render, nothing chosen yet). */
export function useSelectedWorkspaceId(): string | null {
  return useSyncExternalStore(subscribeSelected, readSelected, () => null);
}

/**
 * Whether the saved choice applies, from the environment's flags: `true` with
 * `workspaces_multi` on, `false` with it off, `undefined` while `GET /config` has not
 * answered. A failed `/config` keeps the saved choice: losing the flags must not move
 * anyone out of the clinic they are working in.
 */
export function choiceApplies(config: {
  data?: Pick<AppConfig, "features">;
  isError: boolean;
}): boolean | undefined {
  if (config.data?.features)
    return config.data.features.workspaces_multi === true;
  return config.isError ? true : undefined;
}

/**
 * The workspace lists are scoped to and saves go to, or undefined while it is not known
 * yet - the workspaces, or the flags that say whether the saved choice applies. Callers
 * gate reads with `enabled` and writes on it being defined: a save made before the flags
 * answer would land in the personal workspace, the API's default. With
 * `workspaces_multi` off the saved choice is ignored and the personal workspace is the
 * answer, so an environment that turns the flag off cannot leave anyone in a clinic
 * without the switcher to leave it.
 */
export function useCurrentWorkspace(): Workspace | undefined {
  const selected = useSelectedWorkspaceId();
  const applies = choiceApplies(useAppConfig());
  const workspaces = useWorkspaces().data;
  if (applies === undefined) return undefined;
  return pickCurrent(workspaces, applies ? selected : null, applies);
}

/** The current workspace's edition; `personal` while loading. */
export function useEdition(): Edition {
  return editionOf(useCurrentWorkspace()?.kind);
}

/**
 * The flags of the current workspace's kind (`GET /config?workspace=`). Undefined while
 * loading; the environment's flags (`useFeature`) stay the answer for signed-out pages.
 */
export function useWorkspaceConfig() {
  const workspace = useCurrentWorkspace();
  return useQuery({
    queryKey: ["config", workspace?.id],
    queryFn: () => api.get<AppConfig>(inWorkspace("config", workspace)),
    enabled: workspace !== undefined,
    staleTime: Infinity,
  });
}

/**
 * `path` with `workspace=<id>` added to its query string, or `path` unchanged while the
 * workspace is still loading (callers gate their query on it with `enabled`).
 */
export function inWorkspace(
  path: string,
  workspace: Pick<Workspace, "id"> | undefined
): string {
  if (workspace === undefined) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}workspace=${encodeURIComponent(workspace.id)}`;
}
