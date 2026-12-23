/**
 * The inks of the carer's map (backend plan V6, guide 05 §2): one blue-grey that only
 * grows darker, so the map reads the same on a black and white printer, and four muted
 * fills for the games, which are told apart by their number and never by colour alone.
 *
 * No red and no green anywhere: a colour here is an amount, not an opinion.
 */
import { hexToRgb } from "./landscapePaint";

const PALE = "#f1f5f8";
const DEEP = "#2f5d7c";

export const INK = {
  paper: "#ffffff",
  line: "#22323c",
  text: "#16201e",
  hatch: "#8b979d",
  trail: "#16201e",
} as const;

/** `#rrggbb` between two colours. */
function mix(a: string, b: string, t: number): string {
  const [ra, ga, ba] = hexToRgb(a);
  const [rb, gb, bb] = hexToRgb(b);
  const at = (u: number, v: number) =>
    Math.round(u + (v - u) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${at(ra, rb)}${at(ga, gb)}${at(ba, bb)}`;
}

/**
 * The tint of band `k` of `n`, 0 the lowest: evenly darker, never as dark as the ink. Two
 * or three bands stay near the pale end: one line crossed is a small difference, and the
 * darkest tint would say it is a large one.
 */
export function tint(k: number, n: number): string {
  return mix(PALE, DEEP, (k / (Math.max(n, 4) - 1)) * 0.92);
}

/** One fill per game, light enough for dark ink on it; they repeat after eight. */
const FILLS = [
  "#a9c4dc",
  "#ecd9a8",
  "#c3b5dd",
  "#d5dadd",
  "#7f9fb8",
  "#c9ab74",
  "#e6def2",
  "#9aa3a8",
];
export const gameFill = (k: number): string => FILLS[k % FILLS.length];

/** How light a colour prints: 0 black to 1 white (relative luminance). */
export function lightness(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
