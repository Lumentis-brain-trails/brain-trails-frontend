/**
 * Where a sign-in may lead next: a page of this site, nothing else.
 *
 * `from` is in the address, so anybody can write it, and a link to our own sign-in page
 * that ends on a copy of it is how passwords are stolen. Every address read from the URL
 * and then followed goes through here. (The console has its own `lib/safePath.ts`.)
 */
export function safePath(value: string | null | undefined): string | null {
  // a browser reads "//site" and "/\site" as another site, takes a backslash for a slash
  // and leaves tabs and line ends out: whatever holds one is refused, not guessed at
  if (!value || !/^\/(?!\/)/.test(value)) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const { origin } = window.location;
    const url = new URL(value, origin);
    // "/..//site" is this site's until something resolves it twice
    if (url.origin !== origin || url.pathname.startsWith("//")) return null;
  } catch {
    return null;
  }
  return value;
}
