// Pure pieces of the Top 20's in-house dataset: shooting, possessions, on/off from stints,
// opponent-adjusted team margins, credit share, absences and playoff series. The reading and
// writing is scripts/rankings/build-inhouse.ts. Pure: no fetch, no file access, no clock.

import type { Stint } from "@/lib/score/types";
import type { Absence, PlayoffRound, Totals } from "@/lib/rankings/types";

// ---------------------------------------------------------------------------
// Shooting and totals
// ---------------------------------------------------------------------------

/** True shooting: PTS / (2 (FGA + 0.44 FTA)); null with no attempts. */
export function trueShooting(points: number, fieldGoalsAttempted: number, freeThrowsAttempted: number): number | null {
  const attempts = fieldGoalsAttempted + 0.44 * freeThrowsAttempted;
  return attempts > 0 ? points / (2 * attempts) : null;
}

export function emptyTotals(): Totals {
  return {
    points: 0,
    offensiveRebounds: 0,
    defensiveRebounds: 0,
    rebounds: 0,
    assists: 0,
    steals: 0,
    blocks: 0,
    turnovers: 0,
    fouls: 0,
    fieldGoalsMade: 0,
    fieldGoalsAttempted: 0,
    threePointersMade: 0,
    threePointersAttempted: 0,
    freeThrowsMade: 0,
    freeThrowsAttempted: 0,
  };
}

type CountingLine = Omit<Totals, "rebounds">;

export function addToTotals(totals: Totals, line: CountingLine): void {
  totals.points += line.points;
  totals.offensiveRebounds += line.offensiveRebounds;
  totals.defensiveRebounds += line.defensiveRebounds;
  totals.rebounds += line.offensiveRebounds + line.defensiveRebounds;
  totals.assists += line.assists;
  totals.steals += line.steals;
  totals.blocks += line.blocks;
  totals.turnovers += line.turnovers;
  totals.fouls += line.fouls;
  totals.fieldGoalsMade += line.fieldGoalsMade;
  totals.fieldGoalsAttempted += line.fieldGoalsAttempted;
  totals.threePointersMade += line.threePointersMade;
  totals.threePointersAttempted += line.threePointersAttempted;
  totals.freeThrowsMade += line.freeThrowsMade;
  totals.freeThrowsAttempted += line.freeThrowsAttempted;
}

// ---------------------------------------------------------------------------
// Possessions and on/off from stints
// ---------------------------------------------------------------------------

/** Running on/off sums for one player in one team's games. */
export type OnOffSums = { onPossessions: number; onFor: number; onAgainst: number; offPossessions: number; offFor: number; offAgainst: number };

export const emptyOnOff = (): OnOffSums => ({ onPossessions: 0, onFor: 0, onAgainst: 0, offPossessions: 0, offFor: 0, offAgainst: 0 });

/**
 * Adds one game's stints to the on/off sums of the given players of one side. A stint's
 * possessions are the mean of both sides' possessions in it (each side's possessions while
 * he is on the court). `players` are those who played for that side in the game.
 */
export function addStintsOnOff(stints: readonly Stint[], side: "home" | "away", players: readonly string[], sums: Map<string, OnOffSums>): void {
  for (const athleteId of players) if (!sums.has(athleteId)) sums.set(athleteId, emptyOnOff());
  for (const stint of stints) {
    const five = side === "home" ? stint.home : stint.away;
    const possessions = (stint.homePossessions + stint.awayPossessions) / 2;
    const scored = side === "home" ? stint.homePoints : stint.awayPoints;
    const allowed = side === "home" ? stint.awayPoints : stint.homePoints;
    for (const athleteId of players) {
      const entry = sums.get(athleteId) as OnOffSums;
      if (five.includes(athleteId)) {
        entry.onPossessions += possessions;
        entry.onFor += scored;
        entry.onAgainst += allowed;
      } else {
        entry.offPossessions += possessions;
        entry.offFor += scored;
        entry.offAgainst += allowed;
      }
    }
  }
}

/** Net per 100 possessions; null with no possessions. */
export const per100 = (scored: number, allowed: number, possessions: number): number | null =>
  possessions > 0 ? (100 * (scored - allowed)) / possessions : null;

// ---------------------------------------------------------------------------
// Opponent-adjusted team margin
// ---------------------------------------------------------------------------

/**
 * One game's team margin per 100 possessions adjusted for the opponent and home court:
 *
 *   adjusted = 100 × (points − opponent points) / possessions + opponent's season net − s × homeEdge,
 *
 * where s is +1 at home, −1 away and 0 at a neutral site, and homeEdge is the season's mean
 * home margin per 100. A team that beats a strong opponent on the road gets the most credit.
 */
export function adjustedGameNet(input: {
  points: number;
  opponentPoints: number;
  possessions: number;
  opponentNet: number;
  venue: "home" | "away" | "neutral";
  homeEdge: number;
}): number {
  const sign = input.venue === "home" ? 1 : input.venue === "away" ? -1 : 0;
  return (100 * (input.points - input.opponentPoints)) / input.possessions + input.opponentNet - sign * input.homeEdge;
}

// ---------------------------------------------------------------------------
// Credit share
// ---------------------------------------------------------------------------

export type CreditInput = { athleteId: string; minutes: number; rating: number | null };

