// Where a day lives and which typed dates lead somewhere. Pure; tests in
// tests/view-filters.test.ts.

import { isEtDate } from "@/lib/utils/dates";

/** Today is /games; any other ET date has its own page. */
export function dayHref(etDate: string, today: string): string {
  return etDate === today ? "/games" : `/games/${etDate}`;
}

/** The nearest ET date with games after (1) or before (-1) `from`; null when the season has none. */
export function nearestGameDay(counts: Record<string, number>, from: string, direction: 1 | -1): string | null {
  const days = Object.keys(counts).filter((day) => counts[day] > 0).sort();
  if (direction === 1) return days.find((day) => day > from) ?? null;
  return days.reverse().find((day) => day < from) ?? null;
}

/**
 * A date typed or picked in the days row's date control, when it is a real calendar date
 * within the stored season; null otherwise, so a half-typed year never navigates.
 */
export function jumpDate(value: string, first: string, last: string): string | null {
  if (!isEtDate(value)) return null;
  return value >= first && value <= last ? value : null;
}
