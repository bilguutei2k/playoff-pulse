// Writes src/lib/elo/classic-data.ts, the ratings Classic Elo starts from on the site
// (src/lib/elo/classic.ts), and tests/fixtures/classic-elo-538.json, what its test checks the
// formula against.
//
// Run: corepack pnpm elo:classic-data <path to nba_elo.csv>
// By hand, once a season is over and its results are stored; never by the job or in CI. The
// file is FiveThirtyEight's NBA Elo archive (CLASSIC_SOURCE; 10.8 MB, so not committed), and
// any other file is refused.
//
// The archive supplies the ratings before 2014-15, twelve sample games and the last ratings of
// 2022-23. Every rating after the start comes from 548's stored results (data/season/games/).
// It fits and scores nothing. 2024-25 and 2025-26 are test seasons of 548's models: their
// games only move the ratings forward, and nothing about a game of theirs is printed or kept.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { CLASSIC_SOURCE, classicUpdate, replayClassic, type ClassicState } from "../../src/lib/elo/classic";
import { isRatable } from "../../src/lib/season/ratings";
import { SEASON_TEAMS } from "../../src/lib/season/teams";
import type { SeasonGame } from "../../src/lib/season/types";

const ROOT = path.join(__dirname, "..", "..");
const GAMES = path.join(ROOT, "data", "season", "games");
const DATA_FILE = path.join(ROOT, "src", "lib", "elo", "classic-data.ts");
const FIXTURE_FILE = path.join(ROOT, "tests", "fixtures", "classic-elo-538.json");

/** The first season replayed, and the last one the archive covers (by ending year). */
const FIRST = 2015;
const LAST_538 = 2023;

/** FiveThirtyEight's code for each team id. Checked against the results below. */
const CODES: Record<string, string> = {
  1: "ATL", 2: "BOS", 3: "NOP", 4: "CHI", 5: "CLE", 6: "DAL", 7: "DEN", 8: "DET", 9: "GSW", 10: "HOU",
  11: "IND", 12: "LAC", 13: "LAL", 14: "MIA", 15: "MIL", 16: "MIN", 17: "BRK", 18: "NYK", 19: "ORL", 20: "PHI",
  21: "PHO", 22: "POR", 23: "SAC", 24: "SAS", 25: "OKC", 26: "UTA", 27: "WAS", 28: "TOR", 29: "MEM", 30: "CHO",
};
const TEAM_IDS = SEASON_TEAMS.map(({ id }) => id).sort((a, b) => Number(a) - Number(b));

type ArchiveRow = {
  date: string;
  season: number;
  neutral: boolean;
  playoff: boolean;
  /** The home team is team 1. */
  team1: string;
  team2: string;
  score1: number;
  score2: number;
  elo1_pre: number;
  elo2_pre: number;
  elo1_post: number;
  elo2_post: number;
};

function readArchive(file: string): ArchiveRow[] {
  const bytes = fs.readFileSync(file);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== CLASSIC_SOURCE.sha256) throw new Error(`${file} is not the archive this is built from (sha256 ${sha256})`);
  const [header, ...lines] = bytes.toString("utf-8").trimEnd().split("\n").map((line) => line.split(","));
  const rows = lines.map((cells): ArchiveRow => {
    if (cells.length !== header.length) throw new Error(`a row of the archive has ${cells.length} columns, not ${header.length}`);
    const text = (name: string) => cells[header.indexOf(name)];
    const number = (name: string) => (text(name) === "" ? NaN : Number(text(name)));
    return {
      date: text("date"),
      season: number("season"),
      neutral: text("neutral") === "1",
      playoff: text("playoff") !== "",
      team1: text("team1"),
      team2: text("team2"),
      score1: number("score1"),
      score2: number("score2"),
      elo1_pre: number("elo1_pre"),
      elo2_pre: number("elo2_pre"),
      elo1_post: number("elo1_post"),
      elo2_post: number("elo2_post"),
    };
  });
  const span = rows.filter(({ season }) => season >= FIRST && season <= LAST_538);
  if (!span.every((row) => Object.values(row).every((value) => typeof value !== "number" || Number.isFinite(value)))) {
    throw new Error(`the archive has an unfinished row in ${FIRST} to ${LAST_538}`);
  }
  return span;
}

/** Every stored season from FIRST on, oldest first. */
function readGames(): SeasonGame[] {
  return fs
    .readdirSync(GAMES)
    .map((name) => Number(path.basename(name, ".json")))
    .filter((season) => season >= FIRST)
    .sort((a, b) => a - b)
    .flatMap((season) => JSON.parse(fs.readFileSync(path.join(GAMES, `${season}.json`), "utf-8")) as SeasonGame[]);
}

/** Matches archive rows to stored results by date and both scores; the majority must agree with CODES. */
function checkCodes(rows: readonly ArchiveRow[], games: readonly SeasonGame[]): number {
  const byResult = new Map(games.filter(isRatable).map((game) => [`${game.etDate} ${game.homeScore}-${game.awayScore}`, game]));
  const votes = new Map<string, Map<string, number>>();
  let matched = 0;
  for (const row of rows) {
    const game = byResult.get(`${row.date} ${row.score1}-${row.score2}`);
    if (!game) continue;
    matched += 1;
    for (const [code, teamId] of [[row.team1, game.homeId], [row.team2, game.awayId]]) {
      const teams = votes.get(code) ?? new Map<string, number>();
      votes.set(code, teams.set(teamId, (teams.get(teamId) ?? 0) + 1));
    }
  }
  const voted = new Map([...votes].map(([code, teams]) => [code, [...teams].sort((a, b) => b[1] - a[1])[0][0]]));
  if (voted.size !== TEAM_IDS.length || !TEAM_IDS.every((id) => voted.get(CODES[id]) === id)) {
    throw new Error(`the results disagree with CODES: ${JSON.stringify([...voted])}`);
  }
  return matched;
}

