// The ratings page's numbers: each team's published rating on the Elo scale, its likely
// range, the rating now with current absences taken off, how it has moved, and Classic Elo
// beside it. Everything comes from the published files the site already reads; nothing is
// estimated here, and nothing reads it back (tests/elo-isolation.test.ts). Units come from
// src/lib/elo/scale.ts, words from ratings-copy.ts. Tests: tests/view-ratings.test.ts.
//
// Odd data never breaks the page: each derived field falls back to null on its own, and the
// table prints a dash or leaves the column out.

import { classicNow } from "@/lib/elo/classic";
import { CLASSIC_CARRY } from "@/lib/elo/classic-data";
import { ELO_PER_POINT, eloRounded, meanPairSd, relativeSds } from "@/lib/elo/scale";
import { addDays, daysBetween } from "@/lib/season/dates";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import type { Conference, LiveState, SeasonGame } from "@/lib/season/types";
import { ratingRanks, teamDisplay } from "@/lib/view/teams";

export type RatingsRow = {
  teamId: string;
  /** Full name, which is also the sort order by team. */
  name: string;
  conference: Conference;
  wins: number;
  losses: number;
  /** The published full-strength rating, in points per game. */
  points: number;
  /** The same rating on the Elo scale, whole. */
  elo: number;
  /** One SD against the league average, on the Elo scale. */
  band: number | null;
  /** The rating after the points the season odds count for current absences, in points per game. */
  pointsNow: number | null;
  /** The same on the Elo scale, whole. */
  eloNow: number | null;
  /** eloNow − elo, so the printed numbers always add up. */
  cost: number | null;
  /** The move since `change7Since`: the difference of the two whole numbers. */
  change7: number | null;
  /** The whole Elo-scale rating on each history date, oldest first, ending with today's. */
  spark: number[] | null;
  /** Classic Elo, whole, and its place among the 30 (unrounded). */
  classic: { elo: number; rank: number } | null;
  champion: number;
};

export type RatingsView = {
  /** Best rating first. */
  rows: RatingsRow[];
  /** The state's model counts absences: there is a "now". */
  modeled: boolean;
  /** Classic Elo could be worked out: every row has one. Otherwise none has. */
  classicShown: boolean;
  /** The narrowest and widest likely range today. */
  band: { low: number; high: number } | null;
  /** See `pairGap` below: teams closer than this are not reliably ordered. */
  pairGap: number | null;
  /** The league average of "now". */
  nowAverage: number | null;
  /** The smallest and largest absence charges today. */
  cost: { least: TeamCost; most: TeamCost } | null;
  change7Since: string | null;
  spark: {
    since: string;
    /** Each history date's place on the line, 0 to 1 by calendar day. */
    x: number[];
    /** Elo points from the bottom of a line to its top: the same for every team. */
    span: number;
  } | null;
  /** The chart's axis: ends and labeled ticks. */
  axis: { domain: [number, number]; ticks: number[] };
};

export type TeamCost = { code: string; elo: number };

/** What the view reads from the published state. */
export type RatingsState = Pick<LiveState, "season" | "slateEtDate" | "teamOrder" | "ratings" | "injury" | "currentRatings" | "forecast">;

/**
 * The history date the 7-day change is measured from: the last one at least 7 days before
 * the slate, reaching back at most 10 when days are missing. Null when there is none.
 */
export function change7Baseline(dates: readonly string[], slateEtDate: string): string | null {
  const latest = addDays(slateEtDate, -7);
  const earliest = addDays(slateEtDate, -10);
  return dates.filter((date) => date >= earliest && date <= latest).at(-1) ?? null;
}

const AXIS_AT_LEAST: [number, number] = [1150, 1750];

/**
 * The chart's axis: every mark inside it, a tick each 100. It ends halfway between two
 * ticks, so no label sticks out over the edge and into the next column's heading.
 */
export function ratingsAxis(rows: ReadonlyArray<Pick<RatingsRow, "elo" | "band" | "eloNow">>, atLeast = AXIS_AT_LEAST): RatingsView["axis"] {
  const marks = rows.flatMap(({ elo, band, eloNow }) => [elo - (band ?? 0), elo + (band ?? 0), eloNow ?? elo]);
  const low = Math.floor((Math.min(atLeast[0], ...marks) - 50) / 100) * 100 + 50;
  const high = Math.ceil((Math.max(atLeast[1], ...marks) - 50) / 100) * 100 + 50;
  const ticks: number[] = [];
  for (let tick = low + 50; tick < high; tick += 100) ticks.push(tick);
  return { domain: [low, high], ticks };
}

/** Home court now, from the state behind the ratings: points per game and Elo points. */
export function homeCourt(state: Pick<LiveState, "ratings" | "teamOrder">): { points: number; elo: number } | null {
  const points = state.ratings.mean[state.teamOrder.length];
  return Number.isFinite(points) ? { points, elo: Math.round(ELO_PER_POINT * points) } : null;
}

