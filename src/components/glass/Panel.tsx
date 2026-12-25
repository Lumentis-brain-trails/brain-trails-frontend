/**
 * A pane of glass. The only component with blur (`.g-panel` in `src/app/glass.css`):
 * everything else that looks like glass is built on it.
 */
import { cn } from "@/components/ui";

/**
 * `glass` over the landscape; `strong` where a person reads at length; the paper tones
 * mark one thing among others: `sun` the chosen one, `leaf` where I am, `cream` mine.
 */
export type Tone = "glass" | "strong" | "sun" | "leaf" | "cream";

type PanelProps<T extends React.ElementType> = {
  as?: T;
  tone?: Tone;
  /**
   * No transparency, whatever the person's settings: under a moving part, or in a long
   * list. The system's reduced transparency makes every panel solid by itself.
   */
  solid?: boolean;
  /** Inner margin; off when rows or a picture reach the edge. */
  pad?: boolean;
} & Omit<React.ComponentPropsWithRef<T>, "as">;

export function Panel<T extends React.ElementType = "div">({
  as,
  tone = "glass",
  solid = false,
  pad = true,
  className,
  ...rest
}: PanelProps<T>) {
  const Tag: React.ElementType = as ?? "div";
  return (
    <Tag
      data-tone={tone}
      data-solid={solid || undefined}
      className={cn("g-panel", pad && "g-pad", className)}
      {...rest}
    />
  );
}
