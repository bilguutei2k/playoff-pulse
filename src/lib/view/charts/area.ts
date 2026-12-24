// One chance over time, 0 to 100 percent: color below the line, so the more color, the better
// the chance. Its high and its low are named where one ground lies behind the whole label.
// Days without data are left white rather than drawn across.

import { dayRuns, dayShares, dayTicks, type DayTick } from "@/lib/view/charts/days";
import { bands, overlap, pageEdge, spanOf, type Band, type Box, type Spot } from "@/lib/view/charts/place";
import { textWidth } from "@/lib/view/charts/text";
import { formatShortDay } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";

export type ChancePointOfDay = { date: string; value: number };

type AreaSpec = { height: number; size: number; line: number; middle: number };
export const AREA_BANDS = bands([0, 640, 1024, 1280, 1930], 320);
const SPECS: AreaSpec[] = [
  { height: 150, size: 12, line: 16, middle: 12 },
  { height: 200, size: 15, line: 20, middle: 15 },
  { height: 232, size: 15, line: 20, middle: 15 },
  { height: 264, size: 15, line: 20, middle: 15 },
  { height: 264, size: 15, line: 20, middle: 15 },
];

export type AreaWord = { value: string; day: string; spot: Spot; top: number; ink: string };
export type AreaLayer = {
  band: Band;
  height: number;
  size: number;
  line: number;
  words: AreaWord[];
  middle: { top: number; ink: string } | null;
  days: DayTick[];
};
export type AreaChart = {
  dates: string[];
  shares: number[];
  values: number[];
  /** The drawn runs in a 1000 x 1000 box; the first and last run on to the window's edges. */
  runs: Array<{ from: number; to: number; line: string; fill: string }>;
  layers: AreaLayer[];
};

/** How far, in box units, the first and last day's height runs on past the content column. */
const RUN_ON = 1500;
const at = (value: number) => String(Math.round(value * 10) / 10);

