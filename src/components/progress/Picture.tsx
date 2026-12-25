/**
 * The picture's three drawings (backend decision V6-0007): the month's days as stamps,
 * a game's ladder, and the one sentence about people of the same age.
 *
 * Each says in words what it draws, for whoever does not see it. None has a grey or
 * empty twin: a ladder that cannot be drawn and a sentence that is not said are simply
 * not there (their callers draw nothing in their place). No red and no green: a played
 * day and a step reached are the room's navy, the sentence is ink on the accent's paper.
 *
 * The same pieces as the phone app's `src/features/progress/Picture.tsx`.
 */
import { useTranslations } from "next-intl";
import type { MonthPicture } from "@/lib/progress";
import { monthStamps, playedDays, stampRows } from "@/lib/progressShapes";

/**
 * The month so far: one sentence with the days played, and a stamp per day of the
 * month. A played day is filled, today is ringed, every other day is an outline: a day
 * not played and a day to come look the same.
 */
export function MonthStamps({ month }: { month: MonthPicture }) {
  const t = useTranslations("app.progress.month");
  const stamps = monthStamps(month);
  if (stamps.length === 0) return null;
  const days = playedDays(month).length;
  return (
    <div className="g-month">
      {/* the sentence says what the stamps show: they are a drawing of it */}
      <p className="g-small m-0 font-bold">
        {days === 0 ? t("none") : t("days", { days })}
      </p>
      <div className="g-stamps" aria-hidden>
        {stampRows(stamps).map((row) => (
          <div key={row[0].day} className="g-stamp-row">
            {row.map((stamp) => (
              <span
                key={stamp.day}
                className="g-stamp"
                data-state={stamp.state}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const STEP_HEIGHT = 18;
const STEP_LOW = 6;

/**
 * A game's levels as a small staircase, filled up to the highest the person reached.
 * `label` says the same in words ("Highest level 4 of 5").
 */
export function Ladder({ steps, label }: { steps: boolean[]; label: string }) {
  // five steps are drawn wide; more of them are drawn narrower, in the same room
  const wide = steps.length <= 5;
  const width = wide ? 7 : 5;
  const gap = wide ? 3 : 2;
  const rise =
    steps.length > 1 ? (STEP_HEIGHT - STEP_LOW) / (steps.length - 1) : 0;
  return (
    <svg
      role="img"
      aria-label={label}
      className="g-ladder"
      width={steps.length * (width + gap) - gap + 2}
      height={STEP_HEIGHT + 2}
    >
      {steps.map((reached, index) => {
        const height = steps.length > 1 ? STEP_LOW + rise * index : STEP_HEIGHT;
        return (
          <rect
            key={index}
            data-reached={reached ? "" : undefined}
            x={1 + index * (width + gap)}
            y={1 + STEP_HEIGHT - height}
            width={width}
            height={height}
            rx={1.5}
            strokeWidth={1.5}
          />
        );
      })}
    </svg>
  );
}

/**
 * "Stronger than the average for your age", on the accent's paper with a small flag on
 * a hill. The words are ink on the accent, not in it: orange letters on cream cannot
 * be read. Drawn only where the backend said it; there is no other version.
 */
export function StrongerLine() {
  const t = useTranslations("app.progress");
  return <GoodNews>{t("stronger")}</GoodNews>;
}

/** A few words of good news on the accent's paper, with the flag on its hill. */
export function GoodNews({ children }: { children: React.ReactNode }) {
  return (
    <span className="g-stronger g-small">
      <svg aria-hidden width="18" height="18" viewBox="0 0 18 18">
        <path d="M2 16 L9 8 L16 16 Z" fill="var(--p-navy)" />
        <path
          d="M9 8 V2"
          stroke="var(--p-ink)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M9 2 L14 3.8 L9 5.6 Z"
          fill="var(--p-orange)"
          stroke="var(--p-ink)"
        />
      </svg>
      <span>{children}</span>
    </span>
  );
}
