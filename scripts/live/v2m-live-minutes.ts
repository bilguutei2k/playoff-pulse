// v2m's live-season check (docs/live/registration-v2m.md): expected minutes and impact of
// every 2026-27 player under v2 and under v2m, from one replay each over the same inputs
// the live job's published replay reads (box scores from 2020-21 and reports from 2021-22 as
// warm-up, then the live season). Minutes and impact only: no forecast is formed or scored.
//
// It reads data/live from the working directory and writes nothing. Run it from a scratch
// folder holding a copy of live-data's data/live and the repository's data/season, never
// from the job's checkout:
//
//   corepack pnpm exec tsx --tsconfig <repo>/tsconfig.json <repo>/scripts/live/v2m-live-minutes.ts [--top N] [--json]
//
// First check: v2's impact for every player equals the published `impact` in
// data/live/site/2026-27/players/index.json exactly (the job's own rounding). It exits
// non-zero if any differs.

import * as fs from "node:fs";
import * as path from "node:path";
import * as v2 from "../../src/lib/season/injury-model";
import * as v2m from "../../src/lib/season/injury-model-v2m";
import type { LiveReportDay } from "../../src/lib/season/live-reports";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, LIVE_PARAMS } from "../../src/lib/season/params";
import { V2M_INJURY_PARAMS } from "../../src/lib/season/params-v2m";
import { createFilterState, isRatable } from "../../src/lib/season/ratings";
import { teamById } from "../../src/lib/season/teams";
import { compareGames, LIVE_DIRECTORY, LIVE_SEASON, loadHistory, loadSeasonGames } from "./game-store";
import { loadLiveAvailability, loadLiveBoxScores } from "./live-availability";

const LABEL = "2026-27";
const args = process.argv.slice(2);
const top = Number(args[args.indexOf("--top") + 1]) || 25;
const asJson = args.includes("--json");

type IndexFile = { throughEtDate: string; storedGames: number; players: Array<{ athleteId: string; name: string; teamId: string; impact: number | null }> };
const index = JSON.parse(fs.readFileSync(path.join(LIVE_DIRECTORY, "site", LABEL, "players", "index.json"), "utf-8")) as IndexFile;

const reportDirectory = path.join(LIVE_DIRECTORY, "reports", LABEL);
const reportDays = new Map<string, LiveReportDay>();
for (const file of fs.readdirSync(reportDirectory).sort()) {
  if (!file.endsWith(".json")) continue;
  const day = JSON.parse(fs.readFileSync(path.join(reportDirectory, file), "utf-8")) as LiveReportDay;
  reportDays.set(day.etDate, day);
}

const history = loadHistory(LIVE_SEASON - 1).sort(compareGames);
const seasonGames = loadSeasonGames(LIVE_SEASON).sort(compareGames);
const live = loadLiveAvailability(LIVE_SEASON, loadLiveBoxScores(LIVE_SEASON), seasonGames, (etDate) => reportDays.get(etDate) ?? null);
const games = [...history, ...seasonGames];
const first = games.find(isRatable);
const common = {
  games,
  stateSeason: first?.season ?? 0,
  params: LIVE_PARAMS,
  statusTable: INJURY_STATUS_TABLE,
  boxScores: live.source.boxScores,
  availability: live.source.availability,
};

// Exactly replayFullStrength's replay (src/lib/season/live-injury.ts), once per engine.
const v2Book = v2.replayInjuryModel({ ...common, state: createFilterState(LIVE_PARAMS), injury: INJURY_PARAMS }).tracker.book;
const counts = { counted: 0, held: 0, discarded: 0, heldCounted: 0 };
let liveHeld = 0;
let liveDiscarded = 0;
const liveIds = new Set(seasonGames.map((game) => game.id));
const v2mBook = v2m.replayInjuryModel({
  ...common,
  state: createFilterState(LIVE_PARAMS),
  injury: V2M_INJURY_PARAMS,
  onRoleEvent: (event) => {
    if (event.kind === "held-counted") counts.heldCounted += 1;
    else counts[event.kind] += 1;
    if (liveIds.has(event.gameId) && event.kind === "held") liveHeld += 1;
    if (liveIds.has(event.gameId) && event.kind === "discarded") liveDiscarded += 1;
  },
}).tracker.book;

