/**
 * What is written over the pictures of sprint 7 can be read: the two words in Frank's
 * clearing, the point that walks to it, and the chosen place on the island's list.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, file), "utf8");
const glass = read("../../app/glass.css");
const scene = read("../moment/ClearingScene.tsx");
const words = read("../moment/moment.module.css");

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const token = (name: string) =>
  new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i").exec(glass)![1];

test("the name of the clearing on its light, the person's own on its outline", () => {
  const there = /\.there \{\s*fill: (#[0-9a-f]{6})/.exec(words)![1];
  for (const [, light] of scene.matchAll(
    /stopColor="(#[0-9a-f]{6})"(?! stopOpacity)/g
  ))
    expect(contrast(there, light), light).toBeGreaterThanOrEqual(7);
  const you = /\.you \{\s*fill: (#[0-9a-f]{6});\s*stroke: (#[0-9a-f]{6})/.exec(
    words
  )!;
  expect(contrast(you[1], you[2])).toBeGreaterThanOrEqual(7);
});

test("the point is seen on the wood and on the light: a white disc in a dark ring", () => {
  for (const ground of ["#0d5b52", "#12695f", "#17776b"]) {
    expect(scene).toContain(ground);
    expect(contrast("#ffffff", ground), ground).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast("#17302c", "#ffe9a3")).toBeGreaterThanOrEqual(7);
});

test("the chosen place in the list", () => {
  // on the "here" paper, in the ink that paper keeps in every moment of the day
  const list = read("./island.module.css");
  expect(list).toMatch(
    /\.place\[aria-pressed="true"\] \{\s*background: var\(--g-tone-sun\);\s*color: var\(--g-paper-ink\);/
  );
  expect(glass).toMatch(/--g-tone-sun:\s*var\(--p-orange-light\);/);
  expect(glass).toMatch(/--g-paper-ink:\s*var\(--p-ink\);/);
  expect(
    contrast(token("--p-ink"), token("--p-orange-light"))
  ).toBeGreaterThanOrEqual(7);
});