/** The SD of the difference between two teams' ratings, averaged over every pair: Elo points, to the nearest 10. */
export function pairGap(state: Pick<LiveState, "ratings" | "teamOrder">): number | null {
  const teams = state.teamOrder.length;
  const sd = meanPairSd(state.ratings.cov, teams + 1, teams);
  return sd === null ? null : Math.round((ELO_PER_POINT * sd) / 10) * 10;
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Published ratings by date for this season, or null when the history cannot supply them. */
function ratingHistory(state: RatingsState, history: OddsHistoryFile | null) {
  if (!history || history.season !== state.season) return null;
  const columns = new Map(history.teamIds.map((teamId, index) => [teamId, index]));
  const teams = state.forecast.teams.map((team) => team.teamId);
  if (!teams.every((teamId) => columns.has(teamId))) return null;
  const past = history.dates
    .map((date, index) => ({ date, row: history.rating[index] }))
    .filter(({ date, row }) => date < state.slateEtDate && row?.length === history.teamIds.length && row.every(Number.isFinite));
  if (past.length === 0) return null;
  return {
    dates: past.map(({ date }) => date),
    /** One team's whole Elo-scale rating on each of those dates. */
    elos: (teamId: string) => past.map(({ row }) => eloRounded(row[columns.get(teamId)!])),
  };
}

/** `games` is the season's schedule, which Classic Elo replays; the 548 rating comes from `state` alone. */
export function ratingsView(state: RatingsState, history: OddsHistoryFile | null, games: readonly SeasonGame[]): RatingsView {
  const { teams } = state.forecast;
  const modeled = state.injury !== null;
  const { cov } = state.ratings;
  const size = state.teamOrder.length + 1;
  const sds = relativeSds(cov, size, state.teamOrder.length);
  const bands = sds ? new Map(state.teamOrder.map((teamId, index) => [teamId, Math.round(ELO_PER_POINT * sds[index])])) : null;
  const past = ratingHistory(state, history);
  const baseline = past ? change7Baseline(past.dates, state.slateEtDate) : null;
  const baselineIndex = past && baseline ? past.dates.indexOf(baseline) : -1;
  // The published ratings count every final in the same games file, so both cover the same results.
  const classic = classicNow(CLASSIC_CARRY, state.season, games);
  const classicRanks = classic ? ratingRanks(Object.entries(classic).map(([teamId, rating]) => ({ teamId, rating }))) : null;

  const rows = teams
    .map((team): RatingsRow => {
      const display = teamDisplay(team.teamId);
      const elo = eloRounded(team.rating);
      const now = modeled ? state.currentRatings[team.teamId] : undefined;
      const pointsNow = now !== undefined && Number.isFinite(now) ? now : null;
      const eloNow = pointsNow === null ? null : eloRounded(pointsNow);
      const elos = past ? past.elos(team.teamId) : null;
      return {
        teamId: team.teamId,
        name: display.name,
        conference: display.conference,
        wins: team.wins,
        losses: team.losses,
        points: team.rating,
        elo,
        band: bands?.get(team.teamId) ?? null,
        pointsNow,
        eloNow,
        cost: eloNow === null ? null : eloNow - elo,
        change7: elos && baselineIndex >= 0 ? elo - elos[baselineIndex] : null,
        spark: elos ? [...elos, elo] : null,
        classic: classic && classicRanks ? { elo: Math.round(classic[team.teamId]), rank: classicRanks[team.teamId] } : null,
        champion: team.champion,
      };
    })
    .sort((a, b) => b.points - a.points);

  const bandValues = rows.flatMap((row) => (row.band === null ? [] : [row.band]));
  const everyNow = rows.every((row) => row.eloNow !== null);
  // Ordered by the charge the table prints, so the note never names a team another row beats;
  // teams that print the same one go by the unrounded charge.
  const charged = everyNow
    ? rows
        .map((row) => ({ code: teamDisplay(row.teamId).code, elo: row.cost!, points: row.points - state.currentRatings[row.teamId] }))
        .sort((a, b) => b.elo - a.elo || a.points - b.points)
    : [];
  const least = charged.at(0);
  const most = charged.at(-1);
  const ranges = rows.flatMap((row) => (row.spark ? [Math.max(...row.spark) - Math.min(...row.spark)] : []));

  return {
    rows,
    modeled,
    classicShown: classic !== null,
    band: bandValues.length === rows.length && rows.length > 0 ? { low: Math.min(...bandValues), high: Math.max(...bandValues) } : null,
    pairGap: pairGap(state),
    nowAverage: everyNow && rows.length > 0 ? Math.round(mean(rows.map((row) => row.eloNow!))) : null,
    cost: least && most ? { least: { code: least.code, elo: least.elo }, most: { code: most.code, elo: most.elo } } : null,
    change7Since: baseline,
    spark: past
      ? {
          since: past.dates[0],
          x: dayFractions([...past.dates, state.slateEtDate]),
          // Never flatter than the axis step, so a quiet first week does not read as a wild one.
          span: Math.max(50, ...ranges),
        }
      : null,
    axis: ratingsAxis(rows),
  };
}

/** Each date's place between the first and the last, 0 to 1, by calendar day. */
function dayFractions(dates: readonly string[]): number[] {
  const length = daysBetween(dates[0], dates.at(-1)!);
  return dates.map((date) => daysBetween(dates[0], date) / length);
}
