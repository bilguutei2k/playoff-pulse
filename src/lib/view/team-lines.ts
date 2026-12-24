// The team page's small line charts (rating, title chance, projected wins by day): a scale with
// whole steps, paths in a 1000 by 1000 box that CSS stretches, and the day names under them.
// Drawing only; the values are published odds and ratings as they stand.

import { formatShortDay } from "@/lib/utils/dates";
import { dayRuns, dayShares } from "@/lib/view/charts/days";

export type LineScale = { low: number; high: number; ticks: number[] };

/** The smallest of `steps` that covers the values, `least` included, in at most `most` intervals. */
export function lineScale(
  values: readonly number[],
  steps: readonly number[],
  options: { most?: number; least?: readonly number[]; floor?: number; ceiling?: number } = {},
): LineScale {
  const { most = 4, least = [], floor = -Infinity, ceiling = Infinity } = options;
  const all = [...values, ...least];
  const min = Math.min(...all);
  const max = Math.max(...all);
  // Whole numbers of steps: a value such as 0.15 / 0.05 comes out a hair over 3.
  const down = (step: number) => Math.floor(min / step + 1e-9);
  const up = (step: number) => Math.max(Math.ceil(max / step - 1e-9), down(step) + 1);
  const step = steps.find((size) => up(size) - down(size) <= most) ?? steps[steps.length - 1];
  const ticks: number[] = [];
  for (let n = down(step); n <= up(step); n += 1) {
    const tick = Math.round(n * step * 1e6) / 1e6;
    if (tick >= floor && tick <= ceiling) ticks.push(tick);
  }
  return { low: ticks[0], high: ticks[ticks.length - 1], ticks };
}

/** How far down the plot a value stands, 0 at the top to 1 at the bottom, kept inside. */
export function depth(value: number, { low, high }: LineScale): number {
  return Math.min(1, Math.max(0, (high - value) / (high - low)));
}

const spot = (share: number) => Math.round(share * 10000) / 10;

/** A line through the days, lifted over more than three days without data. */
export function linePath(dates: readonly string[], values: readonly number[], scale: LineScale): string {
  const shares = dayShares(dates);
  return dayRuns(dates)
    .map(([from, to]) =>
      Array.from({ length: to - from + 1 }, (_, i) => `${i === 0 ? "M" : "L"}${spot(shares[from + i])} ${spot(depth(values[from + i], scale))}`).join(""),
    )
    .join("");
}

/** The ground between two lines over the same days. */
export function bandPath(dates: readonly string[], low: readonly number[], high: readonly number[], scale: LineScale): string {
  const shares = dayShares(dates);
  return dayRuns(dates)
    .filter(([from, to]) => to > from)
    .map(([from, to]) => {
      const days = Array.from({ length: to - from + 1 }, (_, i) => from + i);
      const over = days.map((i) => `${spot(shares[i])} ${spot(depth(high[i], scale))}`);
      const under = days.reverse().map((i) => `${spot(shares[i])} ${spot(depth(low[i], scale))}`);
      return `M${[...over, ...under].join("L")}Z`;
    })
    .join("");
}

export type LineDay = { text: string; at: number };

const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

/** The first day and the last by date, and between them each month at its 1st where `room` (a share) is free on both sides. */
export function lineDays(dates: readonly string[], room = 0.22): LineDay[] {
  if (dates.length === 0) return [];
  const shares = dayShares(dates);
  const last = dates.length - 1;
  const days: LineDay[] = [{ text: formatShortDay(dates[0]), at: 0 }];
  if (last === 0) return days;
  dates.forEach((date, i) => {
    const starts = i > 0 && date.slice(0, 7) !== dates[i - 1].slice(0, 7);
    if (starts && shares[i] - days[days.length - 1].at >= room && 1 - shares[i] >= room) {
      days.push({ text: MONTH.format(new Date(`${date}T12:00:00Z`)), at: shares[i] });
    }
  });
  days.push({ text: formatShortDay(dates[last]), at: 1 });
  return days;
}
