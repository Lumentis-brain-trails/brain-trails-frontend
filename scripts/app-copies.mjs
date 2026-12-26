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

/**
 * Pure modules the two apps share as they are: `npm run twins`. A fourth field names
 * what is written differently on the way: an import's path, where the app keeps a
 * module in another folder than this site does.
 */
const FLAT = [["@/features/island/flat", "@/components/island/flat"]];
/** The notes are read by pages drawn on the server first, where nothing is held. */
const ON_SERVER = [
  [
    "useSyncExternalStore(subscribe, () => version);",
    "useSyncExternalStore(\n    subscribe,\n    () => version,\n    () => 0\n  );",
  ],
];
/** The app's test says who is here with a door of its own (`src/lib/whose.ts`). */
const WHO_IS_HERE = [
  [
    'import { setAccountHere } from "@/lib/whose";',
    'import { keepAccount } from "@/lib/whose";\n\n' +
      "const setAccountHere = (account: string) =>\n  keepAccount({ account, open: false });",
  ],
];
/** A drawing in `react-native-svg`'s tags, which are the browser's with a capital. */
const PLAIN_SVG = [
  ['import { Circle, Ellipse, G, Path, Rect } from "react-native-svg";\n', ""],
  ...["Circle", "Ellipse", "G", "Path", "Rect"].flatMap((tag) => [
    [`<${tag} `, `<${tag.toLowerCase()} `],
    [`<${tag}\n`, `<${tag.toLowerCase()}\n`],
    [`<${tag}>`, `<${tag.toLowerCase()}>`],
    [`</${tag}>`, `</${tag.toLowerCase()}>`],
  ]),
];
export const TWINS = [
  ["src/lib/islandPicture.ts", "src/lib/islandPicture.ts", "copy"],
  // the island from above as shapes: the walk's ground where there is no picture
  ["src/components/island/flat.ts", "src/features/island/flat.ts", "copy"],
  // rounds and levels of free play that could not be sent, kept until they can
  ["src/lib/roundOutbox.ts", "src/lib/roundOutbox.ts", "copy"],
  // the person's own notes beside the story's pages, kept here until they are sent
  ["src/lib/storyNotes.ts", "src/lib/storyNotes.ts", "copy", ON_SERVER],
  [
    "src/lib/storyNotes.test.ts",
    "src/lib/storyNotes.test.ts",
    "test",
    WHO_IS_HERE,
  ],
  // where an interrupted session of the day goes on from
  ["src/lib/sessionPlace.ts", "src/lib/sessionPlace.ts", "copy"],
  [
    "src/lib/sessionPlace.test.ts",
    "src/lib/sessionPlace.test.ts",
    "test",
    WHO_IS_HERE,
  ],
  // the coins of the games that are first try-outs
  [
    "src/components/coins/trialArt.tsx",
    "src/components/coins/trialArt.tsx",
    "copy",
    PLAIN_SVG,
  ],
  // how the valley's map is moved and enlarged, as numbers
  ["src/components/story/zoom.ts", "src/features/story/zoom.ts", "copy"],
  [
    "src/components/story/zoom.test.ts",
    "src/features/story/zoom.test.ts",
    "test",
  ],
  // the trail to the flag: neurofeedback as a walk (docs/APP-PARITY.md)
  ["src/lib/hike/block.ts", "src/lib/hike/block.ts", "copy"],
  ["src/lib/hike/ground.ts", "src/lib/hike/ground.ts", "copy"],
  ["src/lib/hike/trail.ts", "src/lib/hike/trail.ts", "copy"],
  ["src/lib/hike/walk.ts", "src/lib/hike/walk.ts", "copy"],
  ["src/lib/hike/run.ts", "src/lib/hike/run.ts", "copy"],
  ["src/lib/hike/trail.test.ts", "src/lib/hike/trail.test.ts", "test"],
  ["src/lib/hike/walk.test.ts", "src/lib/hike/walk.test.ts", "test"],
  ["src/lib/live/position.ts", "src/lib/live/position.ts", "copy"],
  ["src/lib/live/wire.ts", "src/lib/live/wire.ts", "copy"],
  ["src/lib/live/position.test.ts", "src/lib/live/position.test.ts", "test"],
  ["src/components/hike/scene.ts", "src/features/hike/scene.ts", "copy", FLAT],
  // the app's test world, as far as the walk's tests here stand on it: an invented
  // island and map, and a live room in memory. Imported by tests only
  ["src/bench/island.ts", "src/bench/island.ts", "copy"],
  ["src/bench/landscape.ts", "src/bench/landscape.ts", "copy"],
  ["src/bench/liveRoom.ts", "src/bench/liveRoom.ts", "copy"],
].map(([web, app, kind, swap = []]) => ({ web, app, kind, swap, by: "twins" }));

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
    body
      .replace(/\bjest\./g, "vi.")
      // the one option of the clocks that the two name differently
      .replace(/\{ advanceTimers: true \}/g, "{ shouldAdvanceTime: true }")
  );
}

/** What a copy holds here, given the app's file. */
export function rendered(entry, text) {
  if (entry.kind === "raw") return text;
  let body = entry.kind === "test" ? asVitest(text) : text;
  for (const [from, to] of entry.swap ?? []) body = body.replaceAll(from, to);
  return header(entry) + body;
}
