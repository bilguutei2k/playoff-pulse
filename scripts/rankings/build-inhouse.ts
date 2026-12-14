// Writes data/rankings/2026-12/inhouse.json: the Top 20's in-house dataset (criteria v1) for
// every player who has played in 2026-27 or is listed injured on a current roster, with his
// regular-season and playoff lines of 2023-24 to today, the 548 score's numbers, on/off from
// stints, team context and credit share, availability and absences, playoff series, weighted
// minutes, the reference-pool flag and his current injury status. Play-in games are never
// counted. Deterministic: same inputs, same bytes.
//
// Inputs (read-only):
// - regular seasons 2023-24 to 2025-26: the 548 score's built games (full box lines and
//   stints) under /Users/bilguutei/dev/548-score/data/historical/raw/score/games/, loaded as
//   the score loads them (`loadSeasons`); every season 2010-11 to 2025-26 for the end of
//   2025-26 book value;
// - playoffs 2023-24 to 2025-26 and the did-not-play lists of 2024-25 and 2025-26: the
//   scratch folder written by fetch-playoff-summaries.ts and build-history-extras.ts;
// - the live season: a copy of the live-data branch's data/live/ (git show / git archive) in
//   the scratch folder: stored player days, stint days, the games file, the published player
//   index and team injury lists;
// - data/season/games/ (kinds, rounds, neutral sites), data/score/prior-2026.json,
//   data/score/delta-2026.json, data/rankings/2026-12/criteria.json.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-inhouse.ts [scratchDirectory]

import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { combinePieces, playerValuesOnDate } from "../../src/lib/score/book";
import { buildSeasonTotals, seasonPieceRatings, teamGames } from "../../src/lib/score/box-model";
import { readScorePrior, scoreGamesFromDays, type PriorPiece } from "../../src/lib/score/live";
import { readCarriedDelta } from "../../src/lib/score/live-on-court";
import { readStint, type StintDay } from "../../src/lib/score/live-stints";
import { SCORE_BOOK, SCORE_COEFFICIENTS, SCORE_LIVE_SEASON } from "../../src/lib/score/params";
import type { ScoreGame } from "../../src/lib/score/types";
import type { PlayerGamesDay, PlayerIndexFile } from "../../src/lib/season/player-stats";
import type { SeasonGame } from "../../src/lib/season/types";
import { readCriteria } from "../../src/lib/rankings/criteria";
import {
  absences,
  addStintsOnOff,
  addToTotals,
  adjustedGameNet,
  creditShares,
  teamCentred,
  deriveSeries,
  emptyOnOff,
  emptyTotals,
  minutesRanks,
  per100,
  trueShooting,
  type OnOffSums,
} from "../../src/lib/rankings/inhouse";
import { normalizeName } from "../../src/lib/rankings/names";
import { referencePool, weightedMinutes } from "../../src/lib/rankings/pool";
import type {
  InhouseDataset,
  InhousePlayer,
  InjuryStatus,
  LeagueSeason,
  OnOff,
  Phase,
  SeasonAvailability,
  SeasonLine,
  Series,
  TeamSeason,
  Totals,
} from "../../src/lib/rankings/types";
import { loadSeasons } from "../score/score-data";

const root = process.cwd();
const scratch = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/out";
const LIVE = path.join(scratch, "live", "data", "live");
const RAW_GAMES = "/Users/bilguutei/dev/548-score/data/historical/raw/score/games";
const MONTH = "2026-12";
const OUTPUT = path.join(root, "data", "rankings", MONTH, "inhouse.json");
const SEASONS = [2024, 2025, 2026, 2027] as const;
const PAST = [2024, 2025, 2026] as const;
const LIVE_SEASON = SCORE_LIVE_SEASON;
const LIVE_LABEL = "2026-27";
const AVAILABILITY_SEASONS = [2025, 2026, 2027] as const;
const PHASES: readonly Phase[] = ["regular", "playoff"];

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;
const readGzip = <T>(file: string): T => JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf-8")) as T;
const byId = (a: string, b: string) => (a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0);

const criteria = readCriteria(readJson(path.join(root, "data", "rankings", MONTH, "criteria.json")));

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------

const rawLoader = (season: number): ScoreGame[] => {
  const file = path.join(RAW_GAMES, `${season}.json.gz`);
  return fs.existsSync(file) ? readGzip<ScoreGame[]>(file) : [];
};

/** Game ID → schedule row, every season used. */
const schedule = new Map<string, SeasonGame>();
for (const season of PAST) for (const game of readJson<SeasonGame[]>(path.join(root, "data", "season", "games", `${season}.json`))) schedule.set(game.id, game);
for (const game of readJson<SeasonGame[]>(path.join(LIVE, "games", `${LIVE_SEASON}.json`))) schedule.set(game.id, game);

const dayFiles = (folder: string) =>
  fs
    .readdirSync(folder)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .sort();
const days = dayFiles(path.join(LIVE, "players", LIVE_LABEL)).map((name) => readJson<PlayerGamesDay>(path.join(LIVE, "players", LIVE_LABEL, name)));
const stintDays = dayFiles(path.join(LIVE, "stints", LIVE_LABEL)).map((name) => readJson<StintDay>(path.join(LIVE, "stints", LIVE_LABEL, name)));
const index = readJson<PlayerIndexFile>(path.join(LIVE, "site", LIVE_LABEL, "players", "index.json"));
const injuries = readJson<{ teams: Array<{ teamId: string; report: { at: string } | null; rows: Array<{ athleteId: string | null; name: string; source: string; status: string | null; reason: string | null; gamesMissed: number }> }> }>(
  path.join(LIVE, "site", LIVE_LABEL, "team-injuries.json"),
);

// Team records today: final regular-season games of the live season.
const teamRecords: Record<string, { wins: number; losses: number }> = {};
for (const game of schedule.values()) {
  if (game.season !== LIVE_SEASON || game.kind !== "regular" || game.status !== "final" || game.homeScore === null || game.awayScore === null) continue;
  const homeWon = game.homeScore > game.awayScore;
  for (const [teamId, won] of [
    [game.homeId, homeWon],
    [game.awayId, !homeWon],
  ] as const) {
    const record = (teamRecords[teamId] ??= { wins: 0, losses: 0 });
    if (won) record.wins += 1;
    else record.losses += 1;
  }
}

