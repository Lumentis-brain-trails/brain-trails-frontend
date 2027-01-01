/** The addresses of the old `/my`: each leads somewhere that exists, nothing links to them. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import nextConfig from "../../next.config";
import { MOVED } from "./moved";

const APP = join(process.cwd(), "src/app/(app)");
/** A destination's page file: `/exercises/:slug` is `exercises/[slug]/page.tsx`. */
const pageOf = (destination: string) =>
  join(APP, destination.replace(/:(\w+)/g, "[$1]"), "page.tsx");

test.each([
  ["/my", "/today"],
  ["/my/today", "/today/session"],
  ["/my/account", "/account"],
  ["/my/exercises/:slug", "/exercises/:slug"],
  ["/my/run/:assignment", "/today/run/:assignment"],
  ["/my/results/:recording", "/today/results/:recording"],
])("%s leads to %s, which is there", async (source, destination) => {
  const rules = (await nextConfig.redirects!()) as {
    source: string;
    destination: string;
    permanent: boolean;
  }[];
  // not for good: a browser that remembered it could never be told otherwise
  expect(rules).toContainEqual({ source, destination, permanent: false });
  expect(existsSync(pageOf(destination)), pageOf(destination)).toBe(true);
});

test("every old address is in the list above, and has no page any more", () => {
  expect(MOVED).toHaveLength(6);
  expect(existsSync(join(process.cwd(), "src/app/(client)"))).toBe(false);
});

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : [];
  });

test("nothing in the app links to an address that moved", () => {
  const linking = sources(join(process.cwd(), "src")).filter(
    (path) =>
      !/lib\/(?:moved|api-types)\.ts$/.test(path) &&
      /["'`]\/my(?:["'`/?#])/.test(readFileSync(path, "utf8"))
  );
  expect(linking).toEqual([]);
});
