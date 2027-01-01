/**
 * The Android app's file, behind a password: the encrypted parts under
 * `public/downloads/android/` are fetched and opened in the browser with a key made from
 * the password, which is never sent anywhere. The format and its reasons are in
 * `scripts/protect-download.mjs`, which writes them.
 *
 * The app on a phone reads the same manifest to say that a newer version is here
 * (`src/lib/update.ts` in brain-trails-app): `name` stays `BrainTrails-<version>.apk`.
 */
import type { components } from "@/lib/api-types";

const BASE = "/downloads/android/";
const CHECK_WORD = "lumentis-download";
const CHECK_COUNTER = 0xffffffff;

export interface AppFile {
  name: string;
  bytes: number;
  type: string;
  kdf: { hash: string; iterations: number; salt: string };
  /** 8 random bytes, base64: the first part of every nonce. */
  nonce: string;
  check: string;
  parts: { file: string; bytes: number }[];
}

/** What is there to download now; null when nothing is. */
export async function fetchAppFile(): Promise<AppFile | null> {
  const response = await fetch(`${BASE}manifest.json`, { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("manifest");
  return (await response.json()) as AppFile;
}

/** "0.5.0" out of "BrainTrails-0.5.0.apk". */
export function versionOf(file: AppFile): string {
  return /-(\d+(?:\.\d+)*)\.apk$/.exec(file.name)?.[1] ?? file.name;
}

/** Only letters and digits count, in any case: the rule of the script that encrypts. */
export function normalise(password: string): string {
  return password.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const bytesOf = (base64: string) =>
  Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

function nonceFor(file: AppFile, counter: number): Uint8Array<ArrayBuffer> {
  const nonce = new Uint8Array(12);
  nonce.set(bytesOf(file.nonce));
  new DataView(nonce.buffer).setUint32(8, counter);
  return nonce;
}

function open(
  key: CryptoKey,
  file: AppFile,
  counter: number,
  aad: string,
  sealed: BufferSource
): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: nonceFor(file, counter),
      additionalData: new TextEncoder().encode(aad),
    },
    key,
    sealed
  );
}

/**
 * The key this password makes, or null when it does not open this file: told from one
 * small word, before anything is downloaded. Slow on purpose (`kdf.iterations`).
 */
export async function keyFor(
  password: string,
  file: AppFile
): Promise<CryptoKey | null> {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(normalise(password)),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: file.kdf.hash,
      salt: bytesOf(file.kdf.salt),
      iterations: file.kdf.iterations,
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  try {
    const word = await open(
      key,
      file,
      CHECK_COUNTER,
      "check",
      bytesOf(file.check)
    );
    return new TextDecoder().decode(word) === CHECK_WORD ? key : null;
  } catch {
    return null;
  }
}

/**
 * Fetch and open the parts still missing from `done`, in order. `done` is the caller's
 * and is filled as they come: after a lost connection the same call goes on from there.
 * `onProgress` hears the share downloaded, 0 to 1. Throws when a part does not arrive
 * whole or is not the part the manifest means.
 */
export async function download(
  key: CryptoKey,
  file: AppFile,
  done: ArrayBuffer[],
  onProgress: (share: number) => void
): Promise<Blob> {
  for (let i = done.length; i < file.parts.length; i += 1) {
    onProgress(i / file.parts.length);
    const response = await fetch(BASE + file.parts[i].file);
    if (!response.ok) throw new Error("part");
    const sealed = await response.arrayBuffer();
    done.push(
      await open(key, file, i, `${file.name}|${i}|${file.parts.length}`, sealed)
    );
  }
  onProgress(1);
  return new Blob(done, { type: file.type });
}

/**
 * Tell the backend that the app was saved, so that it can be counted: which version, and
 * nothing about who. Sent without the sign-in cookie even when there is one. Nobody waits
 * for it, and whatever goes wrong (an older backend, no network) is not said to anyone.
 */
export function countDownload(file: AppFile): void {
  const body: components["schemas"]["AppDownloadIn"] = {
    platform: "android",
    version: versionOf(file),
  };
  void fetch("/api/backend/app-downloads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    credentials: "omit",
    keepalive: true,
  }).catch(() => undefined);
}
