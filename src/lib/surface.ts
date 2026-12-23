"use client";

/**
 * Which of the two shells an account opens on (plan V6, sprint 3).
 *
 * The person who trains gets the glass look and its five places: somebody's patient,
 * always, and in their personal workspace a carer who is one too, or anyone once the
 * Free and Pro screens are on.
 * A clinic, a laboratory, a school and the admins keep the rail, and so does everybody
 * where those flags are off.
 */
import { useTrainingScreens } from "@/lib/programs";
import { useMe } from "@/lib/me";
import { useCurrentWorkspace, useWorkspaces } from "@/lib/workspace";

export type Surface = "glass" | "classic";

/** The rule, pure for the tests; null while one of the answers is still awaited. */
export function surfaceOf({
  shell,
  patient = false,
  kind,
  screens,
}: {
  /** `UserOut.shell`: `client` for somebody's patient with no seat anywhere. */
  shell: "app" | "client" | undefined;
  /** `UserOut.is_client`: somebody's patient, whatever else the account is. */
  patient?: boolean;
  /** The kind of the workspace the person is working in. */
  kind: string | undefined;
  /** The Free and Pro screens (`useTrainingScreens`). */
  screens: boolean | null;
}): Surface | null {
  if (shell === "client") return "glass";
  if (shell === undefined || screens === null) return null;
  if (!screens && !patient) return "classic";
  if (kind === undefined) return null;
  return kind === "personal" ? "glass" : "classic";
}

/** The surface of the signed-in account. A call that fails counts as the plain app. */
export function useSurface(): Surface | null {
  const me = useMe();
  const screens = useTrainingScreens();
  const workspaces = useWorkspaces();
  const kind = useCurrentWorkspace()?.kind;
  return surfaceOf({
    shell: me.data ? (me.data.shell ?? "app") : me.isError ? "app" : undefined,
    patient: me.data?.is_client === true,
    kind: kind ?? (workspaces.isError ? "personal" : undefined),
    screens,
  });
}

const under = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/** The addresses that exist only in the glass look. */
const TRAINING = [
  "/today",
  "/path",
  "/progress",
  "/messages",
  "/island",
  "/welcome",
];

/** Under the account, the pages the working side has too. */
const EITHER = ["/account/import", "/account/security"];

/** Whether an address belongs to the person who trains and to nobody else's shell. */
export function isTrainingPath(pathname: string): boolean {
  return TRAINING.some((root) => under(pathname, root));
}

/**
 * How a page is framed: `glass` with the five places, `bare` with nothing around it (a
 * session with the headband on the black stage), `rail` for everything else.
 */
export type Frame = "glass" | "bare" | "rail";

export function frameOf(
  pathname: string,
  surface: Surface | null
): Frame | null {
  if (under(pathname, "/today/run")) return "bare";
  if (isTrainingPath(pathname) || under(pathname, "/exercises")) return "glass";
  if (under(pathname, "/account") && pathname !== "/account/import") {
    // the one address with a page for each surface: drawn once it is known whose
    if (surface === null) return null;
    if (surface === "glass") return "glass";
  }
  return "rail";
}

/**
 * Where an address leads instead, for the surface the account has; null to stay. A
 * patient has no other page than these; whoever has the rail has no Today.
 */
export function detour(
  pathname: string,
  surface: Surface | null,
  client: boolean
): string | null {
  if (client && frameOf(pathname, "glass") === "rail") return "/today";
  if (surface === "glass" && pathname === "/home") return "/today";
  if (surface === "classic") {
    if (isTrainingPath(pathname)) return "/home";
    if (pathname.startsWith("/account/") && !EITHER.includes(pathname))
      return "/account";
  }
  return null;
}
