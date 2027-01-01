/**
 * Which sentence "from the trail" a pause of a session shows (`app.trails.notes.*`).
 *
 * A fixed rule on the date and on where the pause falls in the session, as for the
 * cast's lines: the same day always reads the same, two pauses of one session read
 * differently, and nobody's results choose the words. Never random, so a screen drawn
 * twice says the same thing.
 */

/** The sentences said between two games, in the catalogue's order. */
export const BETWEEN_NOTES = ["a", "b", "c", "d", "e", "f", "g"] as const;

/** The one kept for the end of a session: "Today you walked your trails". */
export const END_NOTE = "h";

export type TrailNoteKey = (typeof BETWEEN_NOTES)[number] | typeof END_NOTE;

/** Every sentence there is, for whoever checks the catalogues. */
export const TRAIL_NOTES: readonly TrailNoteKey[] = [
  ...BETWEEN_NOTES,
  END_NOTE,
];

/** The day of the year in the person's own calendar, 1 on the first of January. */
export function dayOfYear(date: Date): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((day - Date.UTC(date.getFullYear(), 0, 0)) / 86_400_000);
}

/**
 * The sentence for a pause. `position` is where the pause falls: `"end"` once the
 * session is over, which is always the closing sentence, or the number of the pause
 * between two games (the index of the game that comes next), which never is.
 */
export function noteFor(date: Date, position: number | "end"): TrailNoteKey {
  if (position === "end") return END_NOTE;
  const n = BETWEEN_NOTES.length;
  const turn = dayOfYear(date) + Math.trunc(position);
  return BETWEEN_NOTES[((turn % n) + n) % n];
}
