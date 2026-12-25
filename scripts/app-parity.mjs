/**
 * Is this site still in step with the phone app? (`npm run parity [-- <app clone>]`,
 * default `../brain-trails-app`; docs/APP-PARITY.md.)
 *
 * The same person uses the website and the phone app, so the two must say and do the
 * same things. This compares what they share, prints what differs and exits non-zero on
 * drift. It reads both checkouts and changes nothing. It is not part of CI: the app's
 * repository is not there.
 *
 * What is compared (the tables are `scripts/app-copies.mjs` and `scripts/app-parity.json`):
 *
 * 1. the copies: the story's words, rules and tests and the other files brought byte for
 *    byte (`npm run story`, `npm run twins`), against the app's files as they are now;
 * 2. the story's drawings under `public/art/story/`, and where things are on the valley;
 * 3. the prototype games (`npm run prototypes`);
 * 4. the twins: modules kept the same by hand in both repositories, compared as code
 *    (comments, imports and layout aside);
 * 5. the words: the app's own messages (`native.*`) against this site's for the same
 *    screens, in both languages, and the app's copy of this site's catalogue;
 * 6. the screens: every route of the app has a page here, or a written reason not to,
 *    and every page of the person's room here has a route there, or a reason.
 *
 * What is known to be missing here is not drift: it is listed as owed (`owed` in the
 * table) every time, until it is built and its line removed.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import prettier from "prettier";
import { COPIES, rendered } from "./app-copies.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2] ?? join(root, "../brain-trails-app");
if (!existsSync(join(app, "src/story/index.ts"))) {
  console.error(
    `no phone app at ${app}\nusage: npm run parity -- <path to brain-trails-app>`
  );
  process.exit(2);
}
const table = JSON.parse(
  readFileSync(join(root, "scripts/app-parity.json"), "utf8")
);

const read = (base, path) => readFileSync(join(base, path), "utf8");
const has = (base, path) => existsSync(join(base, path));
const files = (dir) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : [path];
      });

/** Each section's findings; a section with none is in step. */
const sections = [];
function section(title, check) {
  const drift = [];
  const notes = [];
  check(
    (line) => drift.push(line),
    (line) => notes.push(line)
  );
  sections.push({ title, drift, notes });
}

