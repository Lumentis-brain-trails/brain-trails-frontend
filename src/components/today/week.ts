"use client";

/** The week as `WeekDots` draws it: a day played, today, and days that ask nothing. */
import { useLocale } from "next-intl";
import type { DayState } from "@/components/glass";
import type { ExerciseRound } from "@/lib/exercises/rounds";
import { weekOf } from "@/lib/exercises/trail";

/** A day not played is a day off, never a missed one. */
export function dayState(played: boolean, isToday: boolean): DayState {
  if (isToday) return played ? "done-today" : "today";
  return played ? "done" : "rest";
}

export function useWeekDays(
  rounds: readonly ExerciseRound[],
  now: Date
): { label: string; state: DayState }[] {
  const locale = useLocale();
  const name = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const week = weekOf(rounds, now);
  return week.days.map((day, i) => {
    const date = new Date(week.monday);
    date.setDate(date.getDate() + i);
    return {
      label: name.format(date).replace(/\.$/, ""),
      state: dayState(day.played, i === week.today),
    };
  });
}
