/**
 * The app has two faces and a mono (docs/DESIGN.md, "Type"), loaded in one place and
 * named only through the tokens. This holds the rule: a third face cannot arrive by a
 * loader somewhere else or by a family written into a stylesheet or a style. And each
 * room keeps to its own: the person's has one face in two weights, the desk a serif for
 * its titles.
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

  it("are three: a sans for everything, a serif for the desk's titles, a mono", () => {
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
            !/^(inherit|var\(--(font-(sans|mono|display)|g-sans)\)( !important)?)$/.test(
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
        .filter((value) => !/^var\(--(font-|g-sans)/.test(value))
        .map((value) => `${rel(path)}: ${value}`)
    );
    expect(strays).toEqual([]);
  });
});

describe("each room's faces", () => {
  const css = readFileSync(join(SRC, "app/glass.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    ""
  );
  const desk = css.indexOf('[data-skin="clinic"] {');
  /** Every `selector { body }` of a piece of the file, nested ones included. */
  const rules = (text: string) =>
    [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selector: m[1].trim().replace(/\s+/g, " "),
      body: m[2],
    }));

  it("the person's room has one: a title is larger and bold, never a serif", () => {
    expect(desk).toBeGreaterThan(0);
    const room = css.slice(0, desk);
    // the serif's token is never read there, and the room has no token for a second face
    expect(room).not.toMatch(/--font-display|--font-title|--g-serif/);
    const families = rules(room)
      .flatMap((r) => [...r.body.matchAll(/font-family:\s*([^;]+);/g)])
      .map((m) => m[1].trim());
    expect(families.length).toBeGreaterThan(1);
    expect(new Set(families)).toEqual(new Set(["var(--g-sans)"]));
    expect(room).toMatch(/--g-sans:\s*var\(--font-sans\);/);
    // its titles: the same face, in the bold
    const title = rules(room).find((r) =>
      /^\.g-title,\s*\.g-heading$/.test(r.selector)
    );
    expect(title?.body).toMatch(/font-family:\s*var\(--g-sans\)/);
    expect(title?.body).toMatch(/font-weight:\s*700/);
  });

  it("the person's room has two weights, whatever a class asks for", () => {
    const room = css.slice(0, desk);
    expect(room).toMatch(/--font-weight-medium:\s*700;/);
    expect(room).toMatch(/--font-weight-semibold:\s*700;/);
    const weights = new Set(
      [...room.matchAll(/font-weight:\s*(\d+)/g)].map((m) => m[1])
    );
    expect([...weights]).toEqual(["700"]);
  });

  it("titles written for the desk are in the room's face inside it", () => {
    const override = rules(css).find(
      (r) =>
        r.selector ===
        '[data-skin="glass"] :is(.type-display, .type-title, .type-heading)'
    );
    expect(override?.body).toMatch(/font-family:\s*var\(--g-sans\)/);
  });

  it("no screen of the person's room asks for the serif by a class or a style", () => {
    const rooms = [
      "components/glass",
      "components/today",
      "components/path",
      "components/me",
      "components/moments",
      "components/notices",
      "components/trails",
      "components/training",
      "components/shell/GlassShell.tsx",
    ];
    const strays = rooms
      .flatMap((room) =>
        room.endsWith(".tsx")
          ? [join(SRC, room)]
          : files(join(SRC, room), /\.tsx$/)
      )
      .filter((path) =>
        /font-display|font-serif|--font-title|g-serif/.test(
          readFileSync(path, "utf8")
        )
      );
    expect(strays.map(rel)).toEqual([]);
  });

  it("the desk keeps its serif for titles and its three weights", () => {
    const clinic = rules(css.slice(desk));
    const title = clinic.find(
      (r) =>
        r.selector === '[data-skin="clinic"] :is(.type-title, .type-display)'
    );
    expect(title?.body).toMatch(/font-family:\s*var\(--font-display\)/);
    expect(title?.body).toMatch(/font-weight:\s*600/);
    const scope = css.slice(desk, css.indexOf("}", desk));
    expect(scope).toMatch(/--font-weight-bold:\s*600;/);
    const globals = readFileSync(join(SRC, "app/globals.css"), "utf8");
    expect(globals).toMatch(
      /--font-display:\s*var\(--font-title\), Georgia, "Times New Roman", serif;/
    );
  });
});
