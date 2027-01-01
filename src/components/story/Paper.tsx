/**
 * The companion's diary, as an object: a desk (`Screen`, `ground="desk"`), notebooks with
 * a cover, and pages of ruled paper held by rings.
 *
 * The rest of the app stands on a landscape, in glass. The diary is another place, and
 * has to be told apart at a glance: nothing here is glass, and no landscape is behind it.
 * The words are in the app's own typeface and always in dark ink on pale paper, day and
 * night (`.g-paper` in `glass.css`). Twin of the phone app's.
 */
import { useId } from "react";
import { GlassIcon } from "@/components/glass";
import { cn } from "@/components/ui";

/** The colours of the covers, in turn. All carry the label's pale paper well. */
const COVERS = [
  "navy",
  "pine",
  "earth",
  "lavender-deep",
  "grove",
  "orange",
  "wood",
  "blue",
  "navy-deep",
] as const;

/** A notebook seen from outside: its colour, its spine and the label on it. */
export function Cover({
  number,
  title,
  years,
  state,
  closed = false,
  here = false,
}: {
  number: number;
  title: string;
  years?: string;
  /** Where the person is with it, in words. */
  state: string;
  closed?: boolean;
  here?: boolean;
}) {
  return (
    <span
      className="g-cover"
      data-closed={closed ? "" : undefined}
      data-here={here ? "" : undefined}
      style={
        closed
          ? undefined
          : { background: `var(--p-${COVERS[(number - 1) % COVERS.length]})` }
      }
    >
      <span className="g-cover-label">
        <b className="g-heading">{number}</b>
        <b className="g-small">{title}</b>
        {years && <span className="g-small">{years}</span>}
      </span>
      <span className="g-cover-state g-small">
        {closed && <GlassIcon name="lock" size={18} stroke={2.6} />}
        {state}
      </span>
    </span>
  );
}

/** Two pages of an open notebook: beside each other where there is room, else one over the other. */
export function OpenBook({
  children,
}: {
  children: [React.ReactNode, React.ReactNode];
}) {
  return (
    <div className="g-open-room">
      <div className="g-open-book">
        {children[0]}
        <Rings upright />
        <Rings />
        {children[1]}
      </div>
    </div>
  );
}

/**
 * The rings that hold two pages together, over the edge of both: one row for pages side
 * by side, one for pages one over the other, and the style sheet shows the right one.
 */
function Rings({ upright = false }: { upright?: boolean }) {
  // useId's punctuation is not safe inside url(#...)
  const id = `r${useId().replace(/\W/g, "")}`;
  const ring = upright
    ? { x: 1, y: 10.5, width: 26, height: 9 }
    : { x: 10.5, y: 1, width: 9, height: 26 };
  return (
    <svg
      className="g-rings"
      data-upright={upright ? "" : undefined}
      aria-hidden
    >
      <pattern
        id={id}
        width={upright ? 28 : 30}
        height={upright ? 30 : 28}
        patternUnits="userSpaceOnUse"
      >
        <rect
          {...ring}
          rx={4.5}
          fill="var(--p-haze)"
          stroke="var(--p-ink)"
          strokeWidth={2}
        />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** A page of paper, with the margin's blue line. `cream` is the person's own. */
export function PaperSheet({
  tint = "paper",
  className,
  children,
}: {
  tint?: "paper" | "cream";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("g-paper", className)} data-tint={tint}>
      {children}
    </section>
  );
}

/** Words written on the lines of the paper, which keep to them at every size of text. */
export function Written({ children }: { children: string }) {
  return <p className="g-written g-body m-0">{children}</p>;
}

/** A drawing held on the page by two strips of tape. */
export function Taped({ children }: { children: React.ReactNode }) {
  return <div className="g-taped">{children}</div>;
}
