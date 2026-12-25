/** What the pages are sent with, and what must still work under it. */
import { expect, test } from "vitest";
import config from "../../next.config";
import { SECURITY_HEADERS } from "./securityHeaders";

const value = (key: string) =>
  SECURITY_HEADERS.find((h) => h.key === key)?.value;

test("the page a password link opens says nothing of its address to anybody", async () => {
  const rules = await config.headers!();
  const matching = rules.filter((r) =>
    ["/:path*", "/reset"].includes(r.source)
  );
  // Next sends the last of two values for one header
  const sent = new Map(
    matching.flatMap((r) => r.headers).map((h) => [h.key, h.value])
  );
  expect(sent.get("Referrer-Policy")).toBe("no-referrer");
  // and keeps the general ones
  expect(sent.get("X-Frame-Options")).toBe("SAMEORIGIN");
  expect(sent.get("X-Content-Type-Options")).toBe("nosniff");
});

test("the policy leaves the games' frame, the live socket, the uploads and Stripe alone", () => {
  const csp = value("Content-Security-Policy")!;
  // each of these would need an address of its own if it were ever restricted
  for (const directive of [
    "default-src",
    "frame-src",
    "child-src",
    "connect-src",
    "img-src",
    "form-action",
    "sandbox",
  ])
    expect(csp).not.toContain(directive);
  // a try-out is a page of this site framed by this site
  expect(csp).toContain("frame-ancestors 'self'");
  expect(value("Permissions-Policy")).toContain("bluetooth=(self)");
});