/** `ink` is what reads on the team's color. */
export function areaChart(points: readonly ChancePointOfDay[], ink: string): AreaChart | null {
  if (points.length === 0) return null;
  const dates = points.map((point) => point.date);
  const values = points.map((point) => Math.min(1, Math.max(0, point.value)));
  const shares = dayShares(dates);
  const runs = dayRuns(dates).map(([a, b], i, all) => {
    const from = i === 0 ? -RUN_ON : shares[a] * 1000;
    const to = i === all.length - 1 ? 1000 + RUN_ON : Math.max(shares[b] * 1000, shares[a] * 1000 + 4);
    const spots = Array.from({ length: b - a + 1 }, (_, k) => `${at(shares[a + k] * 1000)} ${at((1 - values[a + k]) * 1000)}`);
    const line = `M${at(from)} ${at((1 - values[a]) * 1000)}L${spots.join("L")}L${at(to)} ${at((1 - values[b]) * 1000)}`;
    return { from, to, line, fill: `${line}V1000H${at(from)}Z` };
  });

  /** The line's height at a share of the days, 0 (top) to 1. */
  const heightAt = (share: number) => {
    if (share <= 0) return 1 - values[0];
    if (share >= 1) return 1 - values[values.length - 1];
    let i = 0;
    while (i < shares.length - 2 && shares[i + 1] <= share) i += 1;
    const gap = shares[i + 1] - shares[i];
    const part = gap > 0 ? (share - shares[i]) / gap : 0;
    return 1 - (values[i] + (values[i + 1] - values[i]) * part);
  };
  const high = values.indexOf(Math.max(...values));
  const low = values.indexOf(Math.min(...values));

  const layers = AREA_BANDS.map((band, index): AreaLayer => {
    const spec = SPECS[index];
    const { height, line } = spec;
    const half = height / 2;
    const inner = (width: number) => width - 2 * pageEdge(width);
    /** A spot measured along the content column: `pct` of its width from its left edge. */
    const place = (share: number, width: number, align: Spot["align"], px = 0): Spot => ({ pct: share * 100, px, width, align });
    const spanAt = (spot: Spot, width: number) => spanOf(spot, inner(width), 0);
    /** The color's edge under a label, in px from the top: highest and lowest, at any width. */
    const edgeUnder = (spot: Spot): [number, number] => {
      const heights = band.widths.flatMap((width) => {
        const [x0, x1] = spanAt(spot, width);
        const [s0, s1] = [(x0 - 4) / inner(width), (x1 + 4) / inner(width)];
        const own = Array.from({ length: 25 }, (_, i) => heightAt(s0 + ((s1 - s0) * i) / 24));
        shares.forEach((share, i) => {
          if (share >= s0 && share <= s1) own.push(1 - values[i]);
        });
        return own.map((value) => value * height);
      });
      return [Math.min(...heights), Math.max(...heights)];
    };

    /** Whether a label lies partly on days without data, where only ink can be read. */
    const overGap = (spot: Spot) =>
      runs.slice(1).some((run, i) =>
        band.widths.some((width) => {
          const [x0, x1] = spanAt(spot, width);
          return x1 + 4 > (runs[i].to / 1000) * inner(width) && x0 - 4 < (run.from / 1000) * inner(width);
        }),
      );

    // Over the edge on the empty side or under it in the color, as near its day as it can stand.
    const name = (i: number, isHigh: boolean): AreaWord | null => {
      const value = formatChance(values[i]);
      const day = formatShortDay(dates[i]);
      const width = textWidth(value, spec.size, 700) + 5 + textWidth(day, spec.size);
      let best: { cost: number; word: AreaWord } | null = null;
      for (const over of [isHigh, !isHigh]) {
        for (let step = -30; step <= 30; step += 1) {
          const spot = place(shares[i], width, "center", (step * width) / 20);
          if (!over && overGap(spot)) continue;
          const [top, bottom] = edgeUnder(spot);
          let y = over ? top - line - 6 : bottom + 6;
          // Off the 50% line, and inside the chart.
          if (y < half + 3 && y + line > half - 3) y = over ? half - line - 3 : half + 3;
          if (y < 3 || y + line > height - 5) continue;
          const point = (1 - values[i]) * height;
          const cost = Math.abs((step * width) / 20) + Math.abs((over ? y + line : y) - point) + (over === isHigh ? 0 : 24);
          if (!best || cost < best.cost) best = { cost, word: { value, day, spot, top: Math.round(y), ink: over ? "#111111" : ink } };
        }
      }
      return best?.word ?? null;
    };
    const boxes = (word: AreaWord) =>
      band.widths.map((width): Box => {
        const [x0, x1] = spanAt(word.spot, width);
        return { x0, x1, y0: word.top - 1, y1: word.top + line + 1 };
      });
    const hits = (a: Box[], b: Box[]) => a.some((box, i) => overlap(box, b[i], 10));
    const both = values[high] - values[low] < 0.06 ? [] : [name(high, true), name(low, false)].filter((word) => word !== null);
    const words = both.filter((word, i) => i === 0 || !hits(boxes(both[0]), boxes(word)));

    const wide = textWidth("50%", spec.middle);
    const spot = place(1, wide, "right");
    const [top, bottom] = edgeUnder({ ...spot, width: wide + 10 });
    const middle = [
      ...(bottom <= half - 3 ? [{ top: half + 3, ink }] : []),
      ...(top >= half + 3 ? [{ top: half - line - 1, ink: "#636363" }] : []),
    ].find((one) => {
      const box = band.widths.map((width): Box => ({ x0: inner(width) - wide, x1: inner(width), y0: one.top, y1: one.top + line }));
      return !words.some((word) => hits(boxes(word), box));
    });

    const column: Band = { ...band, widths: band.widths.map(inner) };
    return {
      band,
      height,
      size: spec.size,
      line,
      words,
      middle: middle ?? null,
      days: dayTicks(dates, column, { spotOf: (share, width, align) => place(share, width, align), edge: () => 0, gap: 40 }),
    };
  });
  return { dates, shares, values, runs, layers };
}

/** The chart in words. */
export function areaSummary(points: readonly ChancePointOfDay[], what: string): string {
  if (points.length === 0) return "";
  const values = points.map((point) => point.value);
  const high = points[values.indexOf(Math.max(...values))];
  const low = points[values.indexOf(Math.min(...values))];
  const [first, last] = [points[0], points[points.length - 1]];
  const say = (point: ChancePointOfDay) => `${formatChance(point.value)} on ${formatShortDay(point.date)}`;
  return points.length === 1
    ? `${what}: ${say(first)}.`
    : `${what}: from ${say(first)} to ${say(last)}. Highest ${say(high)}, lowest ${say(low)}.`;
}
