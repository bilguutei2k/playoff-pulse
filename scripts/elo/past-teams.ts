// The past teams on /rankings: src/lib/elo/past-teams-data.ts, worked out from stored results.
// Written by build-past-teams.ts; tests/past-teams.test.ts builds it again and compares.
//
// The ratings are the published model's own replay of every stored game since 2004-05, asked for
// as the live job asks for today's: on the morning of the first play-in or playoff game, and on
// the day after the last game. Display only: nothing is fitted, forecast, scored or compared here,
// and 2024-25 and 2025-26, test seasons of 548's models, only have their ratings read.
//
// One thing differs from the live job. The job corrects final margins for missing players from
// 2020-21 on, the first season with stored box scores. For 2010-11 to 2019-20 the repository has
// player lines for the regular season (data/season/player-games), so this replay corrects those
// seasons too, and an older team is rated the way today's are. What those lines lack:
// - Made shots. `madeShots` works them out from the points. Checked against the full box scores,
//   no team's rating at the end of a season moves by a point on the Elo scale; the check is
//   recorded with the site's claims, under "Past teams".
// - Chicago's and New Orleans's games from 2012-13 to 2017-18, which ESPN has no box scores for,
//   and every playoff game. Those count at their final score, as the job counts any game
//   without a box score.
//
// It reads stored seasons only, never data of the season in progress (tests/elo-isolation.test.ts).

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import type { PastTeam, PastTeams } from "../../src/lib/elo/past-teams";
import { ELO_PER_POINT, meanPairSd } from "../../src/lib/elo/scale";
import { gameScore, type StoredLine } from "../../src/lib/season/box-scores";
import { addDays } from "../../src/lib/season/dates";
import { publishedModelAt } from "../../src/lib/season/published-model";
import { isRatable } from "../../src/lib/season/ratings";
import { SEASON_TEAMS, teamIndex } from "../../src/lib/season/teams";
import type { PlayoffRound, SeasonGame } from "../../src/lib/season/types";
import { NAME_SEASONS, loadAvailabilityData } from "../live/availability-store";

const STORE = path.join(__dirname, "..", "..", "data", "season");

/** The seasons whose champion and highest-rated team are listed (by ending year). */
const SEASONS = { first: 2021, last: 2026 };

/** Famous teams from before them: season and ESPN team id. */
const FAMOUS: ReadonlyArray<[season: number, teamId: string]> = [
  [2013, "14"], // Heat
  [2014, "24"], // Spurs
  [2016, "9"], // Warriors
  [2016, "5"], // Cavaliers
  [2016, "20"], // 76ers
  [2017, "9"], // Warriors
];

/** The seasons with player lines but no stored box scores. */
const PLAYER_LINE_SEASONS = Array.from({ length: 10 }, (_, index) => 2011 + index);

/** About what the league makes of its free throws: 75% to 77% in every season of `PLAYER_LINE_SEASONS`. */
const FREE_THROW_SHARE = 0.77;

/** Every stored season, oldest first, each in order of tip-off as the job replays it. */
function storedGames(): SeasonGame[] {
  const directory = path.join(STORE, "games");
  return fs
    .readdirSync(directory)
    .map((name) => Number(path.basename(name, ".json")))
    .filter((season) => season <= SEASONS.last)
    .sort((a, b) => a - b)
    .flatMap((season) => JSON.parse(fs.readFileSync(path.join(directory, `${season}.json`), "utf-8")) as SeasonGame[])
    .sort((a, b) => a.season - b.season || Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.id.localeCompare(b.id));
}

/**
 * Field goals and free throws made, from what the player lines have: points = 2 × FGM + 3PM + FTM.
 * Of the counts that fit, the one nearest a league-average free-throw shooter.
 */
export function madeShots(points: number, fieldGoalsAttempted: number, freeThrowsAttempted: number, threePointersMade: number) {
  let best: { fieldGoalsMade: number; freeThrowsMade: number } | null = null;
  const miss = (made: number) => Math.abs(made - FREE_THROW_SHARE * freeThrowsAttempted);
  for (let freeThrowsMade = 0; freeThrowsMade <= freeThrowsAttempted; freeThrowsMade += 1) {
    const fieldGoalsMade = (points - threePointersMade - freeThrowsMade) / 2;
    if (!Number.isInteger(fieldGoalsMade) || fieldGoalsMade < threePointersMade || fieldGoalsMade > fieldGoalsAttempted) continue;
    if (best === null || miss(freeThrowsMade) < miss(best.freeThrowsMade)) best = { fieldGoalsMade, freeThrowsMade };
  }
  return best;
}

