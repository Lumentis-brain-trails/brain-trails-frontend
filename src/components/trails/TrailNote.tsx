"use client";

/**
 * A sentence "from the trail", said in a pause of a session: between two games and at
 * its end, never inside a game. Which one is a fixed rule on the day and on where the
 * pause falls (`lib/trailNotes.ts`), read once for as long as the pause is on screen.
 *
 * `more` adds the way to "Why trails". It leaves the session's page, so it is offered
 * only where there is nothing left to lose: at the end, once the session is saved.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Panel, TextLink } from "@/components/glass";
import { noteFor } from "@/lib/trailNotes";

export function TrailNote({
  position,
  more = false,
  date,
}: {
  /** `"end"` once the session is over; between two games, the number of the pause. */
  position: number | "end";
  more?: boolean;
  /** The day it is said on; today when left out. */
  date?: Date;
}) {
  const t = useTranslations("app.trails");
  const [now] = useState(() => date ?? new Date());
  const note = noteFor(date ?? now, position);
  return (
    <Panel as="aside" data-trail-note={note} className="flex flex-col gap-1">
      <h2 className="g-who m-0">{t("note.title")}</h2>
      <p className="g-body m-0">{t(`notes.${note}`)}</p>
      {more && (
        <div className="-mb-2">
          <TextLink href="/account/trails" replace>
            {t("note.more")}
          </TextLink>
        </div>
      )}
    </Panel>
  );
}
