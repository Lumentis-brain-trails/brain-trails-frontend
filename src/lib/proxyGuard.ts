/**
 * Guards shared by the app's and the console's BFF proxies (security review,
 * 2026-12-24): a path that can't climb out of its allow-list, and no cookie-carrying
 * write from another site.
 */

/** What one path segment may be once decoded: the characters our routes use. */
const SEGMENT = /^[A-Za-z0-9._:@-]+$/;

/**
 * The decoded segments of `path` if every one stays one plain segment, else null: an
 * encoded slash or backslash (`%2F`, `%5C`), a backslash, a dot segment (`.`, `..`,
 * also as `%2e%2e`) or a character outside `SEGMENT` is refused. Without this,
 * `recordings/../x` would pass a prefix check and reach `/x` once the URL is built.
 */
export function safeSegments(path: readonly string[]): string[] | null {
  if (path.length === 0) return null;
  const out: string[] = [];
  for (const raw of path) {
    if (/%2f|%5c/i.test(raw) || raw.includes("\\")) return null;
    let segment: string;
    try {
      segment = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (segment === "." || segment === ".." || !SEGMENT.test(segment))
      return null;
    out.push(segment);
  }
  return out;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Whether `request` is a write sent by a page of another origin. The session cookie is
 * `SameSite=Lax`, which still lets a sibling subdomain (same site) send it, so a write
 * must come from this origin: `Sec-Fetch-Site` when the browser sends it, else
 * `Origin`. A request with neither (a server, a script) carries no browser cookie to
 * abuse and is let through.
 */
export function isCrossOriginWrite(request: Request): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin !== new URL(request.url).origin;
  } catch {
    return true;
  }
}
