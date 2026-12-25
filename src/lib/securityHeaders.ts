/**
 * Response headers every page of the app and the console carries (security review,
 * 2026-12-24). Vercel already sends HSTS. These add: no framing by another site
 * (clickjacking), no MIME sniffing, no full URL in the Referer to other sites, and the
 * browser features we use (Web Bluetooth for the headband) without the ones we don't.
 * A full script CSP is left for its own change: Next's inline scripts need nonces.
 */
export const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "bluetooth=(self), camera=(), microphone=(), geolocation=(), usb=(), payment=(self)",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

/**
 * For `/reset`, whose address holds a token when the email opens it: no `Referer` to
 * anybody, this site included, and no copy kept or listed anywhere. After the general
 * ones in `headers()`: of two values for one header Next sends the last.
 */
export const LINK_PAGE_HEADERS = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex" },
];

/** For `headers()` in next.config: every path. */
export async function securityHeaderRoutes() {
  return [{ source: "/:path*", headers: SECURITY_HEADERS }];
}
