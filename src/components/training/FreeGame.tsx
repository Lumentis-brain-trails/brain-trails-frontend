"use client";

/**
 * A game over the whole page, played freely: the exercise block's own renderer outside
 * a protocol run. Its markers go nowhere; its rounds and level are kept for the person.
 */
import { useLocale } from "next-intl";
import { useState } from "react";
import { exerciseTaskKind } from "@/components/protocol/kinds/ExerciseTask";
import { type ExerciseCard, localized } from "@/lib/exercises/catalogue";
import { useFocusMode } from "@/lib/focus";
import { useTheme } from "@/lib/theme";

const Renderer = exerciseTaskKind.Renderer;
/** A game's whole visit (its rounds, its result cards): the manifest's longest. */
export const VISIT_S = 600;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function noEmit() {
  return undefined;
}

export function FreeGame({
  card,
  level,
  seconds = VISIT_S,
  leaveLabel,
  onEnd,
}: {
  card: Pick<ExerciseCard, "slug" | "version" | "title">;
  /** A carer's starting level; the person's own when absent. */
  level?: number | null;
  /** How long the visit may last; the game's manifest has the last word. */
  seconds?: number;
  /** What leaving from the pause is called, where it means more than leaving the game. */
  leaveLabel?: string;
  /** The visit's summary: its `level` when it was played, `left` when the person left from the pause. */
  onEnd: (summary: Record<string, unknown>) => void;
}) {
  const locale = useLocale();
  // The app's own ground: paper in light, black in dark. The game draws its scene to
  // match (DESIGN.md, "The stage").
  const appearance = useTheme();
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  useFocusMode(true);
  return (
    <div
      className={`fixed inset-0 z-50 ${appearance === "light" ? "bg-[#F4EEE3]" : "bg-black"}`}
      role="region"
      aria-label={localized(card.title, locale) || card.slug}
    >
      <Renderer
        config={{
          exercise: `${card.slug}@${card.version}`,
          round_s: seconds,
          ...(level ? { level } : {}),
        }}
        stepId="practice"
        phase="practice"
        seed={seed}
        emit={noEmit}
        onComplete={(result) => onEnd(result.summary)}
        reducedMotion={prefersReducedMotion()}
        appearance={appearance}
        pausable
        leaveLabel={leaveLabel}
      />
    </div>
  );
}
