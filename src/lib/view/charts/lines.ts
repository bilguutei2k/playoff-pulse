// Several teams' numbers over the season as lines: playoff odds, title odds or projected wins,
// one number a day. The leaders have a color and a label at the end, the rest are gray for
// company. Values are the published ones, never smoothed; a long gap without data is left open.
// Pure, and small enough for the browser. Tests: tests/charts-lines.test.ts.

import { tooClose } from "@/lib/season/team-colors";
import { dayRuns, dayShares } from "@/lib/view/charts/days";
import { spreadOut } from "@/lib/view/charts/place";
import { teamColor } from "@/lib/view/teams";

export type LineKind = "chance" | "wins";
/** The value at the top of the axis, and the grid's values from zero up. */
export type LineScale = { max: number; ticks: number[] };

/** Four to six round steps above the highest value; a chance's axis never runs past 100%. */
export function lineScale(top: number, kind: LineKind): LineScale {
  const steps = kind === "wins" ? [10, 20] : [0.01, 0.02, 0.05, 0.1, 0.25];
  const least = kind === "wins" ? 10 : 0.05;
  const limit = kind === "wins" ? Infinity : 1;
  const need = Math.min(limit, Math.max(least, top * 1.04));
  const step = steps.find((size) => need / size <= 5 + 1e-9) ?? steps[steps.length - 1];
  const count = Math.ceil(need / step - 1e-9);
  // Rounded, or three steps of 0.1 would read as 0.30000000000000004.
  const ticks = Array.from({ length: count + 1 }, (_, i) => Math.round(i * step * 100) / 100);
  return { max: ticks[count], ticks };
}

const at = (value: number) => String(Math.round(value * 10) / 10);

/** One line in a 1000 by 1000 box, a dot's width wide where a day stands alone. */
export function linePath(values: readonly number[], dates: readonly string[], max: number): string {
  const shares = dayShares(dates);
  const y = (i: number) => at(1000 - (Math.min(values[i], max) / max) * 1000);
  return dayRuns(dates)
    .map(([a, b]) => {
      if (a === b) return `M${at(shares[a] * 1000)} ${y(a)}h${dates.length === 1 ? 1000 : 4}`;
      return `M${Array.from({ length: b - a + 1 }, (_, i) => `${at(shares[a + i] * 1000)} ${y(a + i)}`).join("L")}`;
    })
    .join("");
}

export type LineEnd = { teamId: string; /** The line's end and its label's middle, px from the top. */ from: number; to: number };

/** End labels from the top down, each in a row of its own. */
export function lineEnds(ends: ReadonlyArray<{ teamId: string; value: number }>, max: number, height: number, gap: number): LineEnd[] {
  const sorted = [...ends].sort((a, b) => b.value - a.value);
  const from = sorted.map(({ value }) => (1 - Math.min(value, max) / max) * height);
  const to = spreadOut(from, gap, 0, height);
  return sorted.map(({ teamId }, i) => ({ teamId, from: from[i], to: to[i] }));
}

/** Patterns for lines of one color, in the order they are used: dash, dot, dash-dot, long dash, dash-dot-dot, short dash, wide dots, long-short. */
const DASHES = ["9 5", "2 4", "12 4 2 4", "20 5", "12 4 2 4 2 4", "5 3", "2 8", "20 4 6 4"] as const;

export type LineStyle = { color: string; /** Null for a solid line. */ dash: string | null };

/**
 * A team's line wears the color it has everywhere on the site. Where that is close to a line
 * before it (the Rockets' red and the Raptors'), it is dashed, with a pattern none of those has.
 */
export function lineStyles(teamIds: readonly string[]): Record<string, LineStyle> {
  const styles: Record<string, LineStyle> = {};
  for (const teamId of teamIds) {
    const color = teamColor(teamId);
    const close = Object.values(styles).filter((style) => tooClose(style.color, color));
    const taken = new Set(close.map((style) => style.dash));
    styles[teamId] = { color, dash: close.length === 0 ? null : (DASHES.find((dash) => !taken.has(dash)) ?? DASHES[0]) };
  }
  return styles;
}
