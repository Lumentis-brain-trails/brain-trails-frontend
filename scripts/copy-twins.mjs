/**
 * Copies the pure modules this site shares with the phone app as they are
 * (`npm run twins -- ../brain-trails-app`): the table is `TWINS` in `app-copies.mjs`.
 * The story has its own script (`npm run story`), which also brings the drawings.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TWINS, rendered } from "./app-copies.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2];
if (!app || !existsSync(join(app, "src/lib"))) {
  console.error("usage: npm run twins -- <path to brain-trails-app>");
  process.exit(1);
}
for (const entry of TWINS) {
  mkdirSync(dirname(join(root, entry.web)), { recursive: true });
  writeFileSync(
    join(root, entry.web),
    rendered(entry, readFileSync(join(app, entry.app), "utf8"))
  );
}
console.log(`${TWINS.length} file(s) copied`);
