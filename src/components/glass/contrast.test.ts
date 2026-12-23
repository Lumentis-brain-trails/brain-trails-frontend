/**
 * Whatever hour it is, the words can be read (docs/DESIGN.md, "The glass look").
 *
 * The colours are read from `glass.css` itself. A panel is see-through, so its colour
 * depends on what is behind it: every text is measured with the panel laid over each
 * colour of each landscape, the lightest and the darkest included. Blur only mixes those
 * colours, so no real screen is worse than the worst case here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { HUES } from "@/components/coins/games";
import { SKIES } from "./sky";

const css = readFileSync(
  path.resolve(__dirname, "../../app/glass.css"),
  "utf8"
).replace(/\/\*[\s\S]*?\*\//g, "");

type Vars = Record<string, string>;
type Rgb = [number, number, number];

/** The `--name: value` pairs of the rule whose selector, without spaces, is `selector`. */
function rule(selector: string): Vars {
  const bare = (s: string) => s.replace(/\s+/g, "");
  for (const [, found, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (bare(found) !== bare(selector)) continue;
    return Object.fromEntries(
      [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [
        m[1],
        m[2].trim(),
      ])
    );
  }
  throw new Error(`no rule for ${selector}`);
}

function parse(color: string): { rgb: Rgb; alpha: number } {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (hex)
    return {
      rgb: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb,
      alpha: 1,
    };
  const [r, g, b, alpha] = color.match(/[\d.]+/g)!.map(Number);
  return { rgb: [r, g, b], alpha };
}

/** `saturate()` as the filter does it, on what is behind the glass. */
function saturate([r, g, b]: Rgb, s: number): Rgb {
  const grey = 0.213 * r + 0.715 * g + 0.072 * b;
  return [r, g, b].map((v) =>
    Math.min(255, Math.max(0, grey + (v - grey) * s))
  ) as Rgb;
}

function over(color: string, behind: Rgb): Rgb {
  const { rgb, alpha } = parse(color);
  return rgb.map((v, i) => v * alpha + behind[i] * (1 - alpha)) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const between = (a: string, b: string) => contrast(parse(a).rgb, parse(b).rgb);

const G = '[data-skin="glass"]';
const DARK = `${G}[data-light="evening"], [data-theme="dark"] ${G}:not([data-light="day"])`;
const day = rule(G);
const evening = { ...day, ...rule(DARK) };
const SATURATION = Number(/saturate\(([\d.]+)\)/.exec(day["--g-blur"])![1]);

const LIGHTS = [
  { light: "day", tokens: day },
  { light: "evening", tokens: evening },
] as const;

function skyOf(light: string, sky: string): Vars {
  const own = rule(`${G} [data-sky="${sky}"]`);
  if (light === "day") return own;
  return {
    ...own,
    ...rule(`:is(${DARK}) [data-sky]`),
    ...rule(`:is(${DARK}) [data-sky="${sky}"]`),
  };
}

/** The worst contrast of `text` on `panel`, over every colour of a landscape. */
function worst(text: string, panel: string, sky: Vars): number {
  const behind = ["--sky", "--sky-far", "--hill", "--meadow", "--sun"].map(
    (k) => saturate(parse(sky[k]).rgb, SATURATION)
  );
  return Math.min(
    ...behind.map((b) => contrast(parse(text).rgb, over(panel, b)))
  );
}

describe.each(LIGHTS)("$light", ({ light, tokens: t }) => {
  test.each(SKIES)("text on every panel over the %s sky", (name) => {
    const sky = skyOf(light, name);
    for (const panel of ["--g-panel", "--g-panel-strong", "--g-ghost"])
      for (const text of ["--g-ink", "--g-ink-2", "--g-strong", "--g-warm"])
        expect(
          worst(t[text], t[panel], sky),
          `${text} on ${panel}`
        ).toBeGreaterThanOrEqual(7);
  });

  test.each(SKIES)("titles straight on the %s sky", (name) => {
    const sky = skyOf(light, name);
    expect(between(sky["--on-sky"], sky["--sky"])).toBeGreaterThanOrEqual(4.5);
    // the far hill is behind the figure; a large title may still touch it
    expect(between(sky["--on-sky"], sky["--sky-far"])).toBeGreaterThanOrEqual(
      3
    );
  });

  test("solid panels, buttons and the place one is in", () => {
    for (const text of ["--g-ink", "--g-ink-2", "--g-strong", "--g-warm"])
      expect(between(t[text], t["--g-solid"]), text).toBeGreaterThanOrEqual(7);
    for (const end of ["--g-main-a", "--g-main-b", "--g-active"]) {
      const label = end === "--g-active" ? "--g-on-active" : "--g-on-main";
      expect(between(t[label], t[end]), end).toBeGreaterThanOrEqual(7);
    }
    for (const end of ["--g-sun-a", "--g-sun-b"])
      expect(between("#17302c", t[end]), end).toBeGreaterThanOrEqual(7);
    expect(between(t["--g-ink"], t["--g-field"])).toBeGreaterThanOrEqual(7);
    // the edge of a field or an empty day is not text: 3:1
    expect(between(t["--g-control"], t["--g-field"])).toBeGreaterThanOrEqual(3);
  });
});

test("the paper tones keep dark ink", () => {
  for (const tone of ["--g-tone-sun", "--g-tone-leaf", "--g-tone-cream"])
    for (const ink of ["--g-ink", "--g-strong"])
      expect(between(day[ink], day[tone]), tone).toBeGreaterThanOrEqual(7);
});

test("what is written on a game's colour, and the numbers on its paper", () => {
  for (const [name, hue] of Object.entries(HUES)) {
    expect(between(hue.on, hue.main), name).toBeGreaterThanOrEqual(4.5);
    expect(between(hue.ink, hue.tint), name).toBeGreaterThanOrEqual(7);
  }
});

test("nothing in the file reaches outside its scopes", () => {
  let depth = 0;
  let selector = "";
  const top: string[] = [];
  for (const c of css) {
    if (c === "{") {
      if (depth === 0) top.push(selector.trim());
      depth++;
      selector = "";
    } else if (c === "}") {
      depth--;
      selector = "";
    } else selector += c;
  }
  const inside = [
    ...css.matchAll(/@(?:layer|media|supports)[^{]*\{\s*([^{]+)\{/g),
  ].map((m) => m[1].trim());
  const selectors = [...top.filter((s) => !s.startsWith("@")), ...inside];
  expect(selectors.length).toBeGreaterThan(20);
  for (const s of selectors)
    expect(s, s).toMatch(/\[data-skin="(glass|clinic)"\]/);
});
