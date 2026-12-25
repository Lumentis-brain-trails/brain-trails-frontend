/**
 * A form that carries a password or a code declares `method="post"`.
 *
 * The forms are submitted by script. If somebody presses Enter before the script
 * has loaded (a slow phone, a failed download), the browser submits the form itself:
 * without a method it is a GET, and what was typed, the password included, lands in the
 * address, the history and the logs. With `post` it does not.
 */
import { readFileSync, readdirSync } from "node:fs";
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

test("every password on the site can be shown while it is typed", () => {
  // the two fields that have the button; nothing else may ask for one with a bare input
  const own = [
    "src/components/PasswordInput.tsx",
    "src/components/glass/Choice.tsx",
  ];
  const asking = (
    readdirSync(path.join(ROOT, "src"), { recursive: true }) as string[]
  )
    .map((file) => path.join("src", file))
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .filter((file) => !own.includes(file))
    .filter((file) =>
      /<(input|Input)\b[^>]*type="password"/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    );
  expect(asking).toEqual([]);
});
