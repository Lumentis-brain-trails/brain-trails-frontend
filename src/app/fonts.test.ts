/**
 * The app has two faces and a mono (docs/DESIGN.md, "Type"), loaded in one place and
 * named only through the tokens. This holds the rule: a third face cannot arrive by a
 * loader somewhere else or by a family written into a stylesheet or a style.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

/** Every file under `src` with one of the extensions, tests left out. */
function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path, ext);
    return ext.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
  });
}

const rel = (path: string) => path.slice(SRC.length + 1);

describe("the app's faces", () => {
  it("are loaded in one place", () => {
    const loaders = files(SRC, /\.tsx?$/).filter((path) =>
      /from "next\/font\//.test(readFileSync(path, "utf8"))
    );
    expect(loaders.map(rel)).toEqual(["app/fonts.ts"]);
  });

  it("are three: a serif for titles, a sans for the rest, its mono", () => {
    const source = readFileSync(join(SRC, "app/fonts.ts"), "utf8");
    const called = [...source.matchAll(/= (\w+)\(\{/g)].map((m) => m[1]);
    expect(called.sort()).toEqual([
      "Atkinson_Hyperlegible_Mono",
      "Atkinson_Hyperlegible_Next",
      "Source_Serif_4",
    ]);
  });

  it("are named in stylesheets only through the tokens", () => {
    const strays = files(SRC, /\.css$/).flatMap((path) =>
      [...readFileSync(path, "utf8").matchAll(/font-family:\s*([^;]+);/g)]
        .map((m) => m[1].trim())
        .filter(
          (value) =>
            !/^(inherit|var\(--(font-(sans|mono|display)|g-(sans|serif))\)( !important)?)$/.test(
              value
            )
        )
        .map((value) => `${rel(path)}: ${value}`)
    );
    expect(strays).toEqual([]);
  });

  it("are never written into a style", () => {
    const strays = files(SRC, /\.tsx$/).flatMap((path) =>
      [...readFileSync(path, "utf8").matchAll(/fontFamily:\s*"([^"]+)"/g)]
        .map((m) => m[1])
        .filter((value) => !/^var\(--(font-|g-s)/.test(value))
        .map((value) => `${rel(path)}: ${value}`)
    );
    expect(strays).toEqual([]);
  });
});
