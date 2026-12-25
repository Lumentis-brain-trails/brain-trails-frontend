/** The week's rhythm: days, never points. */
import { useTranslations } from "next-intl";
import { GlassIcon } from "./icons";

/** `rest` is a day the program asks nothing of; `done-today` is today, already done. */
export type DayState = "done" | "today" | "done-today" | "todo" | "rest";

function Dot({ state }: { state: DayState }) {
  const on = state === "done" || state === "done-today";
  const now = state === "today" || state === "done-today";
  return (
    <span
      aria-hidden
      className="g-day-dot"
      data-on={on || undefined}
      data-now={now || undefined}
      data-rest={state === "rest" || undefined}
    >
      {on && <GlassIcon name="tick" size="62%" stroke={3.4} />}
    </span>
  );
}

/**
 * Days with their short names under them. `days` is as long as the caller likes: the
 * whole week, or only the ones the program asks for.
 */
export function WeekDots({
  days,
  label,
  className,
}: {
  days: { label: string; state: DayState }[];
  /** What the row is, for a screen reader ("This week"). */
  label: string;
  className?: string;
}) {
  const t = useTranslations("glass.day");
  return (
    <ul aria-label={label} className={`g-days ${className ?? ""}`}>
      {days.map(({ label: day, state }, i) => (
        <li key={`${day}-${i}`} className="g-day">
          <Dot state={state} />
          <span className={state.includes("today") ? "font-bold" : undefined}>
            {day}
          </span>
          <span className="sr-only">{t(state)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The week's goal as dots in a row beside its words: `done` of `total` days, or what
 * `note` says they are (a program counts sessions).
 */
export function GoalDots({
  title,
  done,
  total,
  note,
  bare = false,
}: {
  title: string;
  done: number;
  total: number;
  note?: string;
  /** The dots alone, where the words are said beside them. */
  bare?: boolean;
}) {
  const t = useTranslations("glass");
  const dots = (
    <span className="flex gap-2.5" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <Dot key={i} state={i < done ? "done" : "todo"} />
      ))}
    </span>
  );
  if (bare) return dots;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <b className="g-body block">{title}</b>
        <span className="g-small">{note ?? t("goal", { done, total })}</span>
      </div>
      {dots}
    </div>
  );
}
