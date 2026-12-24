/**
 * What this repository holds as a copy of the phone app's own files, in one table:
 * `npm run story` and `npm run twins` write the copies, `npm run parity` checks them.
 *
 * The app is the source of each. A copy is never edited here: the change is made in
 * `brain-trails-app` and copied again.
 *
 * - `copy`: the app's file byte for byte, under two lines that name its source;
 * - `test`: the app's jest test as vitest runs it (`asVitest`), under the same lines;
 * - `raw`: a file with no room for a line of its own (JSON), byte for byte.
 */

/** The story: `npm run story`. */
export const STORY = [
  ["src/story/types.ts", "src/story/types.ts", "copy"],
  ["src/story/valley.ts", "src/story/valley.ts", "copy"],
  ["src/story/unlocks.ts", "src/story/unlocks.ts", "copy"],
  ["src/story/progress.ts", "src/story/progress.ts", "copy"],
  ["src/story/check.ts", "src/story/check.ts", "copy"],
  ["src/story/tell.ts", "src/story/tell.ts", "copy"],
  ["src/story/index.ts", "src/story/index.ts", "copy"],
  ["src/story/walk.ts", "src/features/story/walk.ts", "copy"],
  ["src/story/story.test.ts", "src/story/story.test.ts", "test"],
  ["src/story/tell.test.ts", "src/story/tell.test.ts", "test"],
  ["src/story/valley.test.ts", "src/story/valley.test.ts", "test"],
  ["src/story/unlocks.test.ts", "src/story/unlocks.test.ts", "test"],
  ["src/story/progress.test.ts", "src/story/progress.test.ts", "test"],
  ["src/story/walk.test.ts", "src/features/story/walk.test.ts", "test"],
  ["src/story/frank.en.json", "src/story/frank.en.json", "raw"],
  ["src/story/frank.it.json", "src/story/frank.it.json", "raw"],
].map(([web, app, kind]) => ({ web, app, kind, by: "story" }));

/** Pure modules the two apps share as they are: `npm run twins`. */
export const TWINS = [
  ["src/lib/islandPicture.ts", "src/lib/islandPicture.ts", "copy"],
].map(([web, app, kind]) => ({ web, app, kind, by: "twins" }));

export const COPIES = [...STORY, ...TWINS];

const header = (entry) =>
  `// Copied from brain-trails-app/${entry.app} by \`npm run ${entry.by}\`: the app is the source.\n` +
  `// Never edited here.\n`;

/**
 * A test of the app's (jest) as vitest runs it: the names jest gives without asking are
 * asked for, and what reads the design's original drawings, which are not brought here,
 * is left in the app.
 */
export function asVitest(text) {
  const originals = text.indexOf("/** Node's own modules, asked of jest");
  const body = originals < 0 ? text : `${text.slice(0, originals).trimEnd()}\n`;
  const used = ["afterEach", "beforeEach", "describe", "expect", "it", "test"]
    .filter((name) =>
      new RegExp(`(^|[^.\\w])${name}(\\.\\w+)?\\(`, "m").test(body)
    )
    .concat(/\bjest\./.test(body) ? ["vi"] : []);
  return (
    `import { ${used.join(", ")} } from "vitest";\n` +
    body.replace(/\bjest\./g, "vi.")
  );
}

/** What a copy holds here, given the app's file. */
export function rendered(entry, text) {
  if (entry.kind === "raw") return text;
  return header(entry) + (entry.kind === "test" ? asVitest(text) : text);
}
