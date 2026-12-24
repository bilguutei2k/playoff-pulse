// Data for the odds page's charts over time: one dates × teams matrix per measure. Title odds
// come from the published state's history; playoff odds and projected wins come from the odds
// history view and are null without it. Values are copied, never computed; for the browser
// they are packed as whole numbers and unpacked to the same values. Tests: tests/odds-chart.test.ts.

import type { ChartMeasure } from "@/app/odds/query";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { TeamHistoryPoint } from "@/lib/season/types";
import { formatLongDay } from "@/lib/utils/dates";

/** values[i][j] is team teamIds[j] on dates[i]. */
export type ChartSeries = { dates: string[]; teamIds: string[]; values: number[][] };

export type OddsChartData = Record<ChartMeasure, ChartSeries | null> & { champion: ChartSeries };

export function oddsChartData(history: readonly TeamHistoryPoint[], odds: OddsHistoryFile | null): OddsChartData {
  const points = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const teamIds = SEASON_TEAMS.map((team) => team.id);
  const champion: ChartSeries = {
    dates: points.map((point) => point.date),
    teamIds,
    values: points.map((point) => teamIds.map((teamId) => point.champion[teamId] ?? 0)),
  };
  const fromView = (metric: "makePlayoffs" | "projectedWins"): ChartSeries | null =>
    odds && odds.dates.length > 0 ? { dates: odds.dates, teamIds: odds.teamIds, values: odds[metric] } : null;
  return { champion, makePlayoffs: fromView("makePlayoffs"), projectedWins: fromView("projectedWins") };
}

/**
 * A series on its way to the browser: a list a team, each day's published value as a whole
 * number. The job publishes chances to four decimals and wins to two, so nothing is lost.
 */
export type PackedSeries = { dates: string[]; teams: Record<string, number[]> };

const UNITS: Record<ChartMeasure, number> = { champion: 1e4, makePlayoffs: 1e4, projectedWins: 1e2 };

export function packSeries(series: ChartSeries, measure: ChartMeasure): PackedSeries {
  return {
    dates: series.dates,
    teams: Object.fromEntries(series.teamIds.map((teamId, j) => [teamId, series.values.map((row) => Math.round(row[j] * UNITS[measure]))])),
  };
}

/** One team's values back as published, a day each. */
export function unpackTeam(series: PackedSeries, teamId: string, measure: ChartMeasure): number[] {
  return (series.teams[teamId] ?? []).map((value) => value / UNITS[measure]);
}

/** "October" for a history that starts on October 31: what "since" says in a heading. */
export function sinceMonth(dates: readonly string[]): string | null {
  return dates.length === 0 ? null : formatLongDay(dates[0]).split(", ")[1].split(" ")[0];
}
