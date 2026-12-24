/**
 * Copies the story from the phone app: its words, its rules, their tests and its
 * drawings (`npm run story -- ../brain-trails-app`).
 *
 * The app is the source (`brain-trails-app/docs/STORY.md`). What lands here is never
 * edited by hand: a change is made there and copied again. The rules and the words go to
 * `src/story/` byte for byte, under a line that says where they come from; the tests go
 * with them, changed only in what vitest needs; the drawings go to `public/art/story/`
 * as they are, and are asked for one at a time by the page that shows them. Only the
 * illustrators' drawings are taken: the design's originals are the app's reference.
 *
 * The app's commit the copies were made from is written to `scripts/app-parity.json`
 * (`app.commit`), which `npm run parity` reads.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STORY, rendered } from "./app-copies.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2];
if (!app || !existsSync(join(app, "src/story/index.ts"))) {
  console.error("usage: npm run story -- <path to brain-trails-app>");
  process.exit(1);
}

const story = join(root, "src/story");
mkdirSync(story, { recursive: true });
// the rules, the words and their tests: the table is `STORY` in `app-copies.mjs`
for (const entry of STORY)
  writeFileSync(
    join(root, entry.web),
    rendered(entry, readFileSync(join(app, entry.app), "utf8"))
  );

const from = join(app, "assets/story");
const to = join(root, "public/art/story");
rmSync(to, { recursive: true, force: true });
/** A drawing's place in the app, without the folder that says whose set it is. */
const take = (folder, keep) => {
  for (const file of readdirSync(join(from, folder)).filter(keep)) {
    mkdirSync(join(to, folder), { recursive: true });
    cpSync(join(from, folder, file), join(to, folder, file));
  }
};
// each of the five has the notebook's pages, drawn with the two people exchanged
for (const who of readdirSync(from).filter((one) => one !== "valley"))
  for (const book of readdirSync(join(from, who)))
    if (existsSync(join(from, who, book, "rich")))
      take(`${who}/${book}/rich`, (file) => file.endsWith(".svg"));
// the walker of the drawing is nobody in particular: the cast's own figure walks
take("valley", (file) => file.endsWith(".svg") && file !== "marker-walker.svg");

// where things are on the valley's drawing, and its colours by the hour: only what the
// map reads, out of the illustrators' own files
const land = JSON.parse(readFileSync(join(from, "valley/valley.json"), "utf8"));
const scenes = JSON.parse(
  readFileSync(join(from, "valley/valley-scenes.json"), "utf8")
);
writeFileSync(
  join(story, "valleyArt.json"),
  `${JSON.stringify({
    viewBox: land.viewBox,
    places: land.places,
    stretches: Object.fromEntries(
      land.trails.flatMap((trail) =>
        trail.stretches.map((s) => [s.id, { from: s.from, to: s.to }])
      )
    ),
    scenes,
  })}\n`
);

// which commit of the app this was: `npm run parity` says when the app has moved on
const record = join(root, "scripts/app-parity.json");
if (existsSync(record)) {
  let commit = null;
  try {
    commit = execFileSync("git", ["-C", app, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    console.warn("not a git clone: the app's commit is not recorded");
  }
  if (commit) {
    const kept = JSON.parse(readFileSync(record, "utf8"));
    kept.app = { ...kept.app, commit };
    writeFileSync(record, `${JSON.stringify(kept, null, 2)}\n`);
  }
}
