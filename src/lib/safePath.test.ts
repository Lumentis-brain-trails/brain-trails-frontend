import { expect, test } from "vitest";
import { safePath } from "./safePath";

test.each([
  "/today",
  "/",
  "/protocols/p1/edit?tab=media#top",
  "/join",
  "/account?next=https://elsewhere.example",
])("%s is a page of this site, and is kept as it was written", (path) => {
  expect(safePath(path)).toBe(path);
});

test.each([
  null,
  undefined,
  "",
  "today",
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "\\\\evil.example",
  "/today\\..\\\\evil.example",
  "/\t/evil.example",
  "/\n/evil.example",
  "/today\u0000",
  "/today\u007f",
  " /today",
  "/..//evil.example",
  "/.//evil.example",
  "javascript:alert(1)",
  "data:text/html,x",
])("%j is refused", (value) => {
  expect(safePath(value)).toBeNull();
});
