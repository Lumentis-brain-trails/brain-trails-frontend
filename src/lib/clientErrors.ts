/**
 * An error the person met, told to the backend (`POST /client-errors`): its name, the page
 * by its route pattern, the message and the first lines of the stack, with whatever could
 * name a person taken out. The phone app sends the same (`reportError` in its
 * `lib/usage.ts`). A report that fails is forgotten.
 */
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";

/** How many reports one page load may send: a page that breaks in a loop. */
const MAX_REPORTS = 10;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const EMAIL = /[^@\s]+@[^@\s]+\.[^@\s]+/g;

let reports = 0;

/** Text with whatever could name a person taken out. */
export function scrubbed(text: string, max: number): string {
  return text.replace(UUID, "[id]").replace(EMAIL, "[email]").slice(0, max);
}

/** `where` is what was running; `page` the route pattern, never the address. */
export function reportError(error: Error, where: string, page: string): void {
  if (reports >= MAX_REPORTS) return;
  reports += 1;
  const body: components["schemas"]["ClientErrorIn"] = {
    kind: scrubbed(error.name || "Error", 40),
    where,
    page: page.slice(0, 80),
    message: scrubbed(error.message, 300),
    stack: scrubbed(error.stack ?? "", 2000),
  };
  void api
    .post("client-errors", body, { lostSignIn: "throw" })
    .catch(() => undefined);
}

/** Start counting again (tests). */
export function resetReports(): void {
  reports = 0;
}
