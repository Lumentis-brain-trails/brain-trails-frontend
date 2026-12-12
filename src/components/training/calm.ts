import { buttonClass } from "@/components/ui";

/**
 * The calm path's main button (ux.md, rules 1 and 8): full width, 56 px high, large
 * text. One per screen, always at the bottom of what the screen says.
 */
export const BIG_BUTTON = buttonClass(
  "primary",
  "lg",
  "h-14 w-full text-[18px]"
);
