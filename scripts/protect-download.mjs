#!/usr/bin/env node
/**
 * Protect the Android file for the password page (`/download`).
 *
 * This repository is public and `public/` is served to anybody, so a file "behind a password" cannot
 * be a file nobody can fetch. Instead the file is encrypted with a
 * key made from the password, and only the encrypted parts are published. The page asks
 * for the password, fetches the parts, decrypts them in the browser and hands over the
 * file. Without the password the parts are noise, wherever they are copied.
 *
 * Format (public/downloads/<slug>/manifest.json, read by src/lib/download.ts):
 *   key    PBKDF2-HMAC-SHA-256 of the password (its letters and digits, lower case:
 *          dashes, spaces and capitals typed or left out make no difference),
 *          `kdf.iterations` rounds, `kdf.salt`: 32 bytes, used as an AES-256-GCM key
 *   part i AES-GCM, nonce = `nonce` (8 random bytes) + i as 4 bytes big-endian,
 *          additional data "<name>|<i>|<count>", so parts cannot be swapped or dropped;
 *          the file holds the ciphertext followed by the 16-byte tag
 *   check  the word "lumentis-download" encrypted the same way with counter 0xffffffff
 *          and additional data "check": the page tells a wrong password from it at once
 *
 * The password lives in `.env-download-apk` (DOWNLOAD_APK_PASSWORD=...), which git
 * ignores and Vercel therefore never sees. Changing it means running `protect` again.
 *
 * Usage, from the repository root:
 *   node scripts/protect-download.mjs password            write a new password, if none yet
 *   node scripts/protect-download.mjs protect <file> <slug> [--label "..."] [--name file.apk]
 *   node scripts/protect-download.mjs verify <slug> [<file>]   decrypt and compare
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  pbkdf2Sync,
  randomBytes,
  randomInt,
} from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The site's root and the password file; both can be moved, which the self-test does. */
const ROOT =
  process.env.DOWNLOAD_ROOT ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE =
  process.env.DOWNLOAD_ENV_FILE ?? path.join(ROOT, ".env-download-apk");
const ENV_NAME = "DOWNLOAD_APK_PASSWORD";
const ITERATIONS = 600_000;
const PART_BYTES = 4 * 1024 * 1024;
const CHECK_WORD = "lumentis-download";
const CHECK_COUNTER = 0xffffffff;
/** Letters and digits that are not mistaken for one another when typed on a phone. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** The password as the page will read it: only letters and digits count, in any case. */
export function normalise(password) {
  return password.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function readPassword() {
  if (!existsSync(ENV_FILE))
    fail(`no ${path.basename(ENV_FILE)}: run "password" first`);
  const line = readFileSync(ENV_FILE, "utf8")
    .split("\n")
    .find((l) => l.startsWith(`${ENV_NAME}=`));
  const value = normalise((line ?? "").slice(ENV_NAME.length + 1));
  if (value.length < 12)
    fail(`${ENV_NAME} in ${path.basename(ENV_FILE)} is missing or too short`);
  return value;
}

function newPassword() {
  if (existsSync(ENV_FILE))
    fail(
      `${path.basename(ENV_FILE)} is already there: delete it to make another`
    );
  const groups = Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
      ""
    )
  );
  writeFileSync(
    ENV_FILE,
    `# The password of https://www.braintrails.online/download. Not in git, not on the site.\n` +
      `# After changing it: node scripts/protect-download.mjs protect <file> <slug>\n` +
      `${ENV_NAME}=${groups.join("-")}\n`,
    { mode: 0o600 }
  );
  console.log(
    `written ${path.basename(ENV_FILE)} (the password is not printed)`
  );
}

const keyFrom = (password, salt, iterations) =>
  pbkdf2Sync(password, salt, iterations, 32, "sha256");

function nonceFor(prefix, counter) {
  const nonce = Buffer.alloc(12);
  prefix.copy(nonce, 0);
  nonce.writeUInt32BE(counter, 8);
  return nonce;
}

