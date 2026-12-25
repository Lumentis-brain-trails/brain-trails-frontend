/**
 * The app's faces, one job each (docs/DESIGN.md, "Type"). Self-hosted by next/font: no
 * third-party request, and a fallback with matched metrics, so nothing jumps when they
 * arrive. Loaded once, on <html>, so a sheet or a toast outside a shell wears them too.
 *
 * - Atkinson Hyperlegible Next: everything read or pressed, in both rooms, and every
 *   title of the person's room: there a title is larger and bold, not another face.
 *   Drawn by the Braille Institute to keep look-alike letters apart (I l 1, O 0, rn m),
 *   which is what tires an older reader first. The variable file carries every weight
 *   we name.
 * - Source Serif 4, semibold: the titles of the desk (the clinic's pages, the admin's)
 *   and nothing else. The person's room never names it (`fonts.test.ts`).
 * - Atkinson Hyperlegible Mono: codes that are copied by eye. Not preloaded: most
 *   pages never show one.
 */
import {
  Atkinson_Hyperlegible_Mono,
  Atkinson_Hyperlegible_Next,
  Source_Serif_4,
} from "next/font/google";

const title = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  weight: "600",
  variable: "--font-title",
  display: "swap",
});
const text = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  variable: "--font-text",
  display: "swap",
});
const code = Atkinson_Hyperlegible_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-code",
  display: "swap",
  preload: false,
  // next/font has no metrics for it; a code may shift by a hair when it arrives
  adjustFontFallback: false,
});

/** The classes that define the three variables; they go on <html>. */
export const FONTS = `${title.variable} ${text.variable} ${code.variable}`;
