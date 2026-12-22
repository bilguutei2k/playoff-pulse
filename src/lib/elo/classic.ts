// Classic Elo: FiveThirtyEight's published NBA Elo formula, shown beside the 548 rating on
// /rankings for comparison. It moves only with final scores and knows nothing about players,
// injuries or rest. It is a reproduction, so its constants are FiveThirtyEight's and are never
// tuned, and no 548 forecast reads it (tests/elo-isolation.test.ts).
//
// It starts from FiveThirtyEight's ratings before the 2014-15 season and runs over 548's
// stored results. Completed seasons are replayed once, by scripts/elo/build-classic-data.ts,
// which keeps only the ratings they end on (classic-data.ts); a page replays the live season
// from there. At the end of 2022-23, the last season FiveThirtyEight published, the replay is
// within one point of its ratings for every team (tests/classic-elo.test.ts).

import { isRatable } from "@/lib/season/ratings";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { SeasonGame } from "@/lib/season/types";

/**
 * Where the starting ratings come from, and what the replay is checked against. The file's own
 * address now leads elsewhere, so readers are sent to FiveThirtyEight's data folder, which
 * names it; the archived copy is the one used.
 */
export const CLASSIC_SOURCE = {
  file: "nba_elo.csv",
  page: "https://github.com/fivethirtyeight/data/tree/master/nba-forecasts",
  original: "https://projects.fivethirtyeight.com/nba-model/nba_elo.csv",
  archived: "https://web.archive.org/web/20231024142254/https://projects.fivethirtyeight.com/nba-model/nba_elo.csv",
  archivedOn: "2023-10-24",
  sha256: "26944ae477b6cd57f3baf2527ad33c4d52386b4eaa0e5b29d49310dddb43f689",
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
} as const;

/** FiveThirtyEight's constants. */
export const CLASSIC = {
  k: 20,
  /** Elo points for the home team; none on a neutral floor. */
  homeAdvantage: 100,
  /** A new season keeps this much of a rating; the rest is `carryMean`. */
  carry: 0.75,
  carryMean: 1505,
  marginAdd: 3,
  marginPower: 0.8,
  marginBase: 7.5,
  marginPerEdge: 0.006,
} as const;

/** Ratings by team id, during or at the end of a season (by ending year: 2027 is 2026-27). */
export type ClassicState = { season: number; ratings: Record<string, number> };

/** The home team's pre-game edge in Elo points. */
const homeEdge = (homeElo: number, awayElo: number, neutral: boolean) =>
  homeElo + (neutral ? 0 : CLASSIC.homeAdvantage) - awayElo;

/** The formula's expected result for the home team, 0 to 1. Part of the update; never shown. */
export function classicExpected(homeElo: number, awayElo: number, neutral: boolean): number {
  return 1 / (1 + 10 ** (-homeEdge(homeElo, awayElo, neutral) / 400));
}

/** Both ratings after a result. What one team gains the other loses. */
export function classicUpdate(
  homeElo: number,
  awayElo: number,
  homeScore: number,
  awayScore: number,
  neutral: boolean,
): { home: number; away: number } {
  if (homeScore === awayScore) throw new Error("A final score has a winner.");
  const homeWon = homeScore > awayScore;
  const edge = homeEdge(homeElo, awayElo, neutral);
  // Larger margins move more, and a favorite's margin less than an underdog's.
  const margin =
    (Math.abs(homeScore - awayScore) + CLASSIC.marginAdd) ** CLASSIC.marginPower /
    (CLASSIC.marginBase + CLASSIC.marginPerEdge * (homeWon ? edge : -edge));
  const shift = CLASSIC.k * margin * ((homeWon ? 1 : 0) - classicExpected(homeElo, awayElo, neutral));
  return { home: homeElo + shift, away: awayElo - shift };
}

/** The next season's opening ratings: every team a quarter of the way to 1505. */
export function classicCarryOver({ season, ratings }: ClassicState): ClassicState {
  const opening = Object.entries(ratings).map(([teamId, elo]) => [teamId, CLASSIC.carry * elo + (1 - CLASSIC.carry) * CLASSIC.carryMean]);
  return { season: season + 1, ratings: Object.fromEntries(opening) };
}

/** A final the formula can read: a place in the order, two rated teams, two scores and a winner. */
function isReadable({ tipUtc, homeId, awayId, homeScore, awayScore }: SeasonGame, ratings: Record<string, number>): boolean {
  const placed = Number.isFinite(Date.parse(tipUtc)) && homeId in ratings && awayId in ratings;
  return placed && Number.isFinite(homeScore) && Number.isFinite(awayScore) && homeScore !== awayScore;
}

/**
 * `start` after every final in `games` (regular season, cup final, play-in and playoffs), in
 * tip order, with the off-season step before each new season. It returns only the ratings at
 * the end. Throws on a final it cannot read, or one from before `start`.
 */
export function replayClassic(start: ClassicState, games: readonly SeasonGame[]): ClassicState {
  let state: ClassicState = { season: start.season, ratings: { ...start.ratings } };
  const finals = games.filter(isRatable).sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.id.localeCompare(b.id));
  for (const game of finals) {
    if (game.season < state.season) throw new Error(`Game ${game.id} is from season ${game.season}, before ${state.season}.`);
    while (state.season < game.season) state = classicCarryOver(state);
    const { ratings } = state;
    if (!isReadable(game, ratings)) throw new Error(`Game ${game.id} is not a result between two rated teams.`);
    const after = classicUpdate(ratings[game.homeId], ratings[game.awayId], game.homeScore!, game.awayScore!, game.neutral);
    ratings[game.homeId] = after.home;
    ratings[game.awayId] = after.away;
  }
  return state;
}

/**
 * Classic Elo today: `carry`, the ratings at the end of last season, after the off-season
 * step and the live season's finals. Null, never an error, when it cannot be right: `carry`
 * is not last season's or not the 30 teams, or a final cannot be read.
 */
export function classicNow(carry: ClassicState, liveSeason: number, games: readonly SeasonGame[]): Record<string, number> | null {
  const teams = Object.keys(carry.ratings);
  const wholeLeague = teams.length === SEASON_TEAMS.length && SEASON_TEAMS.every(({ id }) => Number.isFinite(carry.ratings[id]));
  if (carry.season !== liveSeason - 1 || !wholeLeague) return null;
  const finals = games.filter((game) => game.season === liveSeason && isRatable(game));
  if (!finals.every((game) => isReadable(game, carry.ratings))) return null;
  return replayClassic(classicCarryOver(carry), finals).ratings;
}