const round3 = (value: number) => Number(value.toFixed(3));
const rows = index.players.map((player) => {
  const v2Impact = v2Book.has(player.athleteId) ? round3(INJURY_PARAMS.beta * v2.lostValue(v2Book, player.athleteId, INJURY_PARAMS)) : null;
  const v2mImpact = v2mBook.has(player.athleteId) ? round3(V2M_INJURY_PARAMS.beta * v2m.lostValue(v2mBook, player.athleteId, V2M_INJURY_PARAMS)) : null;
  return {
    athleteId: player.athleteId,
    name: player.name,
    team: teamById(player.teamId).abbreviation,
    published: player.impact,
    v2Minutes: v2m.v2ExpectedMinutesOf(v2mBook, player.athleteId),
    v2mMinutes: v2m.expectedMinutesOf(v2mBook, player.athleteId, V2M_INJURY_PARAMS),
    v2Impact,
    v2mImpact,
    v2Rank: 0,
    v2mRank: 0,
  };
});
const rank = (key: "v2Impact" | "v2mImpact", into: "v2Rank" | "v2mRank") => {
  const sorted = rows.filter((row) => row[key] !== null).sort((a, b) => (b[key] as number) - (a[key] as number) || a.name.localeCompare(b.name));
  sorted.forEach((row, position) => (row[into] = position + 1));
};
rank("v2Impact", "v2Rank");
rank("v2mImpact", "v2mRank");

// v2's minutes from v2's own book must equal those kept in v2m's book, and v2's impact the published one.
const mismatches = rows.filter((row) => row.v2Impact !== row.published);
const minuteDrift = rows.filter((row) => Math.abs(v2.lostValue(v2Book, row.athleteId, INJURY_PARAMS) - v2m.lostValue(v2mBook, row.athleteId, INJURY_PARAMS)) > 0);

const REFERENCE = ["Stephen Curry", "Tyrese Haliburton", "Victor Wembanyama", "Anthony Davis", "Isaiah Joe", "Anthony Gill"];
const pick = (name: string) => rows.find((row) => row.name === name);
const regulars = rows.filter((row) => row.v2Minutes >= 20);
const summary = {
  throughEtDate: index.throughEtDate,
  storedGames: index.storedGames,
  players: rows.length,
  publishedMatch: { checked: rows.length, mismatches: mismatches.length, examples: mismatches.slice(0, 5) },
  v2BookMatchesV2mBook: minuteDrift.length === 0,
  meanAbsMinuteChangeAt20Plus: { players: regulars.length, minutes: round3(regulars.reduce((sum, row) => sum + Math.abs(row.v2mMinutes - row.v2Minutes), 0) / regulars.length) },
  impactSum: {
    v2: round3(rows.reduce((sum, row) => sum + (row.v2Impact ?? 0), 0)),
    v2m: round3(rows.reduce((sum, row) => sum + (row.v2mImpact ?? 0), 0)),
  },
  roleEvents: { ...counts, liveSeasonHeld: liveHeld, liveSeasonDiscarded: liveDiscarded },
  reference: REFERENCE.map((name) => pick(name) ?? { name, missing: true }),
  top: [...rows].filter((row) => row.v2mImpact !== null).sort((a, b) => a.v2mRank - b.v2mRank).slice(0, top),
};

if (asJson) {
  console.log(JSON.stringify(summary, null, 1));
} else {
  const line = (row: (typeof rows)[number]) =>
    `${row.name.padEnd(26)} ${row.team.padEnd(4)} ${row.v2Minutes.toFixed(1).padStart(5)} ${row.v2mMinutes.toFixed(1).padStart(5)}  ${String(row.v2Impact).padStart(6)} (${String(row.v2Rank).padStart(3)})  ${String(row.v2mImpact).padStart(6)} (${String(row.v2mRank).padStart(3)})`;
  console.log(`through ${summary.throughEtDate}, ${summary.storedGames} stored games, ${summary.players} players`);
  console.log(`v2 impact = published impact: ${mismatches.length === 0 ? "all" : `${mismatches.length} differ`} of ${rows.length}; v2 numbers identical in both books: ${summary.v2BookMatchesV2mBook}`);
  console.log(`mean |v2m - v2| minutes, ${regulars.length} players at 20+ v2 minutes: ${summary.meanAbsMinuteChangeAt20Plus.minutes}`);
  console.log(`impact sum: v2 ${summary.impactSum.v2}, v2m ${summary.impactSum.v2m}`);
  console.log(`role events (2020-21 on): ${JSON.stringify(summary.roleEvents)}`);
  console.log(`\n${"player".padEnd(26)} team  v2min v2mmin  v2 impact (rank)  v2m impact (rank)`);
  for (const name of REFERENCE) {
    const row = pick(name);
    console.log(row ? line(row) : `${name}: not in the index`);
  }
  console.log(`\ntop ${top} by v2m impact`);
  for (const row of summary.top) console.log(line(row));
}
if (mismatches.length > 0 || minuteDrift.length > 0) process.exit(2);
