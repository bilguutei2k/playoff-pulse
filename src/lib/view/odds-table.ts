// The table "Every team" on /odds: the axis its projected wins share and the three ends of a
// season behind the seeds. Published numbers, placed or added. Tests: tests/odds-table.test.ts.

import type { OddsRow } from "@/lib/view/odds";

/** The wins at both ends of the axis, and the round tens that stand over it. */
export type WinsAxis = { from: number; to: number; ticks: number[] };

/** The drawn axis; a season with a better or a worse team than that widens it. */
const FROM = 8;
const TO = 70;
const TICKS = [20, 40, 60];

/** One axis for all thirty, whichever conference shows, so a bar keeps its place when the tab changes. */
export function winsAxis(rows: ReadonlyArray<Pick<OddsRow, "projectedWinsP10" | "projectedWinsP90">>): WinsAxis {
  const from = Math.min(FROM, ...rows.map((row) => row.projectedWinsP10 - 1));
  const to = Math.max(TO, ...rows.map((row) => row.projectedWinsP90 + 1));
  return { from: Math.max(0, Math.floor(from)), to: Math.ceil(to), ticks: TICKS };
}

/** A number of wins as a percent of the axis, from 0 to 100. */
export function winsPlace(wins: number, { from, to }: Pick<WinsAxis, "from" | "to">): number {
  return Math.round(Math.min(100, Math.max(0, (100 * (wins - from)) / (to - from))) * 100) / 100;
}

/** Straight in, play-in, out: the published chances of the first two, and the seeds from eleventh down added up. */
export function seedGroups({ topSix, playIn, seeds }: Pick<OddsRow, "topSix" | "playIn" | "seeds">): [number, number, number] {
  const out = seeds.slice(10).reduce((sum, share) => sum + share, 0);
  return [topSix, playIn, Math.min(1, Math.round(out * 1e4) / 1e4)];
}
