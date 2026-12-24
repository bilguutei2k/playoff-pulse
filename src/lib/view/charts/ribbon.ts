// The title race: 100 percent stacked by team, day by day. The leaders wear their colors,
// everyone else is one gray band, and white lines part every two neighbors, so two teams in
// red side by side are still two bands. Values are the published odds, copied, never smoothed.

import { teamDisplay } from "@/lib/view/teams";
import { inkOn } from "@/lib/season/team-colors";
import { teamColor } from "@/lib/view/teams";
import { dayRuns, dayShares, dayTicks, type DayTick } from "@/lib/view/charts/days";
import { bands, noEdge, pageEdge, spreadOut, type Band, type Spot } from "@/lib/view/charts/place";
import type { ChartSeries } from "@/lib/view/odds-chart";

/** `column` fills a column (front, games); `page` runs in from the window's left edge (odds). */
export type RibbonPlace = "column" | "page";

const REST = "#e2e2e2";
const BANDS: Record<RibbonPlace, readonly Band[]> = {
  column: bands([0, 480], 280, 1312),
  page: bands([0, 640, 1024], 320),
};
type RibbonSpec = {
  height: number;
  /** Pixels between two end labels, and from the ends of the ribbon to the first and last. */
  gap: number;
  pad: number;
  /** A leader line's width. */
  leader: number;
  /** The least height of a band that prints its first day's number (page only). */
  inside: number;
};
const SPECS: Record<RibbonPlace, RibbonSpec[]> = {
  column: [
    { height: 330, gap: 33, pad: 14, leader: 18, inside: Infinity },
    { height: 360, gap: 33, pad: 14, leader: 18, inside: Infinity },
  ],
  page: [
    { height: 430, gap: 30, pad: 13, leader: 12, inside: 19 },
    { height: 460, gap: 34, pad: 15, leader: 16, inside: 22 },
    { height: 500, gap: 38, pad: 17, leader: 22, inside: 24 },
  ],
};
/** What CSS keeps free at the ribbon's right for its labels; the day names need it (`.v-rb` in v-charts.css). */
const RIGHT: Record<RibbonPlace, number[]> = { column: [150, 208], page: [118, 236, 236] };
const LEFT_PAD = 44;

export type RibbonBand = {
  /** Null for everyone else together. */
  teamId: string | null;
  name: string;
  color: string;
  ink: string;
  /** Drawn in a 1000 x 1000 box. */
  path: string;
  /** One value a date, 0 to 1. */
  values: number[];
  /** The band's middle on the last day, 0 to 1 from the top. */
  middle: number;
};

export type RibbonLayer = {
  band: Band;
  height: number;
  leader: number;
  /** For each ribbon band: its middle at the right end and its label's middle, px from the top. */
  ends: Array<{ from: number; to: number }>;
  /** First-day numbers, only in the page version. */
  starts: Array<{ index: number; top: number }>;
  days: DayTick[];
};

export type RibbonChart = {
  dates: string[];
  shares: number[];
  bands: RibbonBand[];
  /** How many teams the gray band holds. */
  others: number;
  layers: RibbonLayer[];
};

const at = (value: number) => String(Math.round(value * 10) / 10);

export function ribbonChart(
  series: ChartSeries,
  options: { place?: RibbonPlace; teams?: number; least?: number } = {},
): RibbonChart | null {
  const { place = "column", teams = 8, least = 0.005 } = options;
  const { dates, teamIds, values } = series;
  if (dates.length === 0) return null;
  const today = values[values.length - 1];
  const leaders = teamIds
    .map((teamId, column) => ({ teamId, column, now: today[column] }))
    .filter((team) => team.now >= least)
    .sort((a, b) => b.now - a.now || a.column - b.column)
    .slice(0, teams);
  const shares = dayShares(dates);
  const runs = dayRuns(dates);
  // The page version starts at the window's edge: the first day's heights run on to the left.
  const lead = place === "page" ? -2000 : 0;

  const under = dates.map(() => 0);
  const stack = (own: number[]) => {
    const top = [...under];
    own.forEach((value, i) => (under[i] = Math.min(1, under[i] + value)));
    const x = (i: number) => at(shares[i] * 1000);
    const y = (value: number) => at(value * 1000);
    const path = runs
      .map(([a, b], run) => {
        const days = Array.from({ length: b - a + 1 }, (_, i) => a + i);
        const from = run === 0 && lead < 0 ? lead : null;
        const upper = days.map((i) => `${x(i)} ${y(top[i])}`);
        const lower = days.map((i) => `${x(i)} ${y(under[i])}`).reverse();
        // A single day still needs some width to be seen.
        if (a === b) {
          upper.push(`${at(shares[a] * 1000 + (dates.length === 1 ? 1000 : 6))} ${y(top[a])}`);
          lower.unshift(`${at(shares[a] * 1000 + (dates.length === 1 ? 1000 : 6))} ${y(under[a])}`);
        }
        if (from !== null) {
          upper.unshift(`${from} ${y(top[a])}`);
          lower.push(`${from} ${y(under[a])}`);
        }
        return `M${upper.join("L")}L${lower.join("L")}Z`;
      })
      .join("");
    const last = dates.length - 1;
    return { path, middle: (top[last] + under[last]) / 2 };
  };

  const list: RibbonBand[] = leaders.map(({ teamId, column }) => {
    const own = values.map((row) => row[column]);
    const color = teamColor(teamId);
    return { teamId, name: teamDisplay(teamId).shortName, color, ink: inkOn(color), values: own, ...stack(own) };
  });
  const others = teamIds.length - leaders.length;
  if (others > 0) {
    const own = under.map((sum) => Math.max(0, 1 - sum));
    list.push({ teamId: null, name: `${others} others`, color: REST, ink: inkOn(REST), values: own, ...stack(own) });
  }

  const layers = BANDS[place].map((band, index): RibbonLayer => {
    const spec = SPECS[place][index];
    const ends = list.map((entry) => entry.middle * spec.height);
    const spread = spreadOut(ends, spec.gap, spec.pad, spec.height - spec.pad);
    let sum = 0;
    const starts = list.flatMap((entry, i) => {
      const [top, tall] = [sum * spec.height, entry.values[0] * spec.height];
      sum += entry.values[0];
      return tall >= spec.inside ? [{ index: i, top: Math.round(top + tall / 2) }] : [];
    });
    const right = RIGHT[place][index];
    const edge = place === "page" ? pageEdge : noEdge;
    const left = (width: number) => (place === "page" ? Math.max(LEFT_PAD, edge(width)) : 0);
    // Day names sit in the ribbon's own box, so their places are checked in that box's widths.
    const inner: Band = { ...band, widths: band.widths.map((width) => width - left(width) - edge(width) - right) };
    const spotOf = (share: number, width: number, align: Spot["align"]): Spot => ({ pct: share * 100, px: 0, width, align });
    return {
      band,
      height: spec.height,
      leader: spec.leader,
      ends: ends.map((from, i) => ({ from, to: spread[i] })),
      starts: place === "page" ? starts : [],
      days: dayTicks(dates, inner, { spotOf, edge: noEdge, gap: place === "page" ? 30 : 16 }),
    };
  });
  return { dates, shares, bands: list, others, layers };
}
