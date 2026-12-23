"use client";

/**
 * One screen of the app: the landscape, a header on its sky, one column, the bar.
 *
 * The column is a stack with one gap; `Foot` keeps the buttons at its bottom. On a wide
 * window the bar becomes a column on the left (a container query: the same markup).
 */
import { cn } from "@/components/ui";
import { Backdrop, type BackdropProps } from "./Backdrop";
import { useSky } from "./sky";

export function Screen({
  sky = "auto",
  horizon,
  sun,
  trail,
  bar,
  label,
  className,
  children,
}: Omit<BackdropProps, "fixed"> & {
  /** The five places (`BottomBar`); none during a moment or before a game. */
  bar?: React.ReactNode;
  /** The main region's name, when the title does not say it. */
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const palette = useSky(sky);
  return (
    <div className="g-screen" data-sky={palette}>
      <Backdrop sky={palette} horizon={horizon} sun={sun} trail={trail} />
      <div className="g-screen-in" data-bar={bar ? "" : undefined}>
        <main aria-label={label} className={cn("g-screen-main", className)}>
          {children}
        </main>
        {bar && <div className="g-screen-bar">{bar}</div>}
      </div>
    </div>
  );
}

/**
 * The header on the sky: a line above, the title, a line below, and whoever stands at
 * the right with their feet on the next panel. Only titles and short lines go here: the
 * sky is the one part of the landscape where they can be read (`contrast.test.ts`).
 */
export function SkyHeader({
  above,
  title,
  below,
  action,
  figure,
  height,
}: {
  above?: React.ReactNode;
  title: React.ReactNode;
  below?: React.ReactNode;
  /** A pill at the top right (notices), or under the title when there is a figure. */
  action?: React.ReactNode;
  figure?: React.ReactNode;
  /** Least height in pixels, so the figure has its sky. */
  height?: number;
}) {
  return (
    <header className="g-header g-on-sky" style={{ minHeight: height }}>
      <div className="g-header-words">
        {above && <div className="g-small font-bold">{above}</div>}
        <h1 className="g-title m-0">{title}</h1>
        {below && <p className="g-small m-0">{below}</p>}
        {figure && action}
      </div>
      {figure ? <div className="g-header-figure">{figure}</div> : action}
    </header>
  );
}

/** What stays at the bottom of the column: the buttons. */
export function Foot({ children }: { children: React.ReactNode }) {
  return <div className="g-foot">{children}</div>;
}
