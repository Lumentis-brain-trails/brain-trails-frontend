/**
 * The admin's numbers (`GET /admin/numbers`): downloads of the app, sign-ups and use, as
 * counts and never as people. What each one means is the backend's (`app/admin_numbers`);
 * here is only how the page reads them.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ApiRequestError, api } from "@/lib/api";
import type { components } from "@/lib/api-types";

/** The periods the page offers, in days, today included. */
export const PERIODS = [7, 30, 90] as const;
export type PeriodDays = (typeof PERIODS)[number];

export type AdminNumbers = components["schemas"]["NumbersOut"];
export type DayNumbers = components["schemas"]["NumbersDay"];
/** What is counted for each day; a day is `YYYY-MM-DD` on the backend's calendar. */
export type DayMeasure = Exclude<keyof DayNumbers, "day">;

/** A backend that does not have the numbers yet: said plainly, and never an error. */
export const notThereYet = (error: unknown): boolean =>
  error instanceof ApiRequestError && error.status === 404;

/** The numbers of the last `days` days; the ones on screen stay while others come. */
export function useAdminNumbers(days: PeriodDays) {
  return useQuery({
    queryKey: ["admin-numbers", days],
    queryFn: () => api.get<AdminNumbers>(`admin/numbers?days=${days}`),
    placeholderData: keepPreviousData,
    retry: (failures, error) => !notThereYet(error) && failures < 2,
  });
}

const DAY_MS = 86_400_000;

/**
 * Whether downloads were already counted all through the period and the days before it.
 * If they were not, "12 more than before" would only say that nobody was counting.
 */
export function downloadsCompare(
  numbers: Pick<AdminNumbers, "days" | "per_day" | "totals">
): boolean {
  const since = numbers.totals.downloads_since;
  const first = numbers.per_day[0]?.day;
  if (!since || !first) return false;
  return Date.parse(since) <= Date.parse(first) - numbers.days * DAY_MS;
}

/** The top of a chart's scale: the highest day, and never nought. */
export const topOf = (values: readonly number[]): number =>
  Math.max(1, ...values);
