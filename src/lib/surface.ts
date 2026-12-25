"use client";

/**
 * Which of the app's two rooms an account is in (rebuilt 2026-12-23).
 *
 * The person who trains has the glass look and its places: anybody in their own
 * workspace, and somebody's patient always. A carer working in a clinic has the clinic's
 * column. There is no third room: the rail of the first product, with its protocols,
 * media and recordings, is gone (`lib/retired.ts`), and a laboratory or a school is not a
 * place to work in any more (`isUsable` in `lib/workspace.ts`).
 */
import { useMe } from "@/lib/me";
import {
  type Workspace,
  useCurrentWorkspace,
  useWorkspaces,
} from "@/lib/workspace";

export type Surface = "glass" | "clinic";

/** The rule, pure for the tests; null while one of the answers is still awaited. */
export function surfaceOf({
  shell,
  kind,
}: {
  /** `UserOut.shell`: `client` for somebody's patient with no seat anywhere. */
  shell: "app" | "client" | undefined;
  /** The kind of the workspace the person is working in. */
  kind: string | undefined;
}): Surface | null {
  if (shell === "client") return "glass";
  if (shell === undefined || kind === undefined) return null;
  return kind === "practice" ? "clinic" : "glass";
}

/** The surface of the signed-in account. A call that fails counts as the person's app. */
export function useSurface(): Surface | null {
  const me = useMe();
  const workspaces = useWorkspaces();
  const kind = useCurrentWorkspace()?.kind;
  return surfaceOf({
    shell: me.data ? (me.data.shell ?? "app") : me.isError ? "app" : undefined,
    kind: kind ?? (workspaces.isError ? "personal" : undefined),
  });
}

const under = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/** The addresses of the person who trains. */
const TRAINING = [
  "/today",
  "/notices",
  "/path",
  "/exercises",
  "/progress",
  "/messages",
  "/island",
  "/welcome",
];

/** The addresses of a clinic at work. */
const CLINIC = ["/clinic", "/patients", "/people"];

/** Under the account, the page both rooms have. */
const EITHER = ["/account/security"];

/** Whether an address belongs to the person who trains and to nobody else's room. */
export function isTrainingPath(pathname: string): boolean {
  return TRAINING.some((root) => under(pathname, root));
}

/** Whether an address belongs to a clinic at work. */
export function isClinicPath(pathname: string): boolean {
  return CLINIC.some((root) => under(pathname, root));
}

/** The first page of each room. */
export const FIRST: Record<Surface, string> = {
  glass: "/today",
  clinic: "/clinic",
};

/**
 * How a page is framed: `glass` with the person's places, `bare` with nothing around it
 * (a session with the headband on the black stage), `desk` with the sober column of
 * whoever works: a clinic's pages, the admin's, and asking for a clinic.
 */
export type Frame = "glass" | "bare" | "desk";

export function frameOf(
  pathname: string,
  surface: Surface | null
): Frame | null {
  if (under(pathname, "/today/run")) return "bare";
  if (isTrainingPath(pathname)) return "glass";
  if (under(pathname, "/account")) {
    // the one address with a page for each room: drawn once it is known whose
    if (surface === null) return null;
    return surface === "glass" ? "glass" : "desk";
  }
  return "desk";
}

/**
 * The clinic an address of the desk opens, for whoever asked for it from their own room
 * and holds a seat: they are taken to work, on the page they asked for (a link in an
 * email, the browser's way back). Without this the address led to Today, and a first
 * Today starts with the person's welcome: a page of the desk is never behind that.
 * Null for everybody else: a patient, a person with no seat, a carer already at work.
 */
export function deskFor(
  pathname: string,
  surface: Surface | null,
  client: boolean,
  seats: readonly Workspace[]
): Workspace | null {
  if (client || surface !== "glass" || !isClinicPath(pathname)) return null;
  return seats[0] ?? null;
}

/**
 * Where an address leads instead, for the room the account is in; null to stay. A patient
 * has the training pages and no other; a person has no clinic page (`deskFor` first:
 * one who works in a clinic is taken there), a clinic no Today. The admin's pages are an
 * admin's: anybody else is taken to their own first page, instead of a frame the backend
 * would leave empty.
 */
export function detour(
  pathname: string,
  surface: Surface | null,
  client: boolean,
  /** The account's role; undefined while it is not known, and then nobody is moved. */
  role?: string
): string | null {
  if (
    surface !== null &&
    role !== undefined &&
    role !== "admin" &&
    under(pathname, "/admin")
  )
    return FIRST[surface];
  if (client && frameOf(pathname, "glass") === "desk") return FIRST.glass;
  if (surface === "glass" && isClinicPath(pathname)) return FIRST.glass;
  if (surface === "clinic") {
    if (isTrainingPath(pathname)) return FIRST.clinic;
    if (pathname.startsWith("/account/") && !EITHER.includes(pathname))
      return "/account";
  }
  return null;
}
