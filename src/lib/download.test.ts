// @vitest-environment node
/** The page's half of the password download against the files the script really writes. */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import {
  type AppFile,
  download,
  fetchAppFile,
  keyFor,
  versionOf,
} from "./download";

const PASSWORD = "abcd-efgh-jkmn-pqrs";
const original = randomBytes(5 * 1024 * 1024 + 17); // two parts
let root: string;
let broken: string | null = null;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "bt-download-"));
  const env = path.join(root, ".env");
  writeFileSync(env, `DOWNLOAD_APK_PASSWORD=${PASSWORD}\n`);
  const apk = path.join(root, "app.apk");
  writeFileSync(apk, original);
  execFileSync(
    process.execPath,
    [
      "scripts/protect-download.mjs",
      "protect",
      apk,
      "android",
      "--name",
      "BrainTrails-0.5.0.apk",
    ],
    { env: { ...process.env, DOWNLOAD_ROOT: root, DOWNLOAD_ENV_FILE: env } }
  );
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith(broken ?? "\0")
      ? new Response(null, { status: 503 })
      : new Response(readFileSync(path.join(root, "public", url)))
  );
});
afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(root, { recursive: true, force: true });
});

test("the password opens the file, however it is typed; another does not", async () => {
  const file = (await fetchAppFile()) as AppFile;
  expect(versionOf(file)).toBe("0.5.0");
  expect(await keyFor(`${PASSWORD}x`, file)).toBeNull();
  const key = await keyFor(" ABCD efgh jkmn PQRS ", file);
  const heard: number[] = [];
  const blob = await download(key!, file, [], (s) => heard.push(s));
  expect(Buffer.from(await blob.arrayBuffer()).equals(original)).toBe(true);
  expect(heard).toEqual([0, 0.5, 1]);
});

test("a lost connection loses nothing: the next try goes on from there", async () => {
  const file = (await fetchAppFile()) as AppFile;
  const key = await keyFor(PASSWORD, file);
  const done: ArrayBuffer[] = [];
  broken = "part-001.bin";
  await expect(download(key!, file, done, () => {})).rejects.toThrow("part");
  expect(done).toHaveLength(1);
  broken = null;
  const blob = await download(key!, file, done, () => {});
  expect(blob.size).toBe(original.length);
});

test("nothing published is nothing to download, not an error", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  expect(await fetchAppFile()).toBeNull();
});
