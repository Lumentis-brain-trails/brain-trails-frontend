"use client";

/**
 * A page of the notebook, drawn: in pencil until its session is played, then taking its
 * colour a part at a time, one for each game. The colour lies over the pencil drawing,
 * and each is a file of its own asked for when it is shown. While a colour is on its way
 * (or cannot come: a session played with no connection) the page is in pencil.
 */
import { useMemo } from "react";
import { cn } from "@/components/ui";
import type { PageDrawing as Drawing } from "@/story";
import { artUrl, partsCss, styled } from "./art";
import { useDrawing } from "./useDrawing";

export function PageDrawing({
  drawing,
  parts,
  label,
  className,
}: {
  drawing: Drawing;
  /** How many of the colour's three parts the page has: 0 is pencil, 3 is whole. */
  parts: number;
  /** Said by a screen reader; without it the drawing is decoration. */
  label?: string;
  className?: string;
}) {
  const shown = Math.max(0, Math.min(3, Math.round(parts)));
  const some = shown > 0 && shown < 3;
  const svg = useDrawing(some ? artUrl(drawing.colour) : null);
  const partly = useMemo(
    () => (some && svg ? styled(svg, partsCss(shown)) : null),
    [some, svg, shown]
  );
  return (
    <span
      className={cn("g-page", className)}
      data-parts={shown}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      {shown < 3 && <Sheet src={artUrl(drawing.pencil)} />}
      {shown === 3 && <Sheet src={artUrl(drawing.colour)} />}
      {partly && <Sheet src={partly} />}
    </span>
  );
}

function Sheet({ src }: { src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small SVG of our own, nothing to optimise
    <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />
  );
}