type PlayerGames = { stats: string[]; games: Record<string, Record<string, Array<[string, number, ...number[]]>>> };

/** Box scores as the replay reads them, from the player lines of one season. */
function playerLineBoxScores(season: number): Array<[gameId: string, box: Record<string, StoredLine[]>]> {
  const file = path.join(STORE, "player-games", `${season}.json.gz`);
  const { stats, games } = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf-8")) as PlayerGames;
  return Object.entries(games).flatMap(([gameId, teams]) => {
    const box = Object.entries(teams).map(([teamId, lines]): [string, StoredLine[]] => [
      teamId,
      lines.map(([athleteId, minutes, ...values]) => {
        const stat = (name: string) => values[stats.indexOf(name)];
        const made = madeShots(stat("points"), stat("fieldGoalsAttempted"), stat("freeThrowsAttempted"), stat("threePointersMade"));
        if (!made) throw new Error(`${season}, game ${gameId}: no made shots add up to player ${athleteId}'s points`);
        const score = gameScore({
          ...made,
          points: stat("points"),
          fieldGoalsAttempted: stat("fieldGoalsAttempted"),
          freeThrowsAttempted: stat("freeThrowsAttempted"),
          offensiveRebounds: stat("offensiveRebounds"),
          defensiveRebounds: stat("defensiveRebounds"),
          assists: stat("assists"),
          steals: stat("steals"),
          blocks: stat("blocks"),
          turnovers: stat("turnovers"),
          fouls: stat("fouls"),
        });
        // Rounded as the stored box scores are.
        return [athleteId, Math.round(minutes), Number(score.toFixed(1))];
      }),
    ]);
    // A game without lines for both teams stays out: the replay then counts it at its final score.
    return box.length === 2 && box.every(([, lines]) => lines.length > 0) ? [[gameId, Object.fromEntries(box)]] : [];
  });
}

type Ratings = {
  /** Every team's, in points per game, in SEASON_TEAMS order. */
  points: number[];
  /** The SD of the difference between two teams, averaged over every pair. */
  pairSd: number;
};

