/**
 * The scope of the glass look: everything inside takes its tokens, nothing outside
 * changes. It goes on the app's shell, never on <html>.
 *
 * It carries the person's own choices as attributes read by `src/app/glass.css`. An
 * absent `light` follows the appearance chosen for the app (evening when it is dark); an
 * absent `transparency` or `motion` follows the system.
 */
import "@/app/glass.css";
import { cn } from "@/components/ui";
import { GLASS_FONTS } from "./fonts";

export const TEXT_SIZES = ["normal", "large", "xlarge"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export type Light = "day" | "evening";

export function GlassRoot({
  text = "normal",
  light,
  transparency,
  motion,
  className,
  children,
}: {
  text?: TextSize;
  light?: Light;
  transparency?: "off";
  motion?: "off";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-skin="glass"
      data-text={text}
      data-light={light}
      data-transparency={transparency}
      data-motion={motion}
      className={cn(GLASS_FONTS, className)}
    >
      {children}
    </div>
  );
}
