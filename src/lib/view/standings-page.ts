// What /teams prints beside the published forecast: a team's last ten results, games behind,
// and what a full bar stands for. Counting only; no odds are computed here.

import type { Conference, LiveState, SeasonGame } from "@/lib/season/types";
import { oddsRows, type OddsRow } from "@/lib/view/odds";
import { conferenceOrder } from "@/lib/view/teams";

/** The figure the bars show, by its key in the address: /teams?show=title. */
export const STANDINGS_FIGURES = ["playoffs", "title", "wins"] as const;
export type StandingsFigure = (typeof STANDINGS_FIGURES)[number];

export function parseStandingsFigure(value: string | string[] | null | undefined): StandingsFigure {
  const one = Array.isArray(value) ? value[0] : value;
  return STANDINGS_FIGURES.find((figure) => figure === one) ?? "playoffs";
}

/** The query for a figure; the first figure is the page without one. */
export function standingsSearch(figure: StandingsFigure): string {
  return figure === "playoffs" ? "" : `?show=${figure}`;
}

type ResultGame = Pick<SeasonGame, "kind" | "status" | "tipUtc" | "homeId" | "awayId" | "homeScore" | "awayScore">;

/**
 * Each team's latest regular-season results, oldest first, true for a win: at most `count`,
 * fewer early in the season, none before its first game. The NBA Cup final, the play-in and
 * the playoffs are not in the standings, so they are not here either.
 */
export function lastResults(games: readonly ResultGame[], count = 10): Record<string, boolean[]> {
  const results: Record<string, boolean[]> = {};
  const finals = games
    .filter((game) => game.kind === "regular" && game.status === "final" && game.homeScore !== null && game.awayScore !== null)
    .sort((a, b) => a.tipUtc.localeCompare(b.tipUtc));
  for (const game of finals) {
    const homeWon = game.homeScore! > game.awayScore!;
    (results[game.homeId] ??= []).push(homeWon);
    (results[game.awayId] ??= []).push(!homeWon);
  }
  for (const id of Object.keys(results)) results[id] = results[id].slice(-count);
  return results;
}

/** Games behind the team in first place: never below 0, which a team with more games played can compute to. */
export function gamesBehind(
  team: Pick<OddsRow, "wins" | "losses">,
  leader: Pick<OddsRow, "wins" | "losses">,
): number {
  return Math.max(0, (leader.wins - team.wins + (team.losses - leader.losses)) / 2);
}

/** "4.5", or "–" for the leader and anyone level with him. */
export function formatGamesBehind(value: number): string {
  if (value === 0) return "–";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * The title chance a full bar stands for: the best team's, rounded up to the next 5 points and
 * at least 10, so the bars can be compared and the page can say what a full one is.
 */
export function titleFullBar(chances: readonly number[]): number {
  const best = Math.max(0, ...chances);
  return Math.min(100, Math.max(10, Math.ceil(Math.round(best * 1000) / 10 / 5) * 5)) / 100;
}

/**
 * A bar's width in percent of its track, at least 1: a chance no simulation hit still prints
 * "<1%", so its bar still shows. With `exact` a 0 is a settled fact, and has none.
 */
export function barShare(value: number, full: number, exact = false): number {
  if (full <= 0 || (exact && value <= 0)) return 0;
  return Math.round(Math.min(100, Math.max(1, (100 * value) / full)) * 100) / 100;
}

export type StandingsRow = OddsRow & {
  place: number;
  /** Latest results, oldest first, true for a win. */
  last: boolean[];
  behind: number;
};

export type Standings = {
  conferences: Record<Conference, StandingsRow[]>;
  /** What a full bar is, for each figure. */
  full: Record<StandingsFigure, number>;
};

/** Both conferences in order of record (`conferenceOrder`). */
export function standings(state: LiveState, games: readonly SeasonGame[]): Standings {
  const rows = new Map(oddsRows(state, games).map((row) => [row.teamId, row]));
  const last = lastResults(games);
  const conference = (key: Conference): StandingsRow[] => {
    const order = conferenceOrder(state.forecast.teams, key).map((team) => rows.get(team.teamId)!);
    return order.map((row, index) => ({
      ...row,
      place: index + 1,
      last: last[row.teamId] ?? [],
      behind: gamesBehind(row, order[0]),
    }));
  };
  const all = [...rows.values()];
  return {
    conferences: { East: conference("East"), West: conference("West") },
    full: {
      playoffs: 1,
      title: titleFullBar(all.map((row) => row.champion)),
      wins: Math.max(...all.map((row) => row.seasonLength)),
    },
  };
}
