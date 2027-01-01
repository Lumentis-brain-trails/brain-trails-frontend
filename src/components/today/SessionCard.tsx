/**
 * The day's session as one thing to press: its name, how long it takes, the coins of
 * its games, and a round play mark that says the whole card starts it.
 *
 * It is the button. A second, larger one under it said the same thing twice and took
 * the room of everything else, so there is none; the card carries the button's name for
 * whoever listens instead of looking, and what it holds as its description. The same
 * card stands on Today and at the head of the path: the session is one, wherever it is
 * met. The names of the games stand under their coins; on a day a level moved, that line
 * takes their place. `compact` leaves the names out where something of a clinic's stands
 * under the card, which only this site's Today has.
 *
 * `foot` is another way to start it, or what stands in its way (the headband): at the
 * card's foot under a line, its own thing to press and so outside the link, which
 * cannot hold another. The card's upper part is the button; the foot is not inside it.
 *
 * The same piece as the phone app's `SessionCard`.
 */
import Link from "next/link";
import { useId } from "react";
import { GlassIcon, Panel } from "@/components/glass";
import { cn } from "@/components/ui";
import { GameRow, type RowGame } from "@/components/moments/GameRow";

export function SessionCard({
  above,
  title,
  note,
  games,
  label,
  href = "/today/session",
  compact = false,
  moved,
  foot,
}: {
  /** What it is part of, said small above its name: the notebook's page. */
  above?: string;
  title: string;
  /** How long it takes, said under the title. */
  note?: string;
  games: readonly RowGame[];
  /** What pressing does, as a button's name: "Start today's session". */
  label: string;
  href?: string;
  compact?: boolean;
  /** One line on the levels of these games, when one has moved (`useMoved`). */
  moved?: string;
  foot?: React.ReactNode;
}) {
  const id = useId();
  const names = games.map((g) => g.title);
  return (
    <Panel as="section" tone="strong" pad={false} className="g-session">
      <Link
        href={href}
        aria-label={label}
        aria-describedby={id}
        data-foot={foot ? "" : undefined}
        className={cn("g-session-go g-pad pressable", compact && "py-3")}
      >
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            {above && <span className="g-small block font-bold">{above}</span>}
            <span className="g-heading block">{title}</span>
            {note && <span className="g-small block">{note}</span>}
          </span>
          <span className="g-play" aria-hidden>
            <GlassIcon name="play" size="1.1em" />
          </span>
        </span>
        <GameRow
          games={games}
          size={compact ? 56 : games.length > 3 ? 62 : 72}
        />
        {moved ? (
          <span className="g-small block text-center font-bold" aria-hidden>
            {moved}
          </span>
        ) : (
          !compact && (
            <span className="g-small block text-center" aria-hidden>
              {names.join(" · ")}
            </span>
          )
        )}
        <span id={id} className="sr-only">
          {[above, title, note, ...names, moved].filter(Boolean).join(", ")}
        </span>
      </Link>
      {foot && <div className="g-session-foot">{foot}</div>}
    </Panel>
  );
}