// Live season: every stored game (the score's own input), and its regular-season games with stints.
const liveStored = scoreGamesFromDays(days, LIVE_SEASON);
const liveStints = new Map<string, ReturnType<typeof readStint>[]>();
for (const day of stintDays) {
  for (const game of Object.values(day.games)) {
    if (game.kind === "regular" && game.stints !== null && game.audit.rejected === null) liveStints.set(game.gameId, game.stints.map(readStint));
  }
}
const kindOf = (gameId: string) => schedule.get(gameId)?.kind ?? null;
const liveRegular = liveStored.filter((game) => kindOf(game.gameId) === "regular").map((game) => ({ ...game, stints: liveStints.get(game.gameId) ?? null }));
const liveOther = liveStored.filter((game) => kindOf(game.gameId) !== "regular").map((game) => game.gameId);

const regular = new Map<number, ScoreGame[]>();
for (const season of PAST) regular.set(season, loadSeasons([season], rawLoader));
regular.set(LIVE_SEASON, liveRegular);
const playoffs = new Map<number, ScoreGame[]>();
for (const season of PAST) playoffs.set(season, readGzip<ScoreGame[]>(path.join(scratch, "playoff-games", `${season}.json.gz`)));
playoffs.set(LIVE_SEASON, []);

// Did-not-play rows: gameId → teamId → [athleteId, reason][].
const didNotPlay = new Map<number, Record<string, Record<string, Array<[string, string | null]>>>>();
for (const season of [2025, 2026]) didNotPlay.set(season, readJson<{ games: Record<string, Record<string, Array<[string, string | null]>>> }>(path.join(scratch, "rosters", `${season}.json`)).games);
const liveDnp: Record<string, Record<string, Array<[string, string | null]>>> = {};
for (const day of days) {
  for (const game of Object.values(day.games)) {
    liveDnp[game.gameId] = Object.fromEntries(Object.entries(game.teams).map(([teamId, side]) => [teamId, side.didNotPlay.map((row): [string, string | null] => [row[0], row[1]])]));
  }
}
didNotPlay.set(LIVE_SEASON, liveDnp);

// Names and positions: the index first, then the day files, then any box line.
const names = new Map<string, { name: string; position: string | null }>();
const noteName = (athleteId: string, name: string, position: string | null) => {
  if (!names.has(athleteId)) names.set(athleteId, { name, position });
};
for (const player of index.players) noteName(player.athleteId, player.name, player.position);
for (const day of [...days].reverse()) for (const [athleteId, athlete] of Object.entries(day.athletes)) noteName(athleteId, athlete.name, athlete.position);
for (const season of [...SEASONS].reverse()) {
  for (const game of [...(regular.get(season) ?? []), ...(playoffs.get(season) ?? [])]) {
    for (const lines of Object.values(game.box)) for (const line of lines) noteName(line.athleteId, line.name, line.position);
  }
}

// ---------------------------------------------------------------------------
// League context
// ---------------------------------------------------------------------------

const league = new Map<number, LeagueSeason>();
for (const season of SEASONS) {
  const games = regular.get(season) ?? [];
  const team = new Map<string, { points: number; allowed: number; possessions: number }>();
  let edgeSum = 0;
  let edgeGames = 0;
  for (const game of games) {
    const [home, away] = teamGames(game);
    for (const side of [home, away]) {
      const entry = team.get(side.teamId) ?? { points: 0, allowed: 0, possessions: 0 };
      entry.points += side.points;
      entry.allowed += side.opponentPoints;
      entry.possessions += side.possessions;
      team.set(side.teamId, entry);
    }
    if (!schedule.get(game.gameId)?.neutral && home.possessions > 0) {
      edgeSum += (100 * (game.homeScore - game.awayScore)) / home.possessions;
      edgeGames += 1;
    }
  }
  const ts: LeagueSeason["ts"] = {};
  const counts: LeagueSeason["games"] = {};
  for (const phase of PHASES) {
    const list = phase === "regular" ? games : (playoffs.get(season) ?? []);
    let points = 0;
    let fga = 0;
    let fta = 0;
    for (const game of list) {
      for (const lines of Object.values(game.box)) {
        for (const line of lines) {
          points += line.points;
          fga += line.fieldGoalsAttempted;
          fta += line.freeThrowsAttempted;
        }
      }
    }
    const value = trueShooting(points, fga, fta);
    if (value !== null) ts[phase] = round(value, 5);
    counts[phase] = list.length;
  }
  league.set(season, {
    ts,
    homeEdge: round(edgeGames > 0 ? edgeSum / edgeGames : 0, 4),
    teamNet: Object.fromEntries(
      [...team]
        .sort((a, b) => byId(a[0], b[0]))
        .map(([teamId, entry]) => [teamId, round(per100(entry.points, entry.allowed, entry.possessions) ?? 0, 4)]),
    ),
    games: counts,
  });
}

// ---------------------------------------------------------------------------
// One pass over every game
// ---------------------------------------------------------------------------

type LineSums = {
  teamIds: string[];
  games: number;
  starts: number;
  minutes: number;
  possessions: number;
  stintGames: number;
  estimateGames: number;
  totals: Totals;
};
type TeamSums = { gamesPlayed: number; minutes: number; adjusted: number };

const lineSums = new Map<string, LineSums>(); // athlete|season|phase
const onOffSums = new Map<string, OnOffSums & { games: number }>(); // athlete|season|phase
const teamSums = new Map<string, Map<string, TeamSums>>(); // season|phase|team → athlete → sums
const teamGameCounts = new Map<string, number>(); // season|phase|team
const seriesMinutes = new Map<string, number>(); // athlete|gameId
const lastRegularTeam = new Map<string, { etDate: string; teamId: string }>(); // athlete|season

