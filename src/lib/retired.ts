/**
 * The pages that are no longer part of the app (decision of 2026-12-23).
 *
 * The app was rebuilt around the person who trains and the clinic that follows them:
 * Today, the path, the games, how it is going, the island, and for a carer the patients.
 * Everything the first product was built on (protocols and their builder, the media
 * library, recordings read one by one, the laboratory and school editions, the remote
 * console) stays in the repository and is reached by nothing: `middleware.ts` sends
 * each of these addresses to the app's front door, and no screen links to them.
 *
 * Plain data, with no React and no browser API: the middleware runs it at the edge.
 */
export const RETIRED = [
  "/home",
  "/protocols",
  "/media",
  "/library",
  "/recordings",
  "/record",
  "/neurometrics",
  "/neurofeedback",
  "/landscape",
  "/console",
  "/live",
  "/run",
  "/play",
  "/learning",
  "/school",
  "/organisations",
  "/account/import",
  "/admin/protocols",
  "/admin/review",
  "/admin/fair",
] as const;

/** Where a retired address leads; the shell then sends a carer on to the clinic. */
export const FRONT_DOOR = "/today";

/** Whether `pathname` is a retired page or below one. */
export function isRetired(pathname: string): boolean {
  return RETIRED.some(
    (root) => pathname === root || pathname.startsWith(`${root}/`)
  );
}
