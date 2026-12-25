import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// jsdom has no `matchMedia`; the chart library and the theme read it when they load.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// next/font/google is a build-time loader (Next swaps each call for the font's CSS):
// outside Next a call is not a function, so tests get an empty face.
vi.mock("next/font/google", () => {
  const face = () => ({
    className: "",
    variable: "",
    style: { fontFamily: "" },
  });
  return {
    Atkinson_Hyperlegible: face,
    Atkinson_Hyperlegible_Mono: face,
    Atkinson_Hyperlegible_Next: face,
    Klee_One: face,
    Manrope: face,
    Source_Serif_4: face,
    Zen_Maru_Gothic: face,
  };
});
