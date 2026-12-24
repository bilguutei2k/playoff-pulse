// Calendar days on a chart's axis. Dates are the site's ET calendar dates ("2026-12-22"); a
// day has the same place whatever the viewer's zone.

import { formatFullDay, formatShortDay } from "@/lib/utils/dates";
import type { Band, Spot } from "@/lib/view/charts/place";
import { spanOf } from "@/lib/view/charts/place";
import { textWidth } from "@/lib/view/charts/text";

const DAY = 86_400_000;
const dayNumber = (etDate: string) => Math.round(Date.parse(`${etDate}T00:00:00Z`) / DAY);

/** "Sunday". */
export function formatWeekdayLong(etDate: string): string {
  return formatFullDay(etDate).split(",")[0];
}

/** Each date's place from 0 (the first) to 1 (the last), by the calendar, not by its position in the list. */
export function dayShares(dates: readonly string[]): number[] {
  const days = dates.map(dayNumber);
  const span = days[days.length - 1] - days[0];
  return days.map((day) => (span > 0 ? (day - days[0]) / span : 0));
}

/** Longest wait, in days, a line may be drawn across. More than that without data leaves a gap. */
const LONGEST_WAIT = 3;

/** The dates' indexes cut into runs with no long gap inside. */
export function dayRuns(dates: readonly string[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  dates.forEach((date, i) => {
    if (i > 0 && dayNumber(date) - dayNumber(dates[i - 1]) <= LONGEST_WAIT) runs[runs.length - 1][1] = i;
    else runs.push([i, i]);
  });
  return runs;
}

export type DayTick = { text: string; spot: Spot };

/**
 * Day names under a chart: the first day and the last, and between them each 1st and 15th with
 * `gap` pixels to itself at every width of the band. `spotOf` puts a share (0 to 1) on the chart.
 */
export function dayTicks(
  dates: readonly string[],
  band: Band,
  options: { spotOf: (share: number, width: number, align: Spot["align"]) => Spot; edge: (width: number) => number; size?: number; gap?: number; last?: boolean },
): DayTick[] {
  if (dates.length === 0) return [];
  const { spotOf, edge, size = 13, gap = 24, last = true } = options;
  const shares = dayShares(dates);
  const tick = (i: number, align: Spot["align"]): DayTick => {
    const text = formatShortDay(dates[i]);
    return { text, spot: spotOf(shares[i], textWidth(text, size), align) };
  };
  const apart = (a: DayTick, b: DayTick) =>
    band.widths.every((width) => spanOf(b.spot, width, edge(width))[0] - spanOf(a.spot, width, edge(width))[1] >= gap);
  const ticks = [tick(0, "left")];
  if (dates.length === 1) return ticks;
  const end = tick(dates.length - 1, "right");
  dates.forEach((date, i) => {
    if (i === 0 || i === dates.length - 1 || !/-(01|15)$/.test(date)) return;
    const next = tick(i, "center");
    if (apart(ticks[ticks.length - 1], next) && (!last || apart(next, end))) ticks.push(next);
  });
  if (last && apart(ticks[ticks.length - 1], end)) ticks.push(end);
  return ticks;
}