// --- which app this is -----------------------------------------------------------
let head = null;
try {
  head = execFileSync("git", ["-C", app, "rev-parse", "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  // a folder that is no clone: compared all the same
}

// --- 1. the copies ---------------------------------------------------------------
section("Copies (npm run story, npm run twins)", (drift) => {
  for (const entry of COPIES) {
    if (!has(app, entry.app)) drift(`${entry.app}: gone from the app`);
    else if (!has(root, entry.web)) drift(`${entry.web}: missing here`);
    else if (read(root, entry.web) !== rendered(entry, read(app, entry.app)))
      drift(
        `${entry.web}: the app's ${entry.app} has changed (npm run ${entry.by})`
      );
  }
  // a rule module the app has added beside the ones copied is a copy still to make
  const known = new Set(COPIES.map((entry) => entry.app));
  for (const path of files(join(app, "src/story"))) {
    const rel = relative(app, path);
    if (
      rel.startsWith("src/story/art") ||
      /art(Types)?\.(test\.)?ts$/.test(rel)
    )
      continue; // the drawings as modules: the app's own way to draw them
    if (/^src\/story\/(pictures[./]|valleyLayers\.ts$)/.test(rel)) continue; // the same drawings as ready pictures ("differences")
    if (!known.has(rel)) drift(`${rel}: in the app's story, not copied here`);
  }
});

// --- 2. the drawings -------------------------------------------------------------
section("The story's drawings (public/art/story)", (drift) => {
  const from = join(app, "assets/story");
  const to = join(root, "public/art/story");
  const expected = new Map();
  for (const who of readdirSync(from).filter((one) => one !== "valley"))
    for (const book of readdirSync(join(from, who))) {
      const rich = join(from, who, book, "rich");
      if (!existsSync(rich)) continue;
      for (const file of readdirSync(rich).filter((f) => f.endsWith(".svg")))
        expected.set(`${who}/${book}/rich/${file}`, join(rich, file));
    }
  for (const file of readdirSync(join(from, "valley")))
    if (file.endsWith(".svg") && file !== "marker-walker.svg")
      expected.set(`valley/${file}`, join(from, "valley", file));
  let changed = 0;
  for (const [rel, source] of expected) {
    if (!has(to, rel)) drift(`${rel}: drawn in the app, missing here`);
    else if (!readFileSync(source).equals(readFileSync(join(to, rel))))
      changed += 1;
  }
  if (changed)
    drift(`${changed} drawing(s) changed in the app (npm run story)`);
  for (const path of files(to)) {
    const rel = relative(to, path);
    if (!expected.has(rel)) drift(`${rel}: here, no longer in the app`);
  }
  const land = JSON.parse(read(from, "valley/valley.json"));
  const art = JSON.stringify({
    viewBox: land.viewBox,
    places: land.places,
    stretches: Object.fromEntries(
      land.trails.flatMap((trail) =>
        trail.stretches.map((s) => [s.id, { from: s.from, to: s.to }])
      )
    ),
    scenes: JSON.parse(read(from, "valley/valley-scenes.json")),
  });
  if (read(root, "src/story/valleyArt.json").trim() !== art)
    drift("src/story/valleyArt.json: the valley's places or colours changed");
});

// --- 3. the prototypes -----------------------------------------------------------
section("Prototype games (npm run prototypes)", (drift, note) => {
  const theirs = JSON.parse(read(app, "src/prototypes/games.json"));
  const ours = JSON.parse(read(root, "src/prototypes/games.json"));
  for (const slug of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
    const page = `public/prototypes/${slug}/index.html`;
    if (!ours[slug]) drift(`${slug}: a prototype in the app, not here`);
    else if (!theirs[slug]) drift(`${slug}: here, no longer in the app`);
    else if (
      JSON.stringify({
        version: theirs[slug].version,
        manifest: theirs[slug].manifest,
      }) !== JSON.stringify(ours[slug])
    )
      drift(`${slug}: another version or manifest in the app`);
    else if (!has(root, page) || read(root, page) !== theirs[slug].html)
      drift(`${slug}: its page changed in the app`);
  }
  note(`${Object.keys(theirs).length} prototype(s) in the app`);
});

// --- 4. the twins ----------------------------------------------------------------
/**
 * A module as code: no comments and no imports, laid out by this repository's prettier,
 * so that two files formatted at different widths are the same text when they are the
 * same code. A file prettier cannot read is compared without its layout.
 */
async function asCode(text) {
  const bare = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
    .replace(/^\s*["']use client["'];?\s*$/m, "")
    .replace(/^import[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^import\s+["'][^"']+["'];?\s*$/gm, "")
    // prettier keeps an object open where its source broke the line: on one line, both
    // sides are laid out from nothing
    .replace(/\s+/g, " ");
  try {
    return (await prettier.format(bare, { parser: "typescript" })).replace(
      /\n\s*\n/g,
      "\n"
    );
  } catch {
    return bare.replace(/\s+/g, "");
  }
}

/** The twins' code, read before the sections (a section is not asynchronous). */
const twinCode = new Map();
for (const twin of table.twins) {
  if (!has(app, twin.app) || !has(root, twin.web)) continue;
  let theirs = read(app, twin.app);
  for (const [from, to] of twin.swap ?? [])
    theirs = theirs.replaceAll(from, to);
  twinCode.set(twin.web, [
    await asCode(theirs),
    await asCode(read(root, twin.web)),
  ]);
}

section("Twins (the same module in both repositories)", (drift) => {
  for (const twin of table.twins) {
    if (!has(app, twin.app)) drift(`${twin.app}: gone from the app`);
    else if (!has(root, twin.web)) drift(`${twin.web}: missing here`);
    else {
      const [a, b] = twinCode.get(twin.web);
      if (a === b) continue;
      const [theirs, ours] = [a.split("\n"), b.split("\n")];
      let line = 0;
      while (theirs[line] === ours[line]) line += 1;
      drift(
        `${twin.web} differs from the app's ${twin.app}\n` +
          `      app:  ${(theirs[line] ?? "(the file ends)").trim()}\n` +
          `      here: ${(ours[line] ?? "(the file ends)").trim()}`
      );
    }
  }
});

// --- 5. the words ----------------------------------------------------------------
const flat = (node, prefix = "") =>
  Object.entries(node ?? {}).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[prefix + key, value]]
      : flat(value, `${prefix}${key}.`)
  );
const at = (node, path) =>
  path.split(".").reduce((inner, key) => inner?.[key], node);

/** Groups of the app's words that belong to something still owed here (`owed`). */
const owedWords = new Set(table.owed.flatMap((one) => one.messages ?? []));

section("Words (the app's own messages against this site's)", (drift, note) => {
  for (const locale of ["en", "it"]) {
    const theirs = JSON.parse(read(app, `src/messages/native.${locale}.json`));
    const native = { native: theirs.native ?? theirs };
    const ours = JSON.parse(read(root, `messages/${locale}.json`));
    const mapped = new Set();
    for (const pair of table.messages) {
      const top = pair.app.split(".")[1];
      mapped.add(top);
      const [from, to] = [at(native, pair.app), at(ours, pair.web)];
      if (!from) {
        drift(`${locale} ${pair.app}: gone from the app`);
        continue;
      }
      const here = new Map(flat(to));
      for (const [key, value] of flat(from)) {
        if (pair.except?.[key]) continue;
        if (!here.has(key))
          drift(
            `${locale} ${pair.app}.${key}: said in the app, not at ${pair.web}`
          );
        else if (here.get(key) !== value)
          drift(
            `${locale} ${pair.app}.${key} is said differently:\n` +
              `      app:  ${value}\n      here: ${here.get(key)}`
          );
      }
    }
    for (const top of Object.keys(native.native))
      if (
        !mapped.has(top) &&
        !table.appOnlyMessages[top] &&
        !owedWords.has(top)
      )
        drift(
          `${locale} native.${top}: a new group of words in the app, neither ` +
            `compared nor explained (scripts/app-parity.json)`
        );
    // the app's copy of this site's catalogue (`npm run messages` there)
    const copy = new Map(
      flat(JSON.parse(read(app, `src/messages/${locale}.json`)))
    );
    const all = new Map(flat(ours));
    let stale = 0;
    let gone = 0;
    for (const [key, value] of copy) {
      if (!all.has(key)) gone += 1;
      else if (all.get(key) !== value) stale += 1;
    }
    if (stale || gone)
      note(
        `${locale}: the app's copy of this site's words is behind ` +
          `(${stale} changed, ${gone} no longer here): \`npm run messages\` in the app`
      );
  }
  for (const [top, why] of Object.entries(table.appOnlyMessages))
    note(`native.${top}: the app's alone. ${why}`);
});

// --- 6. the screens --------------------------------------------------------------
section("Screens (the app's routes and this site's pages)", (drift, note) => {
  const appRoutes = files(join(app, "src/app"))
    .map((path) => relative(join(app, "src/app"), path))
    .filter((rel) => /\.tsx$/.test(rel) && !/(^|\/)_layout\.tsx$/.test(rel))
    .map((rel) => rel.replace(/\.tsx$/, ""));
  const pages = new Set(
    files(join(root, "src/app"))
      .filter((path) => path.endsWith("/page.tsx"))
      .map(
        (path) =>
          "/" +
          relative(join(root, "src/app"), dirname(path))
            .split("/")
            .filter((part) => !/^\(.*\)$/.test(part))
            .join("/")
      )
  );
  const retired = [
    ...read(root, "src/lib/retired.ts").matchAll(/^\s+"(\/[^"]*)",$/gm),
  ].map((found) => found[1]);
  const isRetired = (route) =>
    retired.some((gone) => route === gone || route.startsWith(`${gone}/`));
  const mapped = new Map(table.screens.map((one) => [one.app, one.web]));
  for (const route of appRoutes) {
    if (table.appOnlyScreens[route]) continue;
    const web = mapped.get(route);
    if (!web)
      drift(`app ${route}: no page named for it here, and no reason why`);
    else if (!pages.has(web))
      drift(`app ${route}: its page here, ${web}, is gone`);
    else if (isRetired(web))
      drift(`app ${route}: its page here, ${web}, is retired`);
  }
  for (const route of mapped.keys())
    if (!appRoutes.includes(route)) drift(`app ${route}: gone from the app`);
  const twinned = new Set(mapped.values());
  for (const page of pages) {
    const inRoom = table.room.some(
      (door) => page === door || page.startsWith(`${door}/`)
    );
    if (!inRoom || isRetired(page) || twinned.has(page)) continue;
    if (!table.webOnlyScreens[page])
      drift(
        `${page}: a page of the person's room with no screen in the app, and no reason why`
      );
  }
  for (const [route, why] of Object.entries(table.appOnlyScreens))
    note(`app ${route}: the app's alone. ${why}`);
  for (const [page, why] of Object.entries(table.webOnlyScreens))
    note(`${page}: this site's alone. ${why}`);
});

// --- the answer ------------------------------------------------------------------
const copied = table.app?.commit ?? "";
console.log(`The phone app: ${app}`);
console.log(`  at ${head ?? "(not a git clone)"}`);
console.log(`  the copies here were made from ${copied || "(not recorded)"}`);
if (head && copied && head !== copied)
  console.log(
    "  the app has moved on since: what follows is against where it is now"
  );
let drifted = 0;
for (const { title, drift, notes } of sections) {
  console.log(`\n${drift.length ? "DRIFT" : "in step"}  ${title}`);
  for (const line of drift) console.log(`  - ${line}`);
  for (const line of notes) console.log(`    (${line})`);
  drifted += drift.length;
}
if (table.deliberate.length) {
  console.log("\nDifferent on purpose");
  for (const one of table.deliberate)
    console.log(`  - ${one.what}\n    ${one.why}`);
}
if (table.owed.length) {
  console.log("\nOwed here: in the app, known to be missing on this site");
  for (const one of table.owed) console.log(`  - ${one.what}\n    ${one.why}`);
}
console.log(
  drifted
    ? `\n${drifted} difference(s): the two are not in step.`
    : table.owed.length
      ? `\nNothing has drifted. ${table.owed.length} thing(s) of the app are still owed here.`
      : "\nThe website and the phone app are in step."
);
process.exit(drifted ? 1 : 0);
