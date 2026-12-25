/**
 * Whatever moment of the day it is, the words can be read (docs/DESIGN.md, "The glass
 * look").
 *
 * The colours are read from `glass.css` itself. A panel is see-through, so its colour
 * depends on what is behind it: every text is measured with the panel laid over each
 * colour of the landscape, the lightest and the darkest included, in each of the three
 * moments. Blur only mixes those colours, so no real screen is worse than the worst case
 * here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { GAMES, HUES } from "@/components/coins/games";
import { SCENES_ORDER } from "./tokens";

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
const held = (scene: string) =>
  `${G}[data-scene="${scene}"], [data-scene="${scene}"] ${G}:not([data-scene])`;

/** A rule's values with every `var(--name)` replaced by what the name holds. */
function resolved(vars: Vars): Vars {
  const value = (v: string, depth = 0): string =>
    depth > 8
      ? v
      : v.replace(/var\((--[\w-]+)(?:,[^)]*)?\)/g, (whole, name: string) =>
          name in vars ? value(vars[name], depth + 1) : whole
        );
  return Object.fromEntries(
    Object.entries(vars).map(([k, v]) => [k, value(v)])
  );
}

const base = rule(G);
const day = resolved(base);
const night = resolved({ ...base, ...rule(held("night")) });
const SATURATION = Number(/saturate\(([\d.]+)\)/.exec(day["--g-blur"])![1]);

/** Each moment of the day: its landscape, and the paper and ink it is read on. */
const MOMENTS = {
  morning: day,
  sunset: resolved({ ...base, ...rule(held("sunset")) }),
  night,
} as const;

const LAND = ["--sky", "--sky-far", "--hill", "--meadow", "--sun"] as const;
const PANELS = ["--g-panel", "--g-panel-strong", "--g-ghost"] as const;
const TEXTS = ["--g-ink", "--g-ink-2", "--g-strong"] as const;

/** The worst contrast of `text` on `panel`, over every colour of the landscape. */
function worst(text: string, panel: string, t: Vars): number {
  const behind = LAND.map((k) => saturate(parse(t[k]).rgb, SATURATION));
  return Math.min(
    ...behind.map((b) => contrast(parse(text).rgb, over(panel, b)))
  );
}

test("morning and sunset share the day's paper and ink; the night has its own", () => {
  for (const token of [...PANELS, ...TEXTS, "--g-solid", "--g-active"]) {
    expect(MOMENTS.sunset[token], token).toBe(day[token]);
    expect(night[token], token).not.toBe(day[token]);
  }
  // and each moment paints its own landscape
  for (const k of LAND) {
    expect(MOMENTS.sunset[k], k).not.toBe(day[k]);
    expect(night[k], k).not.toBe(day[k]);
  }
});

describe.each(SCENES_ORDER)("%s", (scene) => {
  const t = MOMENTS[scene];

  test("text on every panel, over every colour of the landscape", () => {
    for (const panel of PANELS)
      for (const text of TEXTS)
        expect(
          worst(t[text], t[panel], t),
          `${text} on ${panel}`
        ).toBeGreaterThanOrEqual(7);
  });

  test("titles straight on the sky", () => {
    expect(between(t["--on-sky"], t["--sky"])).toBeGreaterThanOrEqual(4.5);
    // the far hill is behind the figure; a large title may still touch it
    expect(between(t["--on-sky"], t["--sky-far"])).toBeGreaterThanOrEqual(3);
  });

  test("solid panels, buttons and the place one is in", () => {
    for (const text of TEXTS)
      expect(between(t[text], t["--g-solid"]), text).toBeGreaterThanOrEqual(7);
    for (const end of ["--g-main-a", "--g-main-b", "--g-active"]) {
      const label = end === "--g-active" ? "--g-on-active" : "--g-on-main";
      expect(between(t[label], t[end]), end).toBeGreaterThanOrEqual(7);
    }
    for (const end of ["--g-sun-a", "--g-sun-b"])
      expect(between(t["--g-paper-ink"], t[end]), end).toBeGreaterThanOrEqual(
        7
      );
    expect(between(t["--g-ink"], t["--g-field"])).toBeGreaterThanOrEqual(7);
    // the edge of a field or an empty day is not text: 3:1
    expect(between(t["--g-control"], t["--g-field"])).toBeGreaterThanOrEqual(3);
  });

  test("what somebody says: ink on the balloon, whatever is behind it", () => {
    // the balloon is not see-through: the land never mixes into it
    expect(parse(t["--g-balloon"]).alpha).toBe(1);
    expect(between(t["--g-ink"], t["--g-balloon"])).toBeGreaterThanOrEqual(7);
    // its edge is seen on every colour it can be drawn on: by the inked outline, or
    // where the outline is as pale as what is behind (the moon), by the paper itself
    for (const k of LAND)
      expect(
        Math.max(between(t["--g-ink"], t[k]), between(t["--g-balloon"], t[k])),
        k
      ).toBeGreaterThanOrEqual(3);
  });

  test("a problem is a mark and its words: the mark in amber, the words in ink", () => {
    // the exclamation mark on its disc
    expect(between(t["--g-solid"], t["--g-warm"])).toBeGreaterThanOrEqual(4.5);
    // the disc on every panel: a mark, not text
    for (const panel of [...PANELS, "--g-solid"])
      expect(
        worst(t["--g-warm"], t[panel], t),
        `the mark on ${panel}`
      ).toBeGreaterThanOrEqual(3);
  });
});

