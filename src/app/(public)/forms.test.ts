/**
 * A form that carries a password or a code declares `method="post"`.
 *
 * The forms are submitted by script. If somebody presses Enter before the script
 * has loaded (a slow phone, a failed download), the browser submits the form itself:
 * without a method it is a GET, and what was typed, the password included, lands in the
 * address, the history and the logs. With `post` it does not.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");
const FILES = [
  "src/app/(public)/login/page.tsx",
  "src/app/(public)/register/page.tsx",
  "src/app/(public)/forgot/page.tsx",
  "src/app/(public)/reset/page.tsx",
  "src/app/(door)/join/page.tsx",
  "src/components/account/SecondFactor.tsx",
];

test.each(FILES)("%s: every form posts", (file) => {
  const source = readFileSync(path.join(ROOT, file), "utf8");
  const forms = source.match(/<form\b[^>]*>/g) ?? [];
  expect(forms.length).toBeGreaterThan(0);
  for (const form of forms) expect(form).toMatch(/method="post"/);
});
