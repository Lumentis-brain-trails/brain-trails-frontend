/** Display formatting shared by the recording screens. */

/**
 * "4 min 12 s", "38 s", or an en dash when the duration is unknown. `min` and `s` are
 * unit symbols, the same in every language the app speaks.
 */
export function formatDuration(seconds: number | null): string {
  if (seconds == null) return "–";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m ? `${m} min ${s} s` : `${s} s`;
}

/**
 * A calendar date, "18 Sep 2026" or "18 set 2026".
 *
 * Pass `useFormatLocale()`: left out, the browser's own language is used, which is a
 * different thing once the reader has picked a language in the app.
 */
export function formatDate(iso: string, locale?: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * A day near today, as it is said: "18 September", "25 dicembre". Without the year, which
 * nobody needs for a program that starts next week or a message of yesterday. The phone
 * app writes the person's days this way everywhere, and so do their pages here.
 */
export function formatDay(iso: string | Date, locale?: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
  });
}

/** `formatDay` with the year: the end of a plan, the day a consent was given. */
export function formatLongDate(iso: string | Date, locale?: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** A day and its hour, "25 December at 10:42": when a message was written. */
export function formatDayTime(iso: string, locale?: string): string {
  return new Date(iso).toLocaleString(locale, {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * A moment: the calendar date and the time of day, "18 Sep 2026, 10:42", in the
 * reader's own time zone. For what is written and answered within a day (a clinic's
 * thread with a patient), where the date alone does not say which came first nor how
 * long somebody has waited.
 */
export function formatDateTime(iso: string, locale?: string): string {
  return new Date(iso).toLocaleString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