function seal(key, nonce, aad, plain) {
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(aad));
  return Buffer.concat([
    cipher.update(plain),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

function open(key, nonce, aad, sealed) {
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  return Buffer.concat([
    decipher.update(sealed.subarray(0, sealed.length - 16)),
    decipher.final(),
  ]);
}

function protect(file, slug, options) {
  if (!/^[a-z0-9-]+$/.test(slug))
    fail("the slug is lower-case letters, digits and dashes");
  const plain = readFileSync(file);
  const name = options.name ?? path.basename(file);
  const password = readPassword();
  const salt = randomBytes(32);
  const prefix = randomBytes(8);
  const key = keyFrom(password, salt, ITERATIONS);
  const dir = path.join(ROOT, "public", "downloads", slug);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const count = Math.ceil(plain.length / PART_BYTES);
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const sealed = seal(
      key,
      nonceFor(prefix, i),
      `${name}|${i}|${count}`,
      plain.subarray(i * PART_BYTES, (i + 1) * PART_BYTES)
    );
    const partName = `part-${String(i).padStart(3, "0")}.bin`;
    writeFileSync(path.join(dir, partName), sealed);
    parts.push({ file: partName, bytes: sealed.length });
  }
  const manifest = {
    version: 1,
    name,
    label: options.label ?? name,
    bytes: plain.length,
    sha256: createHash("sha256").update(plain).digest("hex"),
    type: options.type ?? "application/vnd.android.package-archive",
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: ITERATIONS,
      salt: salt.toString("base64"),
    },
    nonce: prefix.toString("base64"),
    check: seal(
      key,
      nonceFor(prefix, CHECK_COUNTER),
      "check",
      Buffer.from(CHECK_WORD)
    ).toString("base64"),
    parts,
  };
  writeFileSync(
    path.join(dir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`
  );
  console.log(
    `downloads/${slug}: ${count} parts, ${plain.length} bytes of ${name}`
  );
}

function verify(slug, file) {
  const dir = path.join(ROOT, "public", "downloads", slug);
  const manifest = JSON.parse(
    readFileSync(path.join(dir, "manifest.json"), "utf8")
  );
  const key = keyFrom(
    readPassword(),
    Buffer.from(manifest.kdf.salt, "base64"),
    manifest.kdf.iterations
  );
  const prefix = Buffer.from(manifest.nonce, "base64");
  let plain;
  try {
    const word = open(
      key,
      nonceFor(prefix, CHECK_COUNTER),
      "check",
      Buffer.from(manifest.check, "base64")
    );
    if (word.toString() !== CHECK_WORD) throw new Error("check");
    plain = Buffer.concat(
      manifest.parts.map((part, i) =>
        open(
          key,
          nonceFor(prefix, i),
          `${manifest.name}|${i}|${manifest.parts.length}`,
          readFileSync(path.join(dir, part.file))
        )
      )
    );
  } catch {
    fail(
      `downloads/${slug} does not open with the password in ${path.basename(ENV_FILE)}`
    );
  }
  const sha = createHash("sha256").update(plain).digest("hex");
  if (sha !== manifest.sha256 || plain.length !== manifest.bytes)
    fail("the decrypted file is not the one in the manifest");
  if (file && !readFileSync(file).equals(plain))
    fail(`the decrypted file differs from ${file}`);
  const stray = readdirSync(dir).filter(
    (f) => f !== "manifest.json" && !manifest.parts.some((p) => p.file === f)
  );
  if (stray.length)
    fail(`files the manifest does not name: ${stray.join(", ")}`);
  console.log(
    `downloads/${slug} opens: ${manifest.name}, ${plain.length} bytes, sha256 ${sha.slice(0, 12)}…`
  );
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function flags(args) {
  const out = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i].startsWith("--") || args[i + 1] === undefined)
      fail(`unexpected ${args[i]}`);
    out[args[i].slice(2)] = args[i + 1];
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "password") newPassword();
  else if (command === "protect" && rest.length >= 2)
    protect(rest[0], rest[1], flags(rest.slice(2)));
  else if (command === "verify" && rest.length >= 1) verify(rest[0], rest[1]);
  else
    fail(
      "usage: protect-download.mjs password | protect <file> <slug> [--label ..] [--name ..] | verify <slug> [<file>]"
    );
}