/**
 * Credit share on one team-season (criteria v1, Winning; Stage 2 brief): (rating + offset) ×
 * minutes, positives only, over the same summed over the team's top `topN` players by that
 * product. A player outside the top `topN` is added to his own denominator (his product is
 * then at most the eighth's). Players without a rating get null and add nothing to anyone's
 * denominator. Ties in the product break by ID.
 */
export function creditShares(players: readonly CreditInput[], topN: number, offset: number): Map<string, number | null> {
  const value = (player: CreditInput) => (player.rating === null ? 0 : Math.max(0, (player.rating + offset) * player.minutes));
  const rated = players
    .filter((player) => player.rating !== null)
    .sort((a, b) => value(b) - value(a) || (a.athleteId < b.athleteId ? -1 : 1));
  const top = rated.slice(0, topN);
  const topIds = new Set(top.map((player) => player.athleteId));
  const topSum = top.reduce((sum, player) => sum + value(player), 0);
  const output = new Map<string, number | null>();
  for (const player of players) {
    if (player.rating === null) {
      output.set(player.athleteId, null);
      continue;
    }
    const denominator = topIds.has(player.athleteId) ? topSum : topSum + value(player);
    output.set(player.athleteId, denominator > 0 ? value(player) / denominator : 0);
  }
  return output;
}

/**
 * Team-centred ratings (criteria v2, ruling D8.2): each rating minus the team's
 * minutes-weighted mean rating over every player of that team-season phase with a rating.
 * A player without a rating stays null and adds nothing to the mean. Removes the team's
 * quality from the rating before credit share, so a team's success is not counted twice.
 */
export function teamCentred(players: readonly CreditInput[]): CreditInput[] {
  let sum = 0;
  let minutes = 0;
  for (const player of players) {
    if (player.rating === null || !(player.minutes > 0)) continue;
    sum += player.rating * player.minutes;
    minutes += player.minutes;
  }
  const teamMean = minutes > 0 ? sum / minutes : 0;
  return players.map((player) => ({ ...player, rating: player.rating === null ? null : player.rating - teamMean }));
}

/** Ranks by minutes, 1 = most; ties break by athlete ID. */
export function minutesRanks(players: ReadonlyArray<{ athleteId: string; minutes: number }>): Map<string, number> {
  const sorted = [...players].sort((a, b) => b.minutes - a.minutes || (a.athleteId < b.athleteId ? -1 : 1));
  return new Map(sorted.map((player, i) => [player.athleteId, i + 1]));
}

// ---------------------------------------------------------------------------
// Absences
// ---------------------------------------------------------------------------

/** Every maximal run of team games he did not play, from his team games in date order. */
export function absences(games: ReadonlyArray<{ etDate: string; played: boolean }>): Absence[] {
  const output: Absence[] = [];
  let current: Absence | null = null;
  for (const game of games) {
    if (game.played) {
      if (current) output.push(current);
      current = null;
    } else if (current) {
      current.end = game.etDate;
      current.games += 1;
    } else {
      current = { start: game.etDate, end: game.etDate, games: 1 };
    }
  }
  if (current) output.push(current);
  return output;
}

/** Missed games with each continuous absence counted as at most `cap`. */
export function cappedMissed(runs: readonly Absence[], cap: number): number {
  return runs.reduce((sum, run) => sum + Math.min(run.games, cap), 0);
}

// ---------------------------------------------------------------------------
// Playoff series
// ---------------------------------------------------------------------------

export type PlayoffGame = { id: string; etDate: string; round: string; homeId: string; awayId: string; homeScore: number; awayScore: number };

export type DerivedSeries = {
  round: PlayoffRound;
  teams: [string, string];
  wins: Record<string, number>;
  /** The team with four wins, or null when neither has four. */
  winner: string | null;
  gameIds: string[];
};

const ROUNDS: readonly PlayoffRound[] = ["first-round", "conference-semifinal", "conference-final", "finals"];

/**
 * Series from a season's final playoff games: games grouped by round and the pair of teams;
 * the winner is the side with four wins. Throws on an unknown round label.
 */
export function deriveSeries(games: readonly PlayoffGame[]): DerivedSeries[] {
  const byKey = new Map<string, DerivedSeries>();
  for (const game of [...games].sort((a, b) => (a.etDate < b.etDate ? -1 : a.etDate > b.etDate ? 1 : a.id < b.id ? -1 : 1))) {
    if (!ROUNDS.includes(game.round as PlayoffRound)) throw new Error(`playoff game ${game.id} has round ${game.round}`);
    const teams = [game.homeId, game.awayId].sort() as [string, string];
    const key = `${game.round}|${teams.join("|")}`;
    const series = byKey.get(key) ?? { round: game.round as PlayoffRound, teams, wins: { [teams[0]]: 0, [teams[1]]: 0 }, winner: null, gameIds: [] };
    const winner = game.homeScore > game.awayScore ? game.homeId : game.awayId;
    series.wins[winner] += 1;
    series.gameIds.push(game.id);
    byKey.set(key, series);
  }
  for (const series of byKey.values()) {
    const four = series.teams.filter((team) => series.wins[team] === 4);
    series.winner = four.length === 1 && series.teams.every((team) => series.wins[team] <= 4) ? four[0] : null;
  }
  return [...byKey.values()].sort((a, b) => ROUNDS.indexOf(a.round) - ROUNDS.indexOf(b.round) || (a.teams[0] < b.teams[0] ? -1 : 1));
}