/** The first and last rating a season's rows give each team. */
function seasonEnds(rows: readonly ArchiveRow[], season: number) {
  const ofSeason = rows.filter((row) => row.season === season);
  return TEAM_IDS.map((teamId) => {
    const code538 = CODES[teamId];
    const own = ofSeason.filter(({ team1, team2 }) => team1 === code538 || team2 === code538);
    const first = own[0];
    const last = own[own.length - 1];
    return {
      teamId,
      code538,
      opening: first.team1 === code538 ? first.elo1_pre : first.elo2_pre,
      etDate: last.date,
      elo: last.team1 === code538 ? last.elo1_post : last.elo2_post,
    };
  });
}

const label = (season: number) => `${season - 1}-${String(season).slice(2)}`;

/** Twelve sample games, chosen by rule and not by how well the formula does on them. */
function sampleRows(rows: readonly ArchiveRow[]) {
  const margin = (row: ArchiveRow) => Math.abs(row.score1 - row.score2);
  const find = (test: (row: ArchiveRow) => boolean) => rows.find(test) as ArchiveRow;
  const largest = Math.max(...rows.map(margin));
  const samples: Array<[string, ArchiveRow]> = [];
  for (let season = FIRST; season <= LAST_538; season += 1) samples.push([`first game of ${label(season)}`, find((row) => row.season === season)]);
  samples.push(["first game on a neutral floor", find((row) => row.neutral)]);
  samples.push([`first playoff game of ${label(2016)}`, find((row) => row.season === 2016 && row.playoff)]);
  samples.push(["largest margin", find((row) => margin(row) === largest)]);
  return samples.map(([rule, { date, team1, team2, neutral, score1, score2, elo1_pre, elo2_pre, elo1_post, elo2_post }]) => ({
    rule, date, team1, team2, neutral, score1, score2, elo1_pre, elo2_pre, elo1_post, elo2_post,
  }));
}

function stateSource(name: string, comment: string, { season, ratings }: ClassicState, decimals: number): string {
  const lines = TEAM_IDS.map((id) => `    "${id}": ${ratings[id].toFixed(decimals)}, // ${CODES[id]}`);
  return [`/** ${comment} */`, `export const ${name}: ClassicState = {`, `  season: ${season},`, "  ratings: {", ...lines, "  },", "};"].join("\n");
}

function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: pnpm elo:classic-data <path to nba_elo.csv>");
  const rows = readArchive(file);
  const games = readGames();
  const matched = checkCodes(rows, games);
  console.log(`archive: ${rows.length} games, ${label(FIRST)} to ${label(LAST_538)}; ${matched} matched to a stored result, all 30 team codes agree`);

  const reproduced = rows.filter((row) => {
    const after = classicUpdate(row.elo1_pre, row.elo2_pre, row.score1, row.score2, row.neutral);
    return Math.abs(after.home - row.elo1_post) < 0.01 && Math.abs(after.away - row.elo2_post) < 0.01;
  }).length;
  console.log(`formula: ${reproduced} of ${rows.length} archive games reproduced within 0.01`);

  const seed: ClassicState = { season: FIRST, ratings: Object.fromEntries(seasonEnds(rows, FIRST).map(({ teamId, opening }) => [teamId, opening])) };
  const final = seasonEnds(rows, LAST_538).map(({ teamId, code538, etDate, elo }) => ({ teamId, code538, etDate, elo }));
  const replayed = replayClassic(seed, games.filter(({ season }) => season <= LAST_538));
  const gaps = final.map(({ teamId, code538, elo }) => ({ code538, gap: Math.abs(replayed.ratings[teamId] - elo) })).sort((a, b) => b.gap - a.gap);
  console.log(`replay: end of ${label(LAST_538)} against the archive: worst ${gaps[0].gap.toFixed(3)} (${gaps[0].code538}), median ${((gaps[14].gap + gaps[15].gap) / 2).toFixed(3)}`);

  const carry = replayClassic(seed, games);
  const source = [
    "// Generated by scripts/elo/build-classic-data.ts from FiveThirtyEight's NBA Elo archive",
    "// (CLASSIC_SOURCE in classic.ts) and 548's stored results. Do not edit by hand.",
    "",
    'import type { ClassicState } from "@/lib/elo/classic";',
    "",
    stateSource("CLASSIC_SEED", `FiveThirtyEight's ratings before the ${label(FIRST)} season.`, seed, 4),
    "",
    stateSource("CLASSIC_CARRY", `The ratings after the last game of ${label(carry.season)}, before the off-season step.`, carry, 3),
    "",
  ].join("\n");
  fs.writeFileSync(DATA_FILE, source, "utf-8");
  const { file: archive, archived, sha256, licence } = CLASSIC_SOURCE;
  fs.writeFileSync(FIXTURE_FILE, `${JSON.stringify({ source: { file: archive, archived, sha256, licence }, rows: sampleRows(rows), final }, null, 1)}\n`, "utf-8");

  console.log(`start, ${label(FIRST)}: ${TEAM_IDS.map((id) => `${CODES[id]} ${seed.ratings[id].toFixed(1)}`).join(", ")}`);
  console.log(`end of ${label(carry.season)}: ${TEAM_IDS.map((id) => `${CODES[id]} ${carry.ratings[id].toFixed(1)}`).join(", ")}`);
  console.log(`wrote ${path.relative(ROOT, DATA_FILE)} and ${path.relative(ROOT, FIXTURE_FILE)}`);
}

main();
