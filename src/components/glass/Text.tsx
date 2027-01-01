/**
 * Titles inside the glass, in the room's one face: larger and bold, never another
 * typeface. On the sky, `SkyHeader` writes them.
 */
import { cn } from "@/components/ui";

/** A screen's or a panel's title. */
export function Title({
  as: Tag = "h1",
  className,
  children,
}: {
  as?: "h1" | "h2";
  className?: string;
  children: React.ReactNode;
}) {
  return <Tag className={cn("g-title m-0", className)}>{children}</Tag>;
}

/** The title of a section, with a short note on its right ("10 min"). */
export function SectionTitle({
  note,
  className,
  children,
}: {
  note?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", className)}>
      <h2 className="g-heading m-0">{children}</h2>
      {note && (
        <span className="g-small font-bold whitespace-nowrap">{note}</span>
      )}
    </div>
  );
}

/** Somebody's initials on a disc, for the people who are not of the cast. */
export function Initials({ name, size = 54 }: { name: string; size?: number }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase());
  const shown = letters.length > 1 ? [letters[0], letters.at(-1)] : letters;
  return (
    <span
      aria-hidden
      className="flex flex-none items-center justify-center rounded-full bg-(--g-tone-leaf) font-bold text-(--g-paper-ink)"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {shown.join("")}
    </span>
  );
}