for (const season of SEASONS) {
  const context = league.get(season) as LeagueSeason;
  for (const phase of PHASES) {
    const games = phase === "regular" ? (regular.get(season) ?? []) : (playoffs.get(season) ?? []);
    for (const game of games) {
      const sides = teamGames(game);
      const venue = schedule.get(game.gameId)?.neutral ? "neutral" : null;
      for (const [i, side] of sides.entries()) {
        const sideName: "home" | "away" = i === 0 ? "home" : "away";
        const teamKey = `${season}|${phase}|${side.teamId}`;
        teamGameCounts.set(teamKey, (teamGameCounts.get(teamKey) ?? 0) + 1);
        const opponentNet = context.teamNet[side.opponentId];
        const adjusted =
          side.possessions > 0 && opponentNet !== undefined
            ? adjustedGameNet({
                points: side.points,
                opponentPoints: side.opponentPoints,
                possessions: side.possessions,
                opponentNet,
                venue: venue ?? sideName,
                homeEdge: context.homeEdge,
              })
            : null;
        if (adjusted === null) throw new Error(`game ${game.gameId}: no possessions or no opponent net for ${side.opponentId}`);
        const lines = (game.box[side.teamId] ?? []).filter((line) => line.minutes > 0);
        const played = lines.map((line) => line.athleteId);
        const gameOnOff = new Map<string, OnOffSums>();
        if (game.stints) addStintsOnOff(game.stints, sideName, played, gameOnOff);
        const estimate = new Map(side.lines.map((line) => [line.athleteId, line.possessions]));
        const team = teamSums.get(teamKey) ?? new Map<string, TeamSums>();
        for (const line of lines) {
          const key = `${line.athleteId}|${season}|${phase}`;
          const sums = lineSums.get(key) ?? { teamIds: [], games: 0, starts: 0, minutes: 0, possessions: 0, stintGames: 0, estimateGames: 0, totals: emptyTotals() };
          if (!sums.teamIds.includes(side.teamId)) sums.teamIds.push(side.teamId);
          sums.games += 1;
          if (line.starter) sums.starts += 1;
          sums.minutes += line.minutes;
          const fromStints = gameOnOff.get(line.athleteId);
          if (fromStints) {
            sums.possessions += fromStints.onPossessions;
            sums.stintGames += 1;
            const total = onOffSums.get(key) ?? { ...emptyOnOff(), games: 0 };
            total.games += 1;
            for (const field of ["onPossessions", "onFor", "onAgainst", "offPossessions", "offFor", "offAgainst"] as const) total[field] += fromStints[field];
            onOffSums.set(key, total);
          } else {
            sums.possessions += estimate.get(line.athleteId) ?? 0;
            sums.estimateGames += 1;
          }
          addToTotals(sums.totals, line);
          lineSums.set(key, sums);
          const entry = team.get(line.athleteId) ?? { gamesPlayed: 0, minutes: 0, adjusted: 0 };
          entry.gamesPlayed += 1;
          entry.minutes += line.minutes;
          entry.adjusted += adjusted;
          team.set(line.athleteId, entry);
          if (phase === "playoff") seriesMinutes.set(`${line.athleteId}|${game.gameId}`, line.minutes);
          if (phase === "regular") {
            const last = lastRegularTeam.get(`${line.athleteId}|${season}`);
            if (!last || game.etDate >= last.etDate) lastRegularTeam.set(`${line.athleteId}|${season}`, { etDate: game.etDate, teamId: side.teamId });
          }
        }
        teamSums.set(teamKey, team);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// The 548 score's pieces and values
// ---------------------------------------------------------------------------

const prior = readScorePrior(readJson(path.join(root, "data", "score", "prior-2026.json")), LIVE_SEASON);
const carried = readCarriedDelta(readJson(path.join(root, "data", "score", "delta-2026.json")), LIVE_SEASON);
const currentPieces = new Map<string, PriorPiece[]>();
for (const piece of seasonPieceRatings(buildSeasonTotals(liveStored, LIVE_SEASON), SCORE_COEFFICIENTS)) {
  const list = currentPieces.get(piece.athleteId) ?? [];
  list.push({ season: piece.season, teamId: piece.teamId, possessions: piece.possessions, minutes: piece.minutes, rating: piece.rating });
  currentPieces.set(piece.athleteId, list);
}
const piecesOf = (athleteId: string): PriorPiece[] => [...(prior.get(athleteId) ?? []), ...(currentPieces.get(athleteId) ?? [])];
const seasonRating = (athleteId: string, season: number): number | null => {
  const pieces = piecesOf(athleteId).filter((piece) => piece.season === season && piece.possessions > 0);
  const weight = pieces.reduce((sum, piece) => sum + piece.possessions, 0);
  return weight > 0 ? pieces.reduce((sum, piece) => sum + piece.rating * piece.possessions, 0) / weight : null;
};
const pieceRating = (athleteId: string, season: number, teamId: string): number | null =>
  piecesOf(athleteId).find((piece) => piece.season === season && piece.teamId === teamId)?.rating ?? null;

// End of 2025-26: the book over every built season to 2025-26 (stints dropped: the box value needs none).
console.log("[inhouse] end of 2025-26 book value over 2010-11 to 2025-26 ...");
const history: ScoreGame[] = loadSeasons(
  Array.from({ length: 16 }, (_, i) => 2011 + i),
  (season) => rawLoader(season).map((game) => ({ ...game, stints: null })),
);
const end2026 = playerValuesOnDate(history, 2026, null, SCORE_COEFFICIENTS, SCORE_BOOK);
history.length = 0;

// ---------------------------------------------------------------------------
// Credit shares and minutes ranks per team-season phase
// ---------------------------------------------------------------------------

// Basketball Reference per-team rows and IDs (scripts/rankings/build-outside.ts).
const OUTSIDE = path.join(root, "data", "rankings", MONTH, "outside");
const outsideIds = readJson<{ players: Record<string, { bbrefId: string | null; nbaId: string | null }> }>(path.join(OUTSIDE, "ids.json")).players;
const bbrefTeams = readJson<Record<string, Record<string, Array<[string, string, number, number | null, number]>>>>(path.join(OUTSIDE, "teams.json"));
const bbrefToAthlete = new Map<string, string>();
for (const [athleteId, value] of Object.entries(outsideIds)) if (value.bbrefId) bbrefToAthlete.set(value.bbrefId, athleteId);

/** season|team → normalised name → athlete IDs who played for that team that season (either phase). */
const rosterNames = new Map<string, Map<string, Set<string>>>();
for (const [teamKey, team] of teamSums) {
  const [season, , teamId] = teamKey.split("|");
  const key = `${season}|${teamId}`;
  const byName = rosterNames.get(key) ?? new Map<string, Set<string>>();
  for (const athleteId of team.keys()) {
    const name = normalizeName(names.get(athleteId)?.name);
    if (!byName.has(name)) byName.set(name, new Set());
    byName.get(name)?.add(athleteId);
  }
  rosterNames.set(key, byName);
}
const nameMatches: Record<string, number> = { byId: 0, byName: 0, unmatched: 0 };
const unmatchedRows: string[] = [];
/** The ESPN athlete of a bbref team row: his bbref ID in the crosswalk, else one same-name player of that team-season. */
function espnForRow(bbrefId: string, name: string, season: number, teamId: string): string | null {
  const viaId = bbrefToAthlete.get(bbrefId);
  if (viaId) {
    nameMatches.byId += 1;
    return viaId;
  }
  const candidates = rosterNames.get(`${season}|${teamId}`)?.get(normalizeName(name));
  if (candidates && candidates.size === 1) {
    nameMatches.byName += 1;
    return [...candidates][0];
  }
  nameMatches.unmatched += 1;
  unmatchedRows.push(`${season} ${teamId} ${name}`);
  return null;
}

type TeamEntry = {
  gamesPlayed: number;
  minutes: number;
  adjustedNet: number | null;
  rating548: number | null;
  bpm: number | null;
  share548: number | null;
  shareBpm: number | null;
  share548Centred: number | null;
  shareBpmCentred: number | null;
  minutesRank: number;
  minutesSource: "in-house" | "bbref";
};
const teamEntries = new Map<string, Map<string, TeamEntry>>(); // season|phase|team → athlete → entry
const { creditTopN: TOP_N, creditOffset: OFFSET } = criteria.winning.teamSuccess;
const teamKeys = new Set<string>([...teamSums.keys()]);
for (const season of PAST) for (const teamId of Object.keys(bbrefTeams[`${season}|playoff`] ?? {})) teamKeys.add(`${season}|playoff|${teamId}`);
for (const teamKey of [...teamKeys].sort()) {
  const [seasonText, phase, teamId] = teamKey.split("|");
  const season = Number(seasonText);
  const inhouse = teamSums.get(teamKey) ?? new Map<string, TeamSums>();
  const rows = bbrefTeams[`${season}|${phase}`]?.[teamId] ?? [];
  const entries = new Map<string, TeamEntry>();
  if (phase === "regular") {
    const players = [...inhouse].map(([athleteId, sums]) => ({ athleteId, minutes: sums.minutes, rating: pieceRating(athleteId, season, teamId) }));
    const shares548 = creditShares(players, TOP_N, OFFSET);
    const bpmInputs = rows.map(([bbrefId, , minutes, bpm]) => ({ athleteId: bbrefId, minutes, rating: bpm }));
    const sharesBpm = creditShares(bpmInputs, TOP_N, OFFSET);
    const shares548Centred = creditShares(teamCentred(players), TOP_N, OFFSET);
    const sharesBpmCentred = creditShares(teamCentred(bpmInputs), TOP_N, OFFSET);
    const ranksByMinutes = minutesRanks(players);
    const rowOf = new Map<string, [string, string, number, number | null, number]>();
    for (const row of rows) {
      const athleteId = bbrefToAthlete.get(row[0]) ?? null;
      if (athleteId && inhouse.has(athleteId)) rowOf.set(athleteId, row);
    }
    for (const row of rows) {
      if ([...rowOf.values()].includes(row)) continue;
      const candidates = [...inhouse.keys()].filter((athleteId) => !rowOf.has(athleteId) && normalizeName(names.get(athleteId)?.name) === normalizeName(row[1]));
      if (candidates.length === 1) rowOf.set(candidates[0], row);
    }
    for (const player of players) {
      const sums = inhouse.get(player.athleteId) as TeamSums;
      const row = rowOf.get(player.athleteId);
      entries.set(player.athleteId, {
        gamesPlayed: sums.gamesPlayed,
        minutes: sums.minutes,
        adjustedNet: sums.adjusted / sums.gamesPlayed,
        rating548: player.rating,
        bpm: row?.[3] ?? null,
        share548: shares548.get(player.athleteId) ?? null,
        shareBpm: row ? (sharesBpm.get(row[0]) ?? null) : null,
        share548Centred: shares548Centred.get(player.athleteId) ?? null,
        shareBpmCentred: row ? (sharesBpmCentred.get(row[0]) ?? null) : null,
        minutesRank: ranksByMinutes.get(player.athleteId) ?? 0,
        minutesSource: "in-house",
      });
    }
  } else if (rows.length > 0) {
    // Playoffs 2023-24 to 2025-26: minutes, games and BPM from Basketball Reference (complete).
    const mapped = rows.map(([bbrefId, name, minutes, bpm, games]) => ({ bbrefId, athleteId: espnForRow(bbrefId, name, season, teamId), minutes, bpm, games }));
    const inputs548 = mapped.map((row) => ({ athleteId: row.athleteId ?? `bbref:${row.bbrefId}`, minutes: row.minutes, rating: row.athleteId ? seasonRating(row.athleteId, season) : null }));
    const inputsBpm = mapped.map((row) => ({ athleteId: row.bbrefId, minutes: row.minutes, rating: row.bpm }));
    const shares548 = creditShares(inputs548, TOP_N, OFFSET);
    const sharesBpm = creditShares(inputsBpm, TOP_N, OFFSET);
    const shares548Centred = creditShares(teamCentred(inputs548), TOP_N, OFFSET);
    const sharesBpmCentred = creditShares(teamCentred(inputsBpm), TOP_N, OFFSET);
    const ranksByMinutes = minutesRanks(mapped.map((row) => ({ athleteId: row.bbrefId, minutes: row.minutes })));
    for (const row of mapped) {
      if (!row.athleteId || row.minutes <= 0) continue;
      const sums = inhouse.get(row.athleteId);
      entries.set(row.athleteId, {
        gamesPlayed: row.games,
        minutes: row.minutes,
        adjustedNet: sums ? sums.adjusted / sums.gamesPlayed : null,
        rating548: seasonRating(row.athleteId, season),
        bpm: row.bpm,
        share548: shares548.get(row.athleteId) ?? null,
        shareBpm: sharesBpm.get(row.bbrefId) ?? null,
        share548Centred: shares548Centred.get(row.athleteId) ?? null,
        shareBpmCentred: sharesBpmCentred.get(row.bbrefId) ?? null,
        minutesRank: ranksByMinutes.get(row.bbrefId) ?? 0,
        minutesSource: "bbref",
      });
    }
  } else {
    const players = [...inhouse].map(([athleteId, sums]) => ({ athleteId, minutes: sums.minutes, rating: seasonRating(athleteId, season) }));
    const shares548 = creditShares(players, TOP_N, OFFSET);
    const shares548Centred = creditShares(teamCentred(players), TOP_N, OFFSET);
    const ranksByMinutes = minutesRanks(players);
    for (const player of players) {
      const sums = inhouse.get(player.athleteId) as TeamSums;
      entries.set(player.athleteId, {
        gamesPlayed: sums.gamesPlayed,
        minutes: sums.minutes,
        adjustedNet: sums.adjusted / sums.gamesPlayed,
        rating548: player.rating,
        bpm: null,
        share548: shares548.get(player.athleteId) ?? null,
        shareBpm: null,
        share548Centred: shares548Centred.get(player.athleteId) ?? null,
        shareBpmCentred: null,
        minutesRank: ranksByMinutes.get(player.athleteId) ?? 0,
        minutesSource: "in-house",
      });
    }
  }
  teamEntries.set(teamKey, entries);
}
console.log(`[inhouse] bbref playoff rows to ESPN ids: ${nameMatches.byId} by crosswalk id, ${nameMatches.byName} by name within the team-season, ${nameMatches.unmatched} unmatched${unmatchedRows.length ? ` (${unmatchedRows.join("; ")})` : ""}`);

// ---------------------------------------------------------------------------
// Availability (regular season, 2024-25 to today)
// ---------------------------------------------------------------------------

type Listing = { gameId: string; etDate: string; teamId: string; played: boolean };
const teamSchedules = new Map<string, Array<{ gameId: string; etDate: string }>>(); // season|team
const listings = new Map<string, Listing[]>(); // athlete|season
for (const season of AVAILABILITY_SEASONS) {
  const rows = didNotPlay.get(season) ?? {};
  for (const game of regular.get(season) ?? []) {
    for (const teamId of [game.homeId, game.awayId]) {
      const key = `${season}|${teamId}`;
      const list = teamSchedules.get(key) ?? [];
      list.push({ gameId: game.gameId, etDate: game.etDate });
      teamSchedules.set(key, list);
      const seen = new Set<string>();
      for (const line of game.box[teamId] ?? []) {
        seen.add(line.athleteId);
        const own = listings.get(`${line.athleteId}|${season}`) ?? [];
        own.push({ gameId: game.gameId, etDate: game.etDate, teamId, played: line.minutes > 0 });
        listings.set(`${line.athleteId}|${season}`, own);
      }
      for (const [athleteId] of rows[game.gameId]?.[teamId] ?? []) {
        if (seen.has(athleteId)) continue;
        const own = listings.get(`${athleteId}|${season}`) ?? [];
        own.push({ gameId: game.gameId, etDate: game.etDate, teamId, played: false });
        listings.set(`${athleteId}|${season}`, own);
      }
    }
  }
}
for (const list of teamSchedules.values()) list.sort((a, b) => (a.etDate < b.etDate ? -1 : a.etDate > b.etDate ? 1 : a.gameId < b.gameId ? -1 : 1));
for (const list of listings.values()) list.sort((a, b) => (a.etDate < b.etDate ? -1 : a.etDate > b.etDate ? 1 : 0));

/** His team at the start and end of a season's listings (2023-24 from played games only). */
const firstTeam = (athleteId: string, season: number): string | null => listings.get(`${athleteId}|${season}`)?.[0]?.teamId ?? null;
const lastTeam = (athleteId: string, season: number): string | null =>
  listings.get(`${athleteId}|${season}`)?.at(-1)?.teamId ?? lastRegularTeam.get(`${athleteId}|${season}`)?.teamId ?? null;

function seasonAvailability(athleteId: string, season: number, currentTeam: string): SeasonAvailability | null {
  const own = listings.get(`${athleteId}|${season}`);
  if (!own || own.length === 0) return null;
  const teams = [...new Set(own.map((row) => row.teamId))];
  const played = new Set(own.filter((row) => row.played).map((row) => row.gameId));
  const timeline: Array<{ etDate: string; gameId: string; played: boolean }> = [];
  for (const [t, teamId] of teams.entries()) {
    const scheduleRows = teamSchedules.get(`${season}|${teamId}`) ?? [];
    const mine = own.filter((row) => row.teamId === teamId);
    let from = scheduleRows.findIndex((row) => row.gameId === mine[0].gameId);
    let to = scheduleRows.findIndex((row) => row.gameId === (mine.at(-1) as Listing).gameId);
    // Before his first listing: missed when he ended last season on this team (first team only).
    if (t === 0 && lastTeam(athleteId, season - 1) === teamId) from = 0;
    // After his last listing: missed when he is on this team next season (or today, this season).
    const next = season === LIVE_SEASON ? currentTeam : firstTeam(athleteId, season + 1);
    if (t === teams.length - 1 && next === teamId) to = scheduleRows.length - 1;
    for (const row of scheduleRows.slice(from, to + 1)) timeline.push({ etDate: row.etDate, gameId: row.gameId, played: played.has(row.gameId) });
  }
  timeline.sort((a, b) => (a.etDate < b.etDate ? -1 : a.etDate > b.etDate ? 1 : 0));
  return { teamGames: timeline.length, gamesPlayed: timeline.filter((row) => row.played).length, absences: absences(timeline) };
}

// ---------------------------------------------------------------------------
// Playoff series
// ---------------------------------------------------------------------------

const seriesBySeason = new Map<number, ReturnType<typeof deriveSeries>>();
for (const season of PAST) {
  const games = [...schedule.values()]
    .filter((game) => game.season === season && game.kind === "playoff" && game.status === "final" && game.homeScore !== null && game.awayScore !== null)
    .map((game) => ({ id: game.id, etDate: game.etDate, round: String(game.round), homeId: game.homeId, awayId: game.awayId, homeScore: game.homeScore as number, awayScore: game.awayScore as number }));
  seriesBySeason.set(season, deriveSeries(games));
}

// Cross-check against Basketball Reference's series results (outside/series.json).
const builtPlayoffIds = new Set(PAST.flatMap((season) => (playoffs.get(season) ?? []).map((game) => game.gameId)));
const bbrefSeries = readJson<Record<string, Array<{ round: string; winnerId: string; loserId: string; winnerWins: number; loserWins: number }>>>(path.join(OUTSIDE, "series.json"));
const seriesDisagreements: string[] = [];
for (const season of PAST) {
  const ours = seriesBySeason.get(season) ?? [];
  const theirs = bbrefSeries[season] ?? [];
  if (ours.length !== theirs.length) seriesDisagreements.push(`${season}: ${ours.length} series in-house, ${theirs.length} at bbref`);
  for (const row of theirs) {
    const match = ours.find((entry) => entry.teams.includes(row.winnerId) && entry.teams.includes(row.loserId));
    if (!match) seriesDisagreements.push(`${season}: bbref ${row.winnerId} over ${row.loserId} not found in-house`);
    else if (match.winner !== row.winnerId || match.wins[row.winnerId] !== row.winnerWins || match.wins[row.loserId] !== row.loserWins) {
      seriesDisagreements.push(`${season} ${match.round}: in-house ${JSON.stringify(match.wins)}, bbref ${row.winnerId} ${row.winnerWins}-${row.loserWins}`);
    }
  }
}
console.log(`[inhouse] playoff series vs bbref: ${seriesDisagreements.length ? seriesDisagreements.join("; ") : "all agree"}`);
const schedulePlayoffGames = (season: number, teamId: string) =>
  [...schedule.values()].filter((game) => game.season === season && game.kind === "playoff" && game.status === "final" && (game.homeId === teamId || game.awayId === teamId)).length;

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

const injuryById = new Map<string, InjuryStatus>();
for (const team of injuries.teams) {
  for (const row of team.rows) {
    if (row.athleteId && !injuryById.has(row.athleteId)) {
      injuryById.set(row.athleteId, {
        teamId: team.teamId,
        status: row.status,
        reason: row.reason,
        source: row.source,
        reportAt: row.source === "report" ? (team.report?.at ?? null) : null,
        gamesMissed: row.gamesMissed,
      });
    }
  }
}
const indexById = new Map(index.players.map((player) => [player.athleteId, player]));
const athleteIds = [...new Set([...index.players.map((player) => player.athleteId), ...injuryById.keys()])].sort(byId);

function seasonLine(sums: LineSums, leagueTs: number | undefined): SeasonLine {
  const t = sums.totals;
  const ts = trueShooting(t.points, t.fieldGoalsAttempted, t.freeThrowsAttempted);
  const rate = (value: number, per: number, digits: number) => (per > 0 ? round(value / per, digits) : 0);
  const per75 = (value: number) => (sums.possessions > 0 ? round((75 * value) / sums.possessions, 3) : 0);
  return {
    teamIds: sums.teamIds,
    games: sums.games,
    starts: sums.starts,
    minutes: round(sums.minutes, 1),
    possessions: round(sums.possessions, 1),
    possessionGames: { stints: sums.stintGames, estimate: sums.estimateGames },
    totals: t,
    perGame: {
      minutes: rate(sums.minutes, sums.games, 2),
      points: rate(t.points, sums.games, 2),
      rebounds: rate(t.rebounds, sums.games, 2),
      assists: rate(t.assists, sums.games, 2),
      steals: rate(t.steals, sums.games, 2),
      blocks: rate(t.blocks, sums.games, 2),
      turnovers: rate(t.turnovers, sums.games, 2),
    },
    per75: {
      points: per75(t.points),
      rebounds: per75(t.rebounds),
      assists: per75(t.assists),
      steals: per75(t.steals),
      blocks: per75(t.blocks),
      turnovers: per75(t.turnovers),
    },
    ts: ts === null ? null : round(ts, 4),
    rts: ts === null || !leagueTs ? null : round(ts / leagueTs, 4),
  };
}

const players: InhousePlayer[] = [];
for (const athleteId of athleteIds) {
  const listed = indexById.get(athleteId);
  const injury = injuryById.get(athleteId) ?? null;
  const teamId = listed?.teamId ?? (injury as InjuryStatus).teamId;
  const missing: Record<string, string> = {};
  const seasons: InhousePlayer["seasons"] = {};
  const onOff: InhousePlayer["onOff"] = {};
  for (const season of SEASONS) {
    for (const phase of PHASES) {
      const key = `${athleteId}|${season}|${phase}`;
      const sums = lineSums.get(key);
      if (sums) (seasons[season] ??= {})[phase] = seasonLine(sums, league.get(season)?.ts[phase]);
      const stint = onOffSums.get(key);
      if (stint && stint.onPossessions > 0) {
        const entry: OnOff = {
          games: stint.games,
          onPossessions: round(stint.onPossessions, 1),
          onNet: round(per100(stint.onFor, stint.onAgainst, stint.onPossessions) as number, 3),
          offPossessions: round(stint.offPossessions, 1),
          offNet: stint.offPossessions > 0 ? round(per100(stint.offFor, stint.offAgainst, stint.offPossessions) as number, 3) : null,
        };
        (onOff[season] ??= {})[phase] = entry;
      }
    }
  }

  const teamSeasons: TeamSeason[] = [];
  for (const [teamKey, team] of teamEntries) {
    const entry = team.get(athleteId);
    if (!entry) continue;
    const [seasonText, phase, teamIdOfRow] = teamKey.split("|");
    teamSeasons.push({
      season: Number(seasonText),
      phase: phase as Phase,
      teamId: teamIdOfRow,
      teamGames: phase === "playoff" ? schedulePlayoffGames(Number(seasonText), teamIdOfRow) : (teamGameCounts.get(teamKey) ?? 0),
      gamesPlayed: entry.gamesPlayed,
      minutes: round(entry.minutes, 1),
      minutesSource: entry.minutesSource,
      adjustedNet: entry.adjustedNet === null ? null : round(entry.adjustedNet, 3),
      rating548: entry.rating548 === null ? null : round(entry.rating548, 4),
      bpm: entry.bpm,
      creditShare548: entry.share548 === null ? null : round(entry.share548, 4),
      creditShareBpm: entry.shareBpm === null ? null : round(entry.shareBpm, 4),
      creditShare548Centred: entry.share548Centred === null ? null : round(entry.share548Centred, 4),
      creditShareBpmCentred: entry.shareBpmCentred === null ? null : round(entry.shareBpmCentred, 4),
      minutesRank: entry.minutesRank,
    });
  }
  teamSeasons.sort((a, b) => a.season - b.season || (a.phase < b.phase ? 1 : a.phase > b.phase ? -1 : 0) || byId(a.teamId, b.teamId));

  const availability: InhousePlayer["availability"] = {};
  for (const season of AVAILABILITY_SEASONS) {
    const value = seasonAvailability(athleteId, season, teamId);
    if (value) availability[season] = value;
  }

  const series: Series[] = [];
  for (const season of PAST) {
    const teams = new Set<string>();
    const last = lastRegularTeam.get(`${athleteId}|${season}`);
    if (last) teams.add(last.teamId);
    for (const ts of teamSeasons) if (ts.season === season && ts.phase === "playoff") teams.add(ts.teamId);
    for (const team of [...teams].sort(byId)) {
      const run = teamEntries.get(`${season}|playoff|${team}`)?.get(athleteId) ?? null;
      const inhouseGames = teamSums.get(`${season}|playoff|${team}`)?.get(athleteId)?.gamesPlayed ?? 0;
      for (const derived of seriesBySeason.get(season) ?? []) {
        if (!derived.teams.includes(team)) continue;
        const opponentId = derived.teams[0] === team ? derived.teams[1] : derived.teams[0];
        const minutes = derived.gameIds.reduce((sum, gameId) => sum + (seriesMinutes.get(`${athleteId}|${gameId}`) ?? 0), 0);
        const hasMissingGame = derived.gameIds.some((gameId) => !builtPlayoffIds.has(gameId));
        // Played: minutes in the built games, or (a game of the series is missing) more bbref playoff games than built ones.
        const played = minutes > 0 || (hasMissingGame && run !== null && run.gamesPlayed > inhouseGames);
        series.push({
          season,
          teamId: team,
          round: derived.round,
          opponentId,
          won: derived.winner === null ? null : derived.winner === team,
          wins: derived.wins[team],
          losses: derived.wins[opponentId],
          minutes: round(minutes, 1),
          played,
          missingGames: derived.gameIds.filter((gameId) => !builtPlayoffIds.has(gameId)).length,
          runMinutesRank: run ? run.minutesRank : null,
        });
      }
    }
  }

  const playoffMinutes: Record<string, number> = {};
  for (const ts of teamSeasons) if (ts.phase === "playoff") playoffMinutes[ts.season] = round((playoffMinutes[ts.season] ?? 0) + ts.minutes, 1);

  const pieces = piecesOf(athleteId);
  const box: Record<string, number> = {};
  for (const season of SEASONS) {
    const value = seasonRating(athleteId, season);
    if (value !== null) box[season] = round(value, 4);
  }
  if (pieces.length === 0) missing.box548 = "no box-score piece from 2023-24 to today";
  const endValue = end2026.get(athleteId);
  const onCourtEnd2026 = carried.get(athleteId) ?? null;
  if (!endValue) missing.end2026 = "no box-score piece in any season to 2025-26";
  if (!listed) missing.published = "not in the published player index (listed injured only)";
  if (Object.keys(onOff).length === 0) missing.onOff = "no game with stints";
  if (!onOff[LIVE_SEASON]) missing.onOff2027 = "no 2026-27 game with stints";
  missing.age = "no birth date in the in-house data (outside input)";

  const record: InhousePlayer = {
    athleteId,
    name: listed?.name ?? names.get(athleteId)?.name ?? athleteId,
    position: listed?.position ?? names.get(athleteId)?.position ?? null,
    teamId,
    seasons,
    onOff,
    teamSeasons,
    playoffMinutes,
    availability,
    series,
    score: {
      box,
      pieces: pieces.map((piece) => [piece.season, piece.teamId, round(piece.possessions, 2), round(piece.minutes, 2), round(piece.rating, 4)]),
      onCourtEnd2026,
      end2026: endValue
        ? {
            box: round(endValue.value, 4),
            onCourt: onCourtEnd2026 ?? 0,
            score: round(endValue.value + (onCourtEnd2026 ?? 0), 4),
          }
        : null,
      published: listed
        ? { score: listed.score, scoreBox: listed.scoreBox, scoreOnCourt: listed.scoreOnCourt, scoreShare: listed.scoreShare, impact: listed.impact }
        : null,
    },
    weightedMinutes: 0,
    inPool: false,
    injury,
    missing,
  };
  players.push(record);
}

const pool = referencePool(players, criteria);
for (const player of players) {
  player.weightedMinutes = round(weightedMinutes(player, criteria), 1);
  player.inPool = pool.has(player.athleteId);
}

// ---------------------------------------------------------------------------
// Checks against the published index
// ---------------------------------------------------------------------------

let boxChecked = 0;
let boxMismatches = 0;
for (const player of players) {
  const published = player.score.published?.scoreBox;
  if (published === null || published === undefined) continue;
  const value = combinePieces(piecesOf(player.athleteId), LIVE_SEASON, SCORE_BOOK).value;
  boxChecked += 1;
  if (Math.abs(value - published) > 0.0011) boxMismatches += 1;
}
let lineChecked = 0;
let lineMismatches = 0;
for (const player of players) {
  const listed = indexById.get(player.athleteId);
  const line = player.seasons[LIVE_SEASON]?.regular;
  if (!listed || !listed.perGame || !line) continue;
  lineChecked += 1;
  if (listed.games !== line.games || Math.abs(listed.perGame.points - line.perGame.points) > 0.051 || listed.totals.fieldGoalsAttempted !== line.totals.fieldGoalsAttempted) {
    lineMismatches += 1;
  }
}
console.log(`[inhouse] 2026-27 box value recomputed for ${boxChecked} players, ${boxMismatches} differ from the published scoreBox by more than 0.0011`);
console.log(`[inhouse] 2026-27 regular-season lines compared for ${lineChecked} players, ${lineMismatches} differ from the published index (games, points per game, FGA)`);
if (liveOther.length) console.log(`[inhouse] live stored games that are not regular season (left out): ${liveOther.join(", ")}`);

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

// The archived live-data commit: {scratch}/live/COMMIT when the archive step wrote one (the
// rev-parse fallback names the branch head at build time, which can be newer than the archive).
const liveCommit = (() => {
  const recorded = path.join(scratch, "live", "COMMIT");
  if (fs.existsSync(recorded)) return fs.readFileSync(recorded, "utf-8").trim();
  try {
    return execSync("git rev-parse origin/live-data", { cwd: root }).toString().trim();
  } catch {
    return "unknown";
  }
})();

const missingPlayoffGames = PAST.flatMap((season) => {
  const built = new Set((playoffs.get(season) ?? []).map((game) => game.gameId));
  return [...schedule.values()].filter((game) => game.season === season && game.kind === "playoff" && game.status === "final" && !built.has(game.id)).map((game) => game.id);
});

const dataset: InhouseDataset = {
  version: 1,
  throughEtDate: index.throughEtDate ?? "",
  sources: {
    regularSeasons: "548 score built games (raw/score/games/2024-2026), loaded with loadSeasons; stints included",
    playoffs: "ESPN summaries of the 2024-2026 playoff games, rebuilt with lineups.ts (scripts/rankings/build-history-extras.ts)",
    didNotPlay: "ESPN did-not-play rows of 2024-25 and 2025-26 from the 548 score's raw summaries; the live season's from data/live/players",
    liveSeason: `live-data ${liveCommit}: data/live/players, stints, games/2027.json, site/2026-27/players/index.json, site/2026-27/team-injuries.json`,
    score: "data/score/prior-2026.json, data/score/delta-2026.json; 2026-27 piece from src/lib/score (seasonPieceRatings)",
    criteria: `data/rankings/${MONTH}/criteria.json`,
    missingPlayoffGames: missingPlayoffGames.length ? `${missingPlayoffGames.join(", ")} (ESPN summary 404)` : "none",
  },
  notes: [
    "Seasons by ending year: 2027 = 2026-27. Play-in and NBA Cup final games are in neither phase.",
    "possessions: on-court possessions from stints (mean of both sides' possessions in each stint he was on the court) where the game has stints; otherwise the 548 score's box estimate: game possessions (mean of both teams' FGA - ORB + TOV + 0.44 FTA) x his minutes / (team minutes / 5). possessionGames counts each kind.",
    "per75 = 75 x total / possessions. ts = PTS / (2 (FGA + 0.44 FTA)); rts = ts / league ts of that season phase from the same games.",
    "onOff: team points minus opponent points per 100 possessions in the stints he was on the court (onNet) and off it (offNet), in the games he played that have stints.",
    "teamSeasons.adjustedNet: mean over the games he played of 100 (team points - opponent points) / game possessions + the opponent's plain regular-season net per 100 (to date for 2026-27) - s x homeEdge, s = +1 home, -1 away, 0 neutral; homeEdge = mean home margin per 100 over that season's non-neutral regular-season games. Playoff games use the same regular-season values.",
    "teamSeasons.creditShare548: (rating + 2) x minutes, positives only, over the same summed over the team's top 8 by that product in that phase (plus him when he is outside it); players without a rating are left out. Rating: his 548 box piece on that team (regular season) or his season box value (playoffs, by possessions over his teams). creditShareBpm: the same with his Basketball Reference BPM on that team. Playoffs 2023-24 to 2025-26 use Basketball Reference minutes and games (minutesSource bbref).",
    "teamSeasons.creditShare548Centred and creditShareBpmCentred: the same rule on team-centred ratings: each rating minus the team's minutes-weighted mean rating over every player of that team-season phase with a rating (criteria winning.teamSuccess.creditCentring = teamMean picks these).",
    "availability: regular-season team games from his first to his last listing (a line or a did-not-play row) on each team, extended to the start of the season when he ended the previous season on that team and to the end when he starts the next season on it (today's team for 2026-27); a team game in that span with no line of positive minutes is missed. absences are maximal runs of missed games.",
    "series: playoff games grouped by round and pair of teams from data/season/games; the winner has four wins. A player's teams are his last regular-season team and any team he played playoff minutes for. runMinutesRank is his rank on the team by minutes over the whole run.",
    "score.box: his season box rating (possession-weighted over his team pieces); 2027 is this season's own piece (seasonPieceRatings over every stored live game), not the book value. score.end2026: playerValuesOnDate over every built season 2010-11 to 2025-26 at the end of 2025-26, plus the carried on-court part (absent means 0, as the live code reads it). score.published: the live player index.",
    "teamRecords: wins and losses of each team's final 2026-27 regular-season games in the live schedule. injury.reportAt: the team injury report's time (ET) when the row came from the report.",
    "weightedMinutes and inPool: computed with src/lib/rankings/pool.ts from criteria.json.",
  ],
  teamRecords,
  league: Object.fromEntries([...league].map(([season, value]) => [String(season), value])),
  players,
};

function serialize(value: InhouseDataset): string {
  const { players: list, ...head } = value;
  const headText = JSON.stringify(head, null, 1);
  return `${headText.slice(0, -2)},\n"players":[\n${list.map((player) => JSON.stringify(player)).join(",\n")}\n]}\n`;
}

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, serialize(dataset));
console.log(`[inhouse] wrote ${path.relative(root, OUTPUT)}: ${players.length} players, ${pool.size} in the pool, ${(fs.statSync(OUTPUT).size / 1e6).toFixed(2)} MB`);
