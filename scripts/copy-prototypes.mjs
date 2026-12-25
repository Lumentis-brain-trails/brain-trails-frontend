/**
 * Copies the prototype games from the phone app (`npm run prototypes -- ../brain-trails-app`):
 * simple stand-ins for the games of the first notebook that are still to be made.
 *
 * The app carries each one folded into a single page (`src/prototypes/games.json` there:
 * version, manifest, html). Here the page is a static file of its own, asked for when
 * the game is opened (`public/prototypes/<slug>/index.html`), and `src/prototypes/games.json`
 * keeps what the host needs to mount it (version and manifest). Never edited by hand: a
 * prototype is changed in the exercises repository, folded into the app, and copied again.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2];
const source = app && join(app, "src/prototypes/games.json");
if (!source || !existsSync(source)) {
  console.error("usage: npm run prototypes -- <path to brain-trails-app>");
  process.exit(1);
}

const games = JSON.parse(readFileSync(source, "utf8"));
const pages = join(root, "public/prototypes");
rmSync(pages, { recursive: true, force: true });
const list = {};
for (const [slug, { version, manifest, html }] of Object.entries(games)) {
  // a name of ours becomes a folder: nothing else may
  if (!/^[a-z][a-z0-9-]{1,46}[a-z0-9]$/.test(slug))
    throw new Error(`not a game's name: ${slug}`);
  mkdirSync(join(pages, slug), { recursive: true });
  writeFileSync(join(pages, slug, "index.html"), html);
  list[slug] = { version, manifest };
}
writeFileSync(
  join(root, "src/prototypes/games.json"),
  `${JSON.stringify(list, null, 2)}\n`
);
console.log(`${Object.keys(list).length} prototype(s) copied`);
