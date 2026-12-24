/**
 * The two faces of the glass look, self-hosted by next/font like Manrope in the root
 * layout: Source Serif for titles, Atkinson Hyperlegible (drawn by the Braille Institute
 * to keep similar letters apart) for everything else. Loaded only where `GlassRoot` is.
 */
import { Atkinson_Hyperlegible, Source_Serif_4 } from "next/font/google";

const serif = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  weight: "600",
  variable: "--font-g-serif",
  display: "swap",
});
const sans = Atkinson_Hyperlegible({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700"],
  variable: "--font-g-sans",
  display: "swap",
});

export const GLASS_FONTS = `${serif.variable} ${sans.variable}`;