describe.each(SCENES_ORDER)("the app's own status colours, by %s", (scene) => {
  const t = MOMENTS[scene];
  test("are the room's: words in ink or navy on a pale ground, never red or green", () => {
    for (const [words, ground] of [
      ["--danger", "--danger-soft"],
      ["--warn", "--warn-soft"],
      ["--ok", "--ok-soft"],
    ]) {
      const on = over(t[ground], parse(t["--g-solid"]).rgb);
      expect(
        contrast(parse(t[words]).rgb, on),
        `${words} on ${ground}`
      ).toBeGreaterThanOrEqual(7);
    }
    expect(t["--danger"]).toBe(t["--g-ink"]);
    expect(t["--ok"]).toBe(t["--g-strong"]);
  });
});

test("amber is never the colour of words: a problem's words are in ink", () => {
  // `--g-warm` reads 6:1 on cream, short of what text needs here; it fills a mark
  const asText = /(?<![\w-])color:\s*var\(--g-(warm|news)\)/;
  expect(css).not.toMatch(asText);
});

/** Every rule of the pieces' layer, as its own selector (without `&`) and body. */
const pieces = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].trim(),
  body: m[2],
}));

describe("the paper tones, in every moment", () => {
  const paper = pieces.find((r) =>
    /^\.g-panel:is\(\[data-tone="sun"\]/.test(r.selector)
  )!;
  const own = resolved({
    ...base,
    ...Object.fromEntries(
      [...paper.body.matchAll(/(--g-[\w-]+):\s*([^;]+);/g)].map((m) => [
        m[1],
        m[2].trim(),
      ])
    ),
  });

  test("everything written on them reads", () => {
    for (const tone of ["--g-tone-sun", "--g-tone-leaf", "--g-tone-cream"]) {
      for (const ink of ["--g-ink", "--g-strong", "--g-paper-ink"])
        expect(between(own[ink], day[tone]), tone).toBeGreaterThanOrEqual(7);
      // the quieter ink, for a line under a title
      expect(between(own["--g-ink-2"], day[tone]), tone).toBeGreaterThanOrEqual(
        6
      );
    }
  });

  test("whatever the night changes for text and controls is the day's again", () => {
    // the night's cream ink on a pale card is what this is here for: a token the night
    // redefines and the paper does not take back would be read on paper
    const behindGlass = ["--g-panel", "--g-rim", "--g-shade", "--g-scrim"];
    const changed = Object.keys(rule(held("night"))).filter(
      (k) =>
        k.startsWith("--g-") &&
        !k.startsWith("--g-art-") &&
        !behindGlass.includes(k)
    );
    expect(changed.length).toBeGreaterThan(10);
    for (const token of changed) {
      if (token === "--g-main-rim" || token === "--g-line") continue;
      // a link's navy is too pale on a coloured paper: there it is the ink
      const days = token === "--g-strong" ? "--g-ink" : token;
      expect(own[token], token).toBe(day[days]);
    }
  });

  test("no piece that is a panel at the same time takes its colour from outside", () => {
    // `.g-row { color: inherit }` did: the panel's dark ink was thrown away for the
    // page's cream. These are the classes the components put on a `Panel`.
    const alsoPanels = [
      "g-row",
      "g-rows",
      "g-pill",
      "g-bar",
      "g-sheet",
      "g-tile",
    ];
    for (const { selector, body } of pieces)
      for (const name of alsoPanels)
        if (new RegExp(`\\.${name}$`).test(selector))
          expect(body, selector).not.toMatch(/(^|[;\s])color:/);
  });
});

test("what is written on a game's colour, and the numbers on its paper", () => {
  // a first try-out's colour is its coin's alone: no step of a game is numbered on it
  // (the app's `plum` would be 4.3, to settle when that game is published)
  for (const { hue } of Object.values(GAMES))
    expect(between(HUES[hue].on, HUES[hue].main), hue).toBeGreaterThanOrEqual(
      4.5
    );
  for (const [name, hue] of Object.entries(HUES)) {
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
    ...css.matchAll(/@(?:layer|media|supports)[^{]*\{\s*(?=([^{]+)\{)/g),
  ]
    .map((m) => m[1].trim())
    .filter((s) => !s.startsWith("@"));
  const selectors = [...top.filter((s) => !s.startsWith("@")), ...inside];
  expect(selectors.length).toBeGreaterThan(20);
  for (const s of selectors)
    expect(s, s).toMatch(/\[data-skin="(glass|clinic)"\]/);
});
