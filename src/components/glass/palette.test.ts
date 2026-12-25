/**
 * The Lumentis palette (docs/DESIGN.md, "The palette"): the person's room paints with
 * its named colours and their transparencies, and with nothing else. `tokens.ts` names
 * them, `glass.css` declares them; this holds the two together, and the palette to its
 * rule: no red.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { PALETTE, type PaletteName, SCENES, SCENES_ORDER } from "./tokens";

const file = readFileSync(
  path.resolve(__dirname, "../../app/glass.css"),
  "utf8"
).replace(/\/\*[\s\S]*?\*\//g, "");
// the person's room: everything before the clinic's own section of the file
const glass = file.slice(0, file.indexOf('[data-skin="clinic"] {'));

const kebab = (name: string) =>
  name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The `--p-*` declarations of the stylesheet, by name. */
const declared = Object.fromEntries(
  [...glass.matchAll(/--p-([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [
    m[1],
    m[2].toLowerCase(),
  ])
);

/** Red, green and blue of a hex colour, 0 to 255. */
const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe("the palette", () => {
  test("is declared in the stylesheet with the names and values of the tokens", () => {
    expect(declared).toEqual(
      Object.fromEntries(
        Object.entries(PALETTE).map(([name, hex]) => [kebab(name), hex])
      )
    );
  });

  test("is the only source of colour in the person's room", () => {
    // outside the palette's own declarations no colour is written out, but as a
    // transparency of one of them
    const rest = glass.replace(/--p-[\w-]+:\s*#[0-9a-f]{6};/gi, "");
    expect(rest.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
    const known = new Set(
      Object.values(PALETTE).map((hex) => channels(hex).join(","))
    );
    const written = [...rest.matchAll(/rgba?\(([^)]+)\)/g)].map((m) =>
      m[1]
        .split(",")
        .slice(0, 3)
        .map((v) => v.trim())
        .join(",")
    );
    expect(written.length).toBeGreaterThan(10);
    for (const rgb of written) expect(known.has(rgb), `rgb(${rgb})`).toBe(true);
  });

  test("has no red: red beside green is lost on many eyes", () => {
    for (const [name, hex] of Object.entries(PALETTE)) {
      const [r, g, b] = channels(hex).map((v) => v / 255);
      // a red: far more red than green, and little blue
      const red = r > 0.6 && g < 0.35 && b < 0.4;
      expect(`${name} ${red}`).toBe(`${name} false`);
    }
  });

  test("tells something new and a problem in amber", () => {
    for (const name of ["warm", "alarm"] as const) {
      const [r, g, b] = channels(PALETTE[name]);
      // amber: red over green over blue, with the green well there
      expect(r > g && g > b, name).toBe(true);
      expect(g / r, name).toBeGreaterThan(0.5);
    }
    expect(glass).toMatch(/--g-warm:\s*var\(--p-warm\)/);
    expect(glass).toMatch(/--g-news:\s*var\(--p-alarm\)/);
    expect(glass).toMatch(/\.g-dot\s*\{[^}]*background:\s*var\(--g-news\)/);
  });
});

describe("the three moments", () => {
  /** The values of a rule, by its selector without spaces. */
  function rule(selector: string): Record<string, string> {
    const bare = (s: string) => s.replace(/\s+/g, "");
    for (const [, found, body] of glass.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (bare(found) === bare(selector))
        return Object.fromEntries(
          [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [
            m[1],
            m[2].trim(),
          ])
        );
    throw new Error(`no rule for ${selector}`);
  }
  const G = '[data-skin="glass"]';
  const base = rule(G);
  const LAND = {
    sky: "--sky",
    far: "--sky-far",
    hill: "--hill",
    meadow: "--meadow",
    sun: "--sun",
    onSky: "--on-sky",
  } as const;

  test.each(SCENES_ORDER)(
    "%s paints the whole landscape, in colours of the palette",
    (scene) => {
      const own =
        scene === "morning"
          ? base
          : {
              ...base,
              ...rule(
                `${G}[data-scene="${scene}"], [data-scene="${scene}"] ${G}:not([data-scene])`
              ),
            };
      for (const [part, token] of Object.entries(LAND)) {
        const name: PaletteName = SCENES[scene][part as keyof typeof LAND];
        expect(own[token], `${scene} ${part}`).toBe(`var(--p-${kebab(name)})`);
      }
    }
  );

  test("no screen has a sky of its own", () => {
    // the landscape's colours are set by the moment and by nothing else
    const setters = [...glass.matchAll(/([^{}]+)\{[^{}]*--sky:/g)].map((m) =>
      m[1].trim().replace(/\s+/g, " ")
    );
    expect(setters).toHaveLength(3);
    expect(glass).not.toMatch(/data-sky/);
  });
});