/** The published model's ratings on the morning of an ET date, before that day's games. */
function ratingsReader(games: readonly SeasonGame[], playerLines: boolean): (etDate: string) => Ratings {
  // The one in force after every switch so far.
  const { engine, model } = publishedModelAt("9999-12-31");
  const stored = loadAvailabilityData(NAME_SEASONS, NAME_SEASONS.slice(1));
  const older = new Map(playerLines ? PLAYER_LINE_SEASONS.flatMap(playerLineBoxScores) : []);
  const source = { boxScores: (gameId: string) => stored.boxScores(gameId) ?? older.get(gameId), availability: stored.availability };
  return (etDate) => {
    const { state } = engine.replayFullStrength(games, model, source, { throughEtDate: etDate });
    return {
      points: SEASON_TEAMS.map(({ id }) => state.mean[teamIndex(id)]),
      pairSd: meanPairSd(Array.from(state.cov), SEASON_TEAMS.length + 1, SEASON_TEAMS.length)!,
    };
  };
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const thousandths = (value: number) => Number(value.toFixed(3));
const column = (teamId: string) => SEASON_TEAMS.findIndex(({ id }) => id === teamId);

const has = (teamId: string) => (game: SeasonGame) => game.homeId === teamId || game.awayId === teamId;
const wonBy = (teamId: string) => (game: SeasonGame) => (game.homeScore! > game.awayScore! ? game.homeId : game.awayId) === teamId;

const ROUNDS: PlayoffRound[] = ["first-round", "conference-semifinal", "conference-final", "finals"];

/** A team's last playoff series, or null when it missed the playoffs. */
function ending(games: readonly SeasonGame[], teamId: string): PastTeam["ending"] {
  const playoffs = games.filter((game) => game.kind === "playoff").filter(has(teamId));
  if (playoffs.length === 0) return null;
  const round = ROUNDS[Math.max(...playoffs.map((game) => ROUNDS.indexOf(game.round!)))];
  const series = playoffs.filter((game) => game.round === round);
  const wins = series.filter(wonBy(teamId)).length;
  const opponentId = series[0].homeId === teamId ? series[0].awayId : series[0].homeId;
  return { round, opponentId, wins, losses: series.length - wins };
}

/**
 * The whole data file. `playerLines: false` leaves out the player lines of 2010-11 to 2019-20,
 * which is the live job's own replay; the test measures how far the two are apart.
 */
export function buildPastTeams({ playerLines = true } = {}): PastTeams {
  const games = storedGames().filter(isRatable);
  const ratingsOn = ratingsReader(games, playerLines);
  const recent = Array.from({ length: SEASONS.last - SEASONS.first + 1 }, (_, index) => SEASONS.first + index);
  const seasons = new Map(
    [...new Set([...FAMOUS.map(([season]) => season), ...recent])].map((season) => {
      const own = games.filter((game) => game.season === season);
      const days = own.filter(({ kind }) => kind === "play-in" || kind === "playoff").map(({ etDate }) => etDate).sort();
      return [season, { games: own, before: ratingsOn(days[0]), after: ratingsOn(addDays(days[days.length - 1], 1)) }] as const;
    }),
  );

  const team = (season: number, teamId: string): PastTeam => {
    const { games: own, before, after } = seasons.get(season)!;
    const regular = own.filter((game) => game.kind === "regular").filter(has(teamId));
    const wins = regular.filter(wonBy(teamId)).length;
    const rating = before.points[column(teamId)];
    return {
      season,
      teamId,
      wins,
      losses: regular.length - wins,
      rating: thousandths(rating),
      rank: 1 + before.points.filter((other) => other > rating).length,
      after: thousandths(after.points[column(teamId)]),
      ending: ending(own, teamId),
    };
  };

  const groups = recent.map((season) => {
    const { games: own, before } = seasons.get(season)!;
    const champion = SEASON_TEAMS.find(({ id }) => {
      const last = ending(own, id);
      return last?.round === "finals" && last.wins === 4;
    });
    if (!champion) throw new Error(`${season} has no champion in the stored results`);
    const highest = SEASON_TEAMS[before.points.indexOf(Math.max(...before.points))];
    const playoffs = SEASON_TEAMS.filter(({ id }) => ending(own, id) !== null);
    if (playoffs.length !== 16) throw new Error(`${season} has ${playoffs.length} playoff teams in the stored results`);
    const rating = (id: string) => before.points[column(id)];
    return {
      teams: [...new Set([champion.id, highest.id])].map((id) => team(season, id)),
      champion: rating(champion.id),
      highest: rating(highest.id),
      playoffs: mean(playoffs.map(({ id }) => rating(id))),
      missed: mean(SEASON_TEAMS.filter((other) => !playoffs.includes(other)).map(({ id }) => rating(id))),
    };
  });
  const average = (key: keyof PastTeams["averages"]) => thousandths(mean(groups.map((group) => group[key])));

  return {
    seasons: SEASONS,
    teams: [...FAMOUS.map(([season, teamId]) => team(season, teamId)), ...groups.flatMap((group) => group.teams)],
    averages: { highest: average("highest"), champion: average("champion"), playoffs: average("playoffs"), missed: average("missed") },
    pairGap: Math.round((ELO_PER_POINT * mean([...seasons.values()].map(({ before }) => before.pairSd))) / 10) * 10,
  };
}

/** The data file's text. */
export function pastTeamsSource(data: PastTeams): string {
  const label = ({ season, teamId }: PastTeam) => `${season - 1}-${String(season).slice(2)} ${SEASON_TEAMS[column(teamId)].shortName}`;
  return [
    "// Generated by scripts/elo/build-past-teams.ts from 548's stored results (pnpm elo:past-teams).",
    "// Do not edit by hand.",
    "",
    'import type { PastTeams } from "@/lib/elo/past-teams";',
    "",
    "export const PAST_TEAMS: PastTeams = {",
    `  seasons: { first: ${data.seasons.first}, last: ${data.seasons.last} },`,
    "  teams: [",
    ...data.teams.flatMap((team) => [`    // ${label(team)}`, `    ${literal(team)},`]),
    "  ],",
    `  averages: ${literal(data.averages)},`,
    `  pairGap: ${data.pairGap},`,
    "};",
    "",
  ].join("\n");
}

/** A plain object as TypeScript source on one line, in this repository's style. */
function literal(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  return `{ ${Object.entries(value).map(([key, entry]) => `${key}: ${literal(entry)}`).join(", ")} }`;
}
