// Builds two inputs of the Top 20's in-house dataset that the committed files lack, into
// the scratch folder (default /Users/bilguutei/dev/548-top20/out):
//
// - playoff-games/{season}.json.gz: the playoff games of 2023-24 to 2025-26 as `ScoreGame`s
//   (full box lines and, where the lineups rebuild, stints), from the summaries fetched by
//   fetch-playoff-summaries.ts, rebuilt exactly as scripts/score/build-games.ts rebuilds
//   regular-season games. data/season/player-games holds playoff minutes only.
// - rosters/{season}.json: for every final regular-season game of 2024-25 and 2025-26, each
//   team's players who did not play (ESPN's did-not-play rows, with reasons), read from the
//   548 score's raw summaries (read-only). The built score games keep only those who played,
//   and the availability factor needs absences.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-history-extras.ts [outDirectory]

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { parsePlays, parseScoreSummary } from "../../src/lib/live-data/espn-plays";
import { rebuildGame, type GameRebuild } from "../../src/lib/score/lineups";
import type { ScoreGame } from "../../src/lib/score/types";
import type { PlayerBoxLine } from "../../src/lib/season/player-stats";
import { compareGames, loadSeasonGames } from "../live/game-store";

const outDirectory = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/out";
const SCORE_SUMMARIES = "/Users/bilguutei/dev/548-score/data/historical/raw/score/summaries";
const PLAYOFF_SEASONS = [2024, 2025, 2026];
const ROSTER_SEASONS = [2025, 2026];

const readGzip = (file: string): unknown => JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf-8"));
const writeGzip = (file: string, value: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, zlib.gzipSync(Buffer.from(JSON.stringify(value), "utf-8")));
};

function rejectedRebuild(reason: string): Pick<GameRebuild, "stints" | "audit"> {
  return {
    stints: null,
    audit: { source: "inferred", wrongCountPlays: 0, maxPlusMinusGap: 0, plusMinusMisses: 0, maxMinutesGap: 0, homePointsGap: 0, awayPointsGap: 0, rejected: reason },
  };
}

function buildPlayoffs(season: number): void {
  const listed = loadSeasonGames(season)
    .filter((game) => game.status === "final" && game.kind === "playoff")
    .sort(compareGames);
  const games: ScoreGame[] = [];
  const problems: string[] = [];
  for (const game of listed) {
    const file = path.join(outDirectory, "summaries", String(season), `${game.id}.json.gz`);
    if (!fs.existsSync(file)) {
      problems.push(`${game.id}: no summary`);
      continue;
    }
    const payload = readGzip(file);
    let summary;
    try {
      summary = parseScoreSummary(payload, game.id);
    } catch (error) {
      problems.push(`${game.id}: ${(error as Error).message}`);
      continue;
    }
    if (summary.homeId !== game.homeId || summary.awayId !== game.awayId) {
      problems.push(`${game.id}: summary teams differ from the game list`);
      continue;
    }
    const homeScore = game.homeScore ?? summary.homeScore;
    const awayScore = game.awayScore ?? summary.awayScore;
    const box: Record<string, PlayerBoxLine[]> = {
      [game.homeId]: summary.box[game.homeId].lines,
      [game.awayId]: summary.box[game.awayId].lines,
    };
    const inactive: Record<string, string[]> = {
      [game.homeId]: summary.box[game.homeId].didNotPlay.map((row) => row.athleteId),
      [game.awayId]: summary.box[game.awayId].didNotPlay.map((row) => row.athleteId),
    };
    const roster = new Map<string, string>();
    for (const teamId of [game.homeId, game.awayId]) {
      for (const line of box[teamId]) roster.set(line.athleteId, teamId);
      for (const athleteId of inactive[teamId]) roster.set(athleteId, teamId);
    }
    let rebuild: Pick<GameRebuild, "stints" | "audit">;
    try {
      const events = parsePlays(payload, game.id, game.homeId, game.awayId, roster);
      rebuild = rebuildGame({ homeId: game.homeId, awayId: game.awayId, homeScore, awayScore, box, inactive, events });
    } catch (error) {
      rebuild = rejectedRebuild(`plays: ${(error as Error).message}`);
    }
    games.push({
      gameId: game.id,
      season,
      etDate: game.etDate,
      homeId: game.homeId,
      awayId: game.awayId,
      homeScore,
      awayScore,
      box,
      stints: rebuild.audit.rejected === null ? rebuild.stints : null,
      audit: rebuild.audit,
    });
  }
  writeGzip(path.join(outDirectory, "playoff-games", `${season}.json.gz`), games);
  const withStints = games.filter((game) => game.stints !== null).length;
  console.log(`[playoffs] ${season}: ${listed.length} listed, ${games.length} built, ${withStints} with stints${problems.length ? `; problems: ${problems.join("; ")}` : ""}`);
}

/** gameId → teamId → did-not-play rows [athleteId, reason]. */
type RosterFile = { season: number; games: Record<string, Record<string, Array<[string, string | null]>>>; missing: string[] };

function buildRosters(season: number): void {
  const listed = loadSeasonGames(season).filter((game) => game.status === "final" && game.kind === "regular");
  const out: RosterFile = { season, games: {}, missing: [] };
  for (const game of listed) {
    const file = path.join(SCORE_SUMMARIES, String(season), `${game.id}.json.gz`);
    if (!fs.existsSync(file)) {
      out.missing.push(game.id);
      continue;
    }
    try {
      const summary = parseScoreSummary(readGzip(file), game.id);
      out.games[game.id] = Object.fromEntries(
        Object.entries(summary.box).map(([teamId, side]) => [teamId, side.didNotPlay.map((row): [string, string | null] => [row.athleteId, row.reason])]),
      );
    } catch {
      out.missing.push(game.id);
    }
  }
  fs.mkdirSync(path.join(outDirectory, "rosters"), { recursive: true });
  fs.writeFileSync(path.join(outDirectory, "rosters", `${season}.json`), JSON.stringify(out));
  console.log(`[rosters] ${season}: ${listed.length} listed, ${Object.keys(out.games).length} read, ${out.missing.length} missing`);
}

for (const season of PLAYOFF_SEASONS) buildPlayoffs(season);
for (const season of ROSTER_SEASONS) buildRosters(season);
