// The live forecast job: fetch, validate, seal, simulate, publish. Any failure
// exits non-zero before anything is written, so the last good state stays up.
//
// The published model is v2 (injury-adjusted). v1 keeps sealing its own morning rows,
// unchanged, so its record continues on the same games. Box scores and the NBA injury
// report are fetched and validated before anything is sealed.
//
// Run: corepack pnpm live:pipeline
// LIVE_NOW overrides the clock. LIVE_DRY_RUN=1 writes state and data but seals nothing;
// it prices and logs the seals a real run would write.

import * as fs from "node:fs";
import * as path from "node:path";
import {
  createFetchJson,
  fetchInjuries,
  fetchScoreboardRows,
  fetchStandings,
  fetchTeamSchedule,
  parseEvents,
  type ScoreboardRow,
} from "../../src/lib/live-data/espn-season";
import { addDays, etWallClockOf } from "../../src/lib/season/dates";
import { seasonFormat, seasonLabel } from "../../src/lib/season/formats";
import {
  injuryModelHash,
  pendingRegularGames,
  sealInjuryGames,
  type InjuryModel,
  type InjurySealDecision,
} from "../../src/lib/season/live-injury";
import {
  adjustAbsences,
  labelPublishedAbsences,
  lastAppearances,
  latestListings,
  seasonAvailabilityFrom,
} from "../../src/lib/season/absence-adjustments";
import {
  chooseReport,
  reportProblem,
  latestReport,
  toReportPoint,
  type ChosenReport,
  type LiveReportDay,
} from "../../src/lib/season/live-reports";
import {
  crossCheckStandings,
  decideMissed,
  decideResults,
  decideReissues,
  decideSeals,
  sealedGameIds,
  sealGames,
  sealsByGame,
  shouldPublishState,
  slateDateAt,
  stuckGames,
  summarizeRecord,
  teamGameDatesAround,
  withoutLiveScores,
} from "../../src/lib/season/live-state";
import {
  buildObservedPostseason,
  crossCheckSeeds,
  detectPhase,
} from "../../src/lib/season/postseason";
import {
  INJURY_PARAMS,
  INJURY_STATUS_TABLE,
  INJURY_SURVIVAL,
  LIVE_MODEL_VERSION,
  LIVE_PARAMS,
  LIVE_SIMULATION_ITERATIONS,
  REFERENCE_MODEL_VERSION,
  SIMULATOR_UNCERTAINTY_SCALE,
} from "../../src/lib/season/params";
import { ratingsHash, toRatingState } from "../../src/lib/season/ratings";
import { simulateSeason } from "../../src/lib/season/simulate";
import { isModelViewPath, siteFileContent, siteOddsHistoryPath, sitePlayerIndexPath } from "../../src/lib/season/site-files";
import { upgradeLiveState } from "../../src/lib/season/state-schema";
import type { PlayerGamesDay } from "../../src/lib/season/player-stats";
import { SEASON_TEAMS, teamById } from "../../src/lib/season/teams";
import type {
  HealthNote,
  InjuryRow,
  LedgerRow,
  LiveState,
  MarketReference,
  SealRow,
  SeasonForecast,
  SeasonGame,
  TeamHistoryPoint,
} from "../../src/lib/season/types";
import { compareGames, gamesPath, LIVE_DIRECTORY, LIVE_SEASON, loadHistory } from "./game-store";
import {
  PLAYER_GAMES_BUDGET_MS,
  PLAYER_GAMES_PER_RUN,
  collectBoxScores,
  collectPlayerGames,
  liveBoxScorePath,
  loadLiveAvailability,
  loadLiveBoxScores,
  loadPlayerDays,
  loadReportDay,
  nextGameDate,
  playerDayPath,
  refreshReportSlates,
  reportDayPath,
  timedFetchJson,
} from "./live-availability";
import { buildModelViews, buildOddsHistoryView, type ModelViews, type OddsHistoryView } from "./model-views";
import { checkOddsHistoryOnDisk, readSnapshotFiles } from "./odds-history-disk";
import { loadCarriedDelta, loadScorePrior } from "./score-prior";
import {
  STINT_BACKFILL_PER_RUN,
  addStintGame,
  backfillStints,
  loadStintDays,
  stintDayPath,
  stintGameFromSummary,
} from "./stint-collect";
import {
  FLOW_BACKFILL_BUDGET_MS,
  FLOW_FETCH_TIMEOUT_MS,
  addFlowFromSummary,
  backfillFlows,
  flowBackfillCap,
  loadFlowDays,
  writeFlowDays,
} from "./flow-collect";
import type { StintDay } from "../../src/lib/score/live-stints";
import { parseReportPdf } from "./report-pdf";
import { expectedSiteFiles, publishedSiteFiles } from "./site-files";
import { ledgerProblems } from "./verify-ledger";
import { isV4Row, SHADOW_FILE, shadowV4 } from "./v4/live-v4";
import { shadowV5FileOnDiskProblems, shadowV5FileProblems, v5ParamsProblems } from "./v5-shadow/check";
import { isV5Row, SHADOW_V5_FILE, shadowV5 } from "./v5-shadow/live-v5";
import { shadowV2mFileOnDiskProblems, shadowV2mFileProblems } from "./v2m-shadow/check";
import { inTestingFromDisk, inTestingOf, inTestingProblems } from "./v2m-shadow/in-testing";
import { isV2mRow, SHADOW_V2M_FILE, shadowV2m } from "./v2m-shadow/live-v2m";
import { shadowV2aFileOnDiskProblems, shadowV2aFileProblems } from "./v2a-shadow/check-v2a";
import { isV2aRow, SHADOW_V2A_FILE, shadowV2a } from "./v2a-shadow/live-v2a";
import { V2M_MODEL_VERSION } from "../../src/lib/season/params-v2m";
import { publishedModelAt } from "../../src/lib/season/published-model";
import { inV2mRange } from "../../src/lib/season/params-v2m-live";
import { withInTesting } from "../../src/lib/season/player-stats";
import { VIEW_FILE_LIMIT_BYTES } from "./model-views";

const SEASON = LIVE_SEASON;
const LABEL = seasonLabel(SEASON);
const STATE_PATH = path.join(LIVE_DIRECTORY, "state.json");
const LEDGER_PATH = path.join(LIVE_DIRECTORY, "ledger", `${LABEL}.jsonl`);
const SNAPSHOT_DIRECTORY = path.join(LIVE_DIRECTORY, "snapshots", LABEL);
const INJURY_DIRECTORY = path.join(LIVE_DIRECTORY, "injuries", LABEL);
const HEALTH_PATH = path.join(LIVE_DIRECTORY, "health.json");
const HEARTBEAT_PATH = path.join(LIVE_DIRECTORY, "heartbeat.json");
const HEARTBEAT_DAYS = 7;
const REPORT_DIRECTORY = path.join(LIVE_DIRECTORY, "reports", LABEL);

const MODEL: InjuryModel = {
  params: LIVE_PARAMS,
  injury: INJURY_PARAMS,
  statusTable: INJURY_STATUS_TABLE,
  survival: INJURY_SURVIVAL,
};

const nowIso = process.env.LIVE_NOW ?? new Date().toISOString();
const dryRun = process.env.LIVE_DRY_RUN === "1";
const runId = process.env.GITHUB_RUN_ID ?? "local";
const fetchJson = createFetchJson({ headers: { "user-agent": "playoff-pulse-live" } });

function log(message: string): void {
  console.log(`[live] ${message}`);
}

function readJson<T>(file: string): T | null {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf-8")) as T) : null;
}

function writeText(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf-8");
}

function readLedger(): LedgerRow[] {
  if (!fs.existsSync(LEDGER_PATH)) return [];
  return fs
    .readFileSync(LEDGER_PATH, "utf-8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as LedgerRow);
}

async function fetchFullSchedule(): Promise<SeasonGame[]> {
  const byId = new Map<string, SeasonGame>();
  for (const team of SEASON_TEAMS) {
    for (const seasonType of [2, 3, 5] as const) {
      const events = await fetchTeamSchedule(fetchJson, team.id, SEASON, seasonType);
      for (const game of parseEvents(events, SEASON).games) byId.set(game.id, game);
    }
  }
  return [...byId.values()].sort(compareGames);
}

function assertPlausibleSchedule(games: readonly SeasonGame[]): void {
  const format = seasonFormat(SEASON);
  const counts = new Map<string, number>();
  for (const game of games) {
    if (game.kind !== "regular") continue;
    if (game.status === "postponed" || game.status === "canceled") continue;
    counts.set(game.homeId, (counts.get(game.homeId) ?? 0) + 1);
    counts.set(game.awayId, (counts.get(game.awayId) ?? 0) + 1);
  }
  for (const team of SEASON_TEAMS) {
    const count = counts.get(team.id) ?? 0;
    if (count > format.gamesPerTeam) {
      throw new Error(`${team.abbreviation} has ${count} regular games, above the format's total.`);
    }
    if (count < format.gamesPerTeam - 10) {
      throw new Error(`${team.abbreviation} has only ${count} regular games on the schedule.`);
    }
  }
}

function roundValue(value: number, digits = 6): number {
  return Number(value.toFixed(digits));
}

function roundForecast(forecast: SeasonForecast): SeasonForecast {
  return {
    ...forecast,
    teams: forecast.teams.map((team) => ({
      ...team,
      rating: roundValue(team.rating, 3),
      ratingSd: roundValue(team.ratingSd, 3),
      projectedWins: roundValue(team.projectedWins, 2),
      seedProbabilities: team.seedProbabilities.map((value) => roundValue(value, 4)),
      topSix: roundValue(team.topSix, 4),
      playIn: roundValue(team.playIn, 4),
      makePlayoffs: roundValue(team.makePlayoffs, 4),
      reachSemifinals: roundValue(team.reachSemifinals, 4),
      reachConferenceFinals: roundValue(team.reachConferenceFinals, 4),
      reachFinals: roundValue(team.reachFinals, 4),
      champion: roundValue(team.champion, 4),
    })),
    sums: {
      champion: roundValue(forecast.sums.champion, 6),
      makePlayoffs: roundValue(forecast.sums.makePlayoffs, 6),
      topSix: roundValue(forecast.sums.topSix, 6),
      playIn: roundValue(forecast.sums.playIn, 6),
    },
  };
}

/**
 * Writes state when its content changed, or when the last write is getting old. A newer
 * injury report with the same content is not a change: it would deploy the site for a
 * timestamp alone.
 */
function publishState(state: LiveState): boolean {
  const existing = readJson<LiveState>(STATE_PATH);
  const comparable = (value: LiveState) =>
    JSON.stringify({
      ...value,
      generatedAt: "",
      availability: value.availability ? { ...value.availability, reportAt: "" } : null,
    });
  const publish = shouldPublishState({
    previousGeneratedAt: existing?.generatedAt ?? null,
    contentChanged: !existing || comparable(existing) !== comparable(state),
    nowIso: state.generatedAt,
  });
  if (publish) writeText(STATE_PATH, `${JSON.stringify(state)}\n`);
  return publish;
}

/**
 * The compact copies of the ledger the site fetches at request time, and the manifest
 * of content hashes it keys its cache on (src/lib/season/site-files.ts). Rewritten from
 * the files on disk after everything else, so they always match this run's ledger,
 * state and games; unchanged files are rewritten byte for byte and commit nothing.
 */
function publishSiteFiles(): void {
  const files = expectedSiteFiles(LIVE_DIRECTORY, SEASON, LABEL);
  for (const [relative, content] of files) {
    const file = path.join(LIVE_DIRECTORY, relative);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf-8") !== content) writeText(file, content);
  }
  log(`site files: ${files.size - 1} derived from the ledger, manifest updated`);
}

/**
 * Writes the model views that changed and removes any view file the run did not produce,
 * so the site never reads a view computed from older inputs than the rest. Without the
 * views (they failed), every view file but the odds history is removed. The odds history
 * is published apart, by `publishOddsHistory`.
 */
function publishModelViews(views: ModelViews | null): void {
  const files = views?.files ?? new Map<string, string>();
  const oddsHistoryPath = siteOddsHistoryPath(LABEL);
  for (const relative of publishedSiteFiles(LIVE_DIRECTORY).keys()) {
    if (relative === oddsHistoryPath) continue;
    if (isModelViewPath(relative, LABEL) && !files.has(relative)) fs.rmSync(path.join(LIVE_DIRECTORY, relative));
  }
  let written = 0;
  for (const [relative, content] of files) {
    const file = path.join(LIVE_DIRECTORY, relative);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf-8") !== content) {
      writeText(file, content);
      written += 1;
    }
  }
  log(`views: ${files.size} files, ${written} changed`);
}

/**
 * Publishes the odds history, or withdraws it, without ever throwing: an optional view must
 * not stop a run that carries seals. Called after the slate's snapshot and state.json are on
 * disk. The view is written, then checked with the very function `verify:live` runs before
 * the push (`checkOddsHistoryOnDisk`, on the same files, against state.json as written); a
 * view that check would reject, or any file error on the way, removes the file, so the
 * manifest written next does not list it and `verify:live` has nothing to reject. Returns
 * why it was not published, or null.
 */
function publishOddsHistory(view: OddsHistoryView | null): string | null {
  const file = path.join(LIVE_DIRECTORY, siteOddsHistoryPath(LABEL));
  const withdraw = () => {
    try {
      // Whatever is at the path, a directory included.
      fs.rmSync(file, { force: true, recursive: true });
    } catch (error) {
      log(`odds history could not be removed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  if (!view) {
    withdraw();
    return null;
  }
  try {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf-8") !== view.content) writeText(file, view.content);
    const written = readJson<unknown>(STATE_PATH);
    if (!written) throw new Error("state.json could not be read back");
    const check = checkOddsHistoryOnDisk(LIVE_DIRECTORY, upgradeLiveState(written), LABEL);
    if (check.published && check.problems.length === 0) return null;
    withdraw();
    return `odds history not published: ${check.published ? check.problems.slice(0, 3).join("; ") : "the file was missing after it was written"}`;
  } catch (error) {
    withdraw();
    return `odds history not published: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** Every stored report day for the live season, by ET date. */
function loadReportDays(): Map<string, LiveReportDay> {
  const days = new Map<string, LiveReportDay>();
  if (!fs.existsSync(REPORT_DIRECTORY)) return days;
  for (const file of fs.readdirSync(REPORT_DIRECTORY).sort()) {
    if (!file.endsWith(".json")) continue;
    const day = readJson<LiveReportDay>(path.join(REPORT_DIRECTORY, file));
    if (day) days.set(day.etDate, day);
  }
  return days;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function describeSeal(row: SealRow): string {
  const away = teamById(row.awayId).abbreviation;
  const home = teamById(row.homeId).abbreviation;
  const absence = row.absencePoints
    ? `, absences ${away} ${row.absencePoints.away.toFixed(1)} / ${home} ${row.absencePoints.home.toFixed(1)} pts`
    : "";
  const reference =
    row.referenceHomeWinProbability !== undefined
      ? ` (v1 ${percent(row.referenceHomeWinProbability)})`
      : "";
  const report =
    row.sealKind === undefined
      ? ""
      : row.availabilityMissing
        ? ", no report: availability missing"
        : `, report ${row.reportAt}${row.availabilityStale ? " (stale)" : ""}`;
  return `${row.modelVersion} ${row.sealKind ?? "morning"} seal ${row.gameId} ${away}@${home}: home ${percent(
    row.homeWinProbability,
  )}${reference}${absence}${report}${row.inputsIncomplete ? ", inputs incomplete" : ""}`;
}

/**
 * The title-odds history for state.json: every stored snapshot but the slate's, then the
 * run's forecast. A snapshot that cannot be read or is not a forecast (a damaged file, a
 * directory) leaves its date out and is logged: one bad display file must not stop a run
 * that carries seals. The odds history view leaves the same entries out.
 */
function loadHistoryPoints(forecast: SeasonForecast, slate: string): TeamHistoryPoint[] {
  const points: TeamHistoryPoint[] = [];
  if (fs.existsSync(SNAPSHOT_DIRECTORY)) {
    for (const file of fs.readdirSync(SNAPSHOT_DIRECTORY).sort()) {
      const date = file.replace(".json", "");
      if (date === slate) continue;
      try {
        const snapshot = readJson<SeasonForecast>(path.join(SNAPSHOT_DIRECTORY, file));
        if (!snapshot) continue;
        points.push({
          date,
          champion: Object.fromEntries(snapshot.teams.map((team) => [team.teamId, team.champion])),
        });
      } catch (error) {
        log(`snapshot ${file} left out of the title-odds history: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  points.push({
    date: slate,
    champion: Object.fromEntries(forecast.teams.map((team) => [team.teamId, team.champion])),
  });
  return points;
}

async function main(): Promise<void> {
  const slate = slateDateAt(nowIso);
  log(`now ${nowIso}, slate ${slate}, run ${runId}${dryRun ? ", dry run" : ""}`);
  // The published model (src/lib/season/published-model.ts): v2 before V2M_PUBLISH_ET_DATE,
  // exactly as before; v2m from it. v2 and v1 seal on unchanged either way.
  const published = publishedModelAt(slate);
  const v2mPublished = published.modelVersion === V2M_MODEL_VERSION;
  if (v2mPublished) log(`published model: ${published.modelVersion} (v2 and v1 seal beside it)`);

  // Standings first: results fetched afterward can only be ahead of them.
  const standings = await fetchStandings(fetchJson, SEASON);

  const previousState = readJson<LiveState>(STATE_PATH);
  const stored = readJson<SeasonGame[]>(gamesPath(SEASON)) ?? [];
  const games = new Map(stored.map((game) => [game.id, game]));

  // The full schedule is refreshed daily. It is authoritative for future games, so
  // a rescheduled game replaces its old entry.
  const needsFullRefresh =
    stored.length === 0 || previousState?.scheduleRefreshedEtDate !== slate;
  if (needsFullRefresh) {
    const schedule = await fetchFullSchedule();
    assertPlausibleSchedule(schedule);
    const finals = stored.filter((game) => game.status === "final");
    const fresh = new Set(schedule.filter((game) => game.status === "final").map((game) => game.id));
    const lost = finals.filter((game) => !fresh.has(game.id));
    if (lost.length > 0) {
      throw new Error(`Schedule refresh lost ${lost.length} final game(s): ${lost[0].id}.`);
    }
    games.clear();
    for (const game of schedule) games.set(game.id, game);
    log(`full schedule refreshed: ${schedule.length} games`);
  }

  const scoreboardRows: ScoreboardRow[] = [];
  for (const offset of [-2, -1, 0, 1]) {
    scoreboardRows.push(
      ...(await fetchScoreboardRows(fetchJson, addDays(slate, offset), SEASON)),
    );
  }
  for (const row of scoreboardRows) games.set(row.game.id, row.game);
  const seasonGames = [...games.values()].sort(compareGames);
  assertPlausibleSchedule(seasonGames);

  const phase = detectPhase(seasonGames, SEASON);
  const observed = phase === "regular-season" ? undefined : buildObservedPostseason(seasonGames);
  const postseasonStarted = seasonGames.some(
    (game) =>
      (game.kind === "play-in" || game.kind === "playoff") &&
      (game.status === "final" || game.status === "in-progress"),
  );
  log(`phase: ${phase}`);
  // Once the regular season ends and before the play-in changes ESPN's seeds, ours
  // must match exactly.
  if (phase !== "regular-season" && !postseasonStarted) {
    const seedProblems = crossCheckSeeds(standings, seasonGames);
    if (seedProblems.length > 0) {
      throw new Error(`Seed cross-check failed: ${seedProblems.join("; ")}`);
    }
  }

  const crossCheck = crossCheckStandings(standings, seasonGames, slate);
  if (crossCheck.failures.length > 0) {
    throw new Error(`Standings cross-check failed: ${crossCheck.failures.join("; ")}`);
  }
  for (const note of crossCheck.lagNotes) log(`cross-check: ${note}`);

  const history = loadHistory(SEASON - 1).sort(compareGames);
  const notes: HealthNote[] = [];

  // Availability first: box scores for new finals, then the injury report for the slate.
  // Both are validated before anything is sealed, and written only at the end.
  const liveBox = loadLiveBoxScores(SEASON);
  const boxRun = await collectBoxScores(liveBox, seasonGames, fetchJson);
  log(
    `box scores: ${boxRun.added.length} stored, ${boxRun.failed.length} failed, ${boxRun.waiting} still missing`,
  );
  for (const failure of boxRun.failed) {
    log(`box score ${failure.gameId} not stored: ${failure.problem}`);
    notes.push({
      level: "warning",
      message: `The box score for game ${failure.gameId} could not be stored (${failure.problem}). Its margin updates ratings unadjusted until a later run stores it.`,
    });
  }
  if (boxRun.waiting > boxRun.failed.length) {
    notes.push({
      level: "info",
      message: `${boxRun.waiting - boxRun.failed.length} final game(s) are waiting for a box score; a few are fetched each run.`,
    });
  }

  const slateGames = seasonGames.filter(
    (game) => game.etDate === slate && game.status !== "postponed" && game.status !== "canceled",
  );
  const reportDays = loadReportDays();
  let reportDay = reportDays.get(slate) ?? loadReportDay(LABEL, slate);
  let reportChanged = false;
  let chosen: ChosenReport;
  // The next ET date with games is fetched for too: the NBA lists the next day's games on
  // the evening report. One download serves both slates, each cut and validated with its
  // own games. The current slate leads exactly as it always did, so the report a seal
  // uses is chosen by the same rule from the same downloads; the next slate's day file
  // only gains reports, at or before now, that it would otherwise have fetched later.
  const slateActive = slateGames.some((game) => game.status === "scheduled" || game.status === "in-progress");
  const next = nextGameDate(seasonGames, slate);
  const nextActive = next !== null && next.games.some((game) => game.status === "scheduled");
  let nextDay = next ? (reportDays.get(next.etDate) ?? null) : null;
  let nextChanged = false;
  let nextSucceeded = false;
  let slateSucceeded = false;
  if (slateActive || nextActive) {
    const refresh = await refreshReportSlates({
      nowIso,
      slates: [
        ...(slateActive ? [{ etDate: slate, games: slateGames, day: reportDay }] : []),
        ...(next && nextActive ? [{ etDate: next.etDate, games: next.games, day: nextDay }] : []),
      ],
      parse: parseReportPdf,
    });
    for (const line of refresh.log) log(line);
    for (const result of refresh.slates) {
      if (result.etDate === slate) {
        reportDay = result.day;
        reportChanged = result.changed;
        slateSucceeded = result.succeeded;
      } else {
        nextDay = result.day;
        nextChanged = result.changed;
        nextSucceeded = result.succeeded;
      }
    }
  }
  if (slateActive) {
    chosen = chooseReport(reportDay, slateSucceeded, nowIso);
  } else {
    // Nothing left to seal on this slate, so no report is needed.
    const latest = latestReport(reportDay, etWallClockOf(nowIso));
    chosen = { at: latest?.at ?? null, report: latest?.report ?? null, stale: false, missing: false };
  }
  if (reportDay) reportDays.set(slate, reportDay);
  log(
    `availability: ${
      chosen.missing
        ? "no usable report under 24 hours old, absences are zero"
        : chosen.at
          ? `report ${chosen.at}${chosen.stale ? ", stale: this run could not read a newer one" : ""}`
          : "no report needed"
    }`,
  );
  if (chosen.stale) {
    notes.push({
      level: "warning",
      message: `This run could not read the latest NBA injury report, so it uses the one from ${chosen.at} ET and flags anything it seals.`,
    });
  }
  if (chosen.missing) {
    notes.push({
      level: "warning",
      message: "No usable NBA injury report under 24 hours old: anything sealed now has no absences in it and says so.",
    });
  }

  const live = loadLiveAvailability(SEASON, liveBox, seasonGames, (etDate) => reportDays.get(etDate) ?? null);
  const reportPoint =
    chosen.report && chosen.at
      ? toReportPoint(chosen.report, chosen.at, (teamId, printed) => live.resolve(SEASON, teamId, printed))
      : null;
  if (reportPoint) {
    const unresolved = reportPoint.rows
      .map((row, index) => (row.athleteId === null ? reportPoint.printed[index] : null))
      .filter((name): name is string => name !== null);
    if (unresolved.length > 0) {
      log(`report names not matched (counted as zero): ${unresolved.join("; ")}`);
    }
  }
  const reportInUse = { point: chosen.missing ? null : reportPoint, stale: chosen.stale, missing: chosen.missing };
  const injuryReportProblem = reportProblem({
    day: reportDay,
    chosen,
    scheduledTips: slateGames.filter((game) => game.status === "scheduled").map((game) => game.tipUtc),
    nowIso,
    names: {
      rows: reportPoint?.rows.length ?? 0,
      unresolved: reportPoint?.rows.filter((row) => row.athleteId === null).length ?? 0,
    },
  });
  if (injuryReportProblem) log(`report problem: ${injuryReportProblem}`);

  // Ledger: seals, then misses, then results. Rows are only ever appended.
  // v4's, v5's, v2m's and v2a's shadow rows (registration-v4.md, W1; registration-v5.md,
  // registration-v2m.md and registration-v2a.md, "Wiring as built") never reach v1's or v2's
  // path: everything below reads the ledger without them, exactly as before v4.
  const ledgerAll = readLedger();
  const ledger = ledgerAll.filter((row) => !isV4Row(row) && !isV5Row(row) && !isV2mRow(row) && !isV2aRow(row));
  const marketById = new Map<string, MarketReference | null>(
    scoreboardRows.map((row) => [row.game.id, row.market]),
  );
  const marketFor = (gameId: string) => marketById.get(gameId) ?? null;
  // v1 keeps sealing its own morning rows exactly as before.
  const referenceSeals = sealGames(
    decideSeals(seasonGames, sealedGameIds(ledger, REFERENCE_MODEL_VERSION, "morning"), nowIso),
    {
      history,
      seasonGames,
      params: LIVE_PARAMS,
      modelVersion: REFERENCE_MODEL_VERSION,
      runId,
      nowIso,
      marketFor,
    },
  );
  const injuryDecisions: InjurySealDecision[] = [
    ...decideSeals(seasonGames, sealedGameIds(ledger, LIVE_MODEL_VERSION, "morning"), nowIso, "morning").map(
      (decision) => ({ ...decision, kind: "morning" as const }),
    ),
    ...(reportInUse.point
      ? decideReissues(seasonGames, ledger, nowIso, LIVE_MODEL_VERSION, slate).map((decision) => ({
          ...decision,
          kind: "reissued" as const,
        }))
      : []),
    ...decideSeals(seasonGames, sealedGameIds(ledger, LIVE_MODEL_VERSION, "final"), nowIso, "final").map(
      (decision) => ({ ...decision, kind: "final" as const }),
    ),
  ];
  const injurySeals = sealInjuryGames(injuryDecisions, {
    history,
    seasonGames,
    model: MODEL,
    modelVersion: LIVE_MODEL_VERSION,
    referenceModelVersion: REFERENCE_MODEL_VERSION,
    runId,
    nowIso,
    source: live.source,
    report: reportInUse,
    nameOf: live.nameOf,
    marketFor,
  });
  for (const row of [...referenceSeals, ...injurySeals]) {
    log(`${dryRun ? "dry run, would write " : ""}${describeSeal(row)}`);
  }
  const seals: SealRow[] = dryRun ? [] : [...referenceSeals, ...injurySeals];
  const afterSeals: LedgerRow[] = [...ledger, ...seals];
  const missed = dryRun
    ? []
    : [
        ...decideMissed(seasonGames, afterSeals, nowIso, REFERENCE_MODEL_VERSION),
        ...decideMissed(seasonGames, afterSeals, nowIso, LIVE_MODEL_VERSION),
      ];
  const afterMissed: LedgerRow[] = [...afterSeals, ...missed];
  const results = dryRun ? [] : decideResults(seasonGames, afterMissed, nowIso);
  const newRows: LedgerRow[] = [...seals, ...missed, ...results];
  const fullLedger: LedgerRow[] = [...afterMissed, ...results];
  // The rows this run writes, or in a dry run would write, must pass the ledger rules
  // before anything is written.
  const problems = ledgerProblems(dryRun ? [...ledger, ...referenceSeals, ...injurySeals] : fullLedger);
  if (problems.length > 0) throw new Error(`Ledger rows failed validation: ${problems.join("; ")}`);
  log(`ledger: ${seals.length} sealed, ${missed.length} missed, ${results.length} results`);

  // Published ratings are full strength and include everything final so far. The run's
  // report is the latest word on teams whose game today has not finished.
  // The published model's replay: v2's engine and model before V2M_PUBLISH_ET_DATE (the same
  // functions as ever), v2m's from it.
  const engine = published.engine;
  const display = engine.replayFullStrength([...history, ...seasonGames], published.model, live.source, {
    asOfEtDate: slate,
  });
  engine.forgetEarlierSeasonReports(display.tracker, seasonGames, live.source);
  engine.applyLatestReport(
    display.tracker,
    reportInUse.point,
    slateGames
      .filter((game) => game.status !== "final")
      .flatMap((game) => [game.homeId, game.awayId]),
  );
  // Policy revision 4 (absence-adjustments.ts): the engine's current absences without
  // players whose latest report listing is with another team, and with not-expected-back
  // players charged to the end of the season. The season odds, the state's absences,
  // projections and team injury lists all take this one list; seals never read it.
  // A listing is read across this season's stored report points (every game's morning and
  // final point) and the run's report, so a move holds between slates and when the new
  // team's newest report omits him (2026-12-09 correction).
  // The current absences are the published engine's, valued with its own model: v2's before
  // V2M_PUBLISH_ET_DATE (the same call as before), v2m's from it. The spread reads only the
  // rows, so `seasonAvailabilityFrom` serves both.
  const lastAppearance = lastAppearances(seasonGames, live.source.boxScores);
  const absenceAdjustment = adjustAbsences(engine.currentAbsences(display.tracker, published.model.injury, published.model.survival), {
    listings: latestListings(
      [
        ...seasonGames.flatMap((game) => {
          const availability = live.source.availability(game.id);
          return [availability?.morning, availability?.final];
        }),
        reportInUse.point,
      ],
      lastAppearance,
    ),
    pending: pendingRegularGames(seasonGames),
    lastAppearance,
  });
  for (const row of absenceAdjustment.moved) {
    log(`absences: ${live.nameOf(row.athleteId) ?? row.athleteId} no longer counted for team ${row.teamId}: his latest report listing is team ${row.listedBy.join(", ")}'s`);
  }
  for (const entry of absenceAdjustment.applied) {
    log(`absences: ${live.nameOf(entry.athleteId) ?? entry.athleteId} not expected back, charged for the rest of the season`);
  }
  for (const entry of absenceAdjustment.idle) {
    log(`absences: not-expected-back ${live.nameOf(entry.athleteId) ?? entry.athleteId} is not a current absence of team ${entry.teamId}; nothing to apply`);
  }
  for (const entry of absenceAdjustment.lapsed) {
    log(`absences: not-expected-back ${live.nameOf(entry.athleteId) ?? entry.athleteId} lapsed: in a box score on ${entry.appearedEtDate}; remove the entry`);
  }
  const availability = seasonAvailabilityFrom(absenceAdjustment.current, seasonGames);
  const forecast = roundForecast(
    simulateSeason({
      season: SEASON,
      phase,
      observed,
      games: seasonGames,
      state: display.state,
      params: LIVE_PARAMS,
      asOfEtDate: slate,
      lastGameEtDate: display.lastGameEtDate,
      iterations: LIVE_SIMULATION_ITERATIONS,
      uncertaintyScale: SIMULATOR_UNCERTAINTY_SCALE,
      absences: availability.simulation,
    }),
  );
  const absences = labelPublishedAbsences(
    engine.publishAbsences(availability.current, display.tracker, live.nameOf),
    absenceAdjustment.applied,
  );
  const absencePoints = Object.fromEntries(
    SEASON_TEAMS.map((team) => [team.id, roundValue(availability.absencePoints[team.id], 3)]),
  );
  const currentRatings = Object.fromEntries(
    forecast.teams.map((team) => [team.teamId, roundValue(team.rating - absencePoints[team.teamId], 3)]),
  );
  log(`absences: ${absences.length} players out across ${new Set(absences.map((row) => row.teamId)).size} teams`);

  const ratings = toRatingState(display.state);
  const roundedRatings = {
    mean: ratings.mean.map((value) => roundValue(value)),
    cov: ratings.cov.map((value) => roundValue(value)),
  };
  const stuck = stuckGames(seasonGames, slate);
  for (const game of stuck) {
    notes.push({
      level: "warning",
      message: `Game ${game.id} from ${game.etDate} never went final, and is excluded until it does.`,
    });
  }

  const priorSeasons = history.filter(
    (game) =>
      game.season >= SEASON - 10 && game.kind === "regular" && !game.neutral && game.status === "final",
  );
  const priorHomeWinRate =
    priorSeasons.filter((game) => (game.homeScore as number) > (game.awayScore as number)).length /
    priorSeasons.length;

  const windowFirst = addDays(slate, -1);
  const windowLast = addDays(slate, 1);
  const nextSlate = seasonGames.find(
    (game) =>
      game.etDate >= slate && (game.status === "scheduled" || game.status === "in-progress"),
  );

  const records = {
    [LIVE_MODEL_VERSION]: summarizeRecord(fullLedger, LIVE_MODEL_VERSION, priorHomeWinRate, {
      finalSeals: true,
    }),
    [REFERENCE_MODEL_VERSION]: summarizeRecord(fullLedger, REFERENCE_MODEL_VERSION, priorHomeWinRate, {
      finalSeals: false,
    }),
  };

  const state: LiveState = {
    schemaVersion: 2,
    season: SEASON,
    seasonLabel: LABEL,
    modelVersion: published.modelVersion,
    referenceModelVersion: REFERENCE_MODEL_VERSION,
    // Additive, only once v2m is published: the versions sealing beside it, v2 first.
    ...(published.referenceModelVersions ? { referenceModelVersions: published.referenceModelVersions } : {}),
    paramsHash: injuryModelHash(published.model),
    generatedAt: nowIso,
    scheduleRefreshedEtDate: needsFullRefresh
      ? slate
      : (previousState?.scheduleRefreshedEtDate ?? slate),
    ratingsThroughUtc: display.ratingsThroughUtc,
    ratingsHash: ratingsHash(ratings),
    teamOrder: SEASON_TEAMS.map((team) => team.id),
    ratings: roundedRatings,
    teamGameDates: teamGameDatesAround(seasonGames, slate),
    params: LIVE_PARAMS,
    injury: { params: published.model.injury, statusTable: published.model.statusTable, survival: published.model.survival },
    availability: { reportAt: chosen.at, stale: chosen.stale, missing: chosen.missing },
    absences,
    absencePoints,
    currentRatings,
    slateEtDate: slate,
    nextSlateEtDate: nextSlate?.etDate ?? null,
    ledgerStartedAt: fullLedger.reduce<string | null>(
      (earliest, row) =>
        row.type === "seal" && (earliest === null || row.issuedAt < earliest)
          ? row.issuedAt
          : earliest,
      null,
    ),
    seals: sealsByGame(fullLedger, windowFirst, windowLast),
    forecast,
    record: records[LIVE_MODEL_VERSION],
    records,
    history: loadHistoryPoints(forecast, slate),
    notes,
  };

  // Model views for the site: projections with the injury term for the next seven days,
  // each team's injury list for its next game, and player files from the full box-score
  // store. None of it is a model input, a seal or part of the record. A failure here is
  // logged and publishes no views, and never costs a seal.
  let playerDays = new Map<string, PlayerGamesDay>();
  let playerRun: Awaited<ReturnType<typeof collectPlayerGames>> = {
    added: [],
    changedDates: [],
    failed: [],
    waiting: 0,
    requests: 0,
    summaryProblems: [],
  };
  let views: ModelViews | null = null;
  let viewsProblem: string | null = null;
  // The 548 score (display only, never a forecast input) reads its prior and its carried
  // on-court δ from the code checkout. Without the prior the index is published with every
  // score null; without the δ or the stints, with box scores alone. health.json says why
  // (`scoreProblem`); seals and the other views are unaffected.
  const scorePrior = loadScorePrior(SEASON);
  const scoreCarried = loadCarriedDelta(SEASON);
  let scoreProblem: string | null = null;
  // The 548 score's stints (display only): built from the summary each new game's player
  // lines come from, plus a small backfill of stored games without them inside the same
  // request cap and time budget. Every step is caught here, so stints never fail the job,
  // never cost a game its player lines, and never stop the views.
  let stintDays: Map<string, StintDay> | null = null;
  let stintProblem: string | null = null;
  const stintChanged = new Set<string>();
  try {
    stintDays = loadStintDays(LABEL);
  } catch (error) {
    stintProblem = `stints unreadable: ${error instanceof Error ? error.message : String(error)}`;
    log(`548 score stints not used this run, seals and views unaffected: ${stintProblem}`);
  }
  // How each finished game's score moved, for the site's charts (display only, scripts/live/
  // flow-collect.ts): from the same summary, in guards of its own, so it never costs a game its
  // player lines or its stints, never stops the views and never fails the job. What goes wrong
  // is logged and named in health.json's `flowProblem`, which opens no issue.
  let flows: ReturnType<typeof loadFlowDays> = { days: new Map(), unusable: [], problems: [] };
  const flowChanged = new Set<string>();
  const flowProblems: string[] = [];
  const noteFlowProblem = (what: string, error: unknown) =>
    flowProblems.push(`${what}: ${error instanceof Error ? error.message : String(error)}`);
  try {
    flows = loadFlowDays(LIVE_DIRECTORY, LABEL);
    flowProblems.push(...flows.problems);
  } catch (error) {
    noteFlowProblem("stored flows not read", error);
  }
  let stintRequests = 0;
  try {
    playerDays = loadPlayerDays(LABEL);
    const started = Date.now();
    const stintRejected: string[] = [];
    playerRun = await collectPlayerGames(playerDays, seasonGames, timedFetchJson(), {
      onSummary: (game, payload) => {
        try {
          if (!stintDays) return;
          const stored = stintGameFromSummary(payload, game);
          stintChanged.add(addStintGame(stintDays, stored));
          if (stored.stints === null) stintRejected.push(`${game.id} (${stored.audit.rejected})`);
        } finally {
          // Whatever became of the stints, and without a throw of its own.
          try {
            const flow = addFlowFromSummary(flows.days, game, payload, stintDays?.get(game.etDate)?.games[game.id]);
            flowChanged.add(game.etDate);
            if (flow.rejected) log(`score flow ${game.id} rejected: ${flow.rejected}`);
          } catch (error) {
            noteFlowProblem(`flow of game ${game.id} not built`, error);
          }
        }
      },
    });
    log(
      `player lines: ${playerRun.added.length} games stored in ${((Date.now() - started) / 1000).toFixed(1)}s, ${playerRun.failed.length} failed, ${playerRun.waiting} still missing`,
    );
    for (const failure of playerRun.failed) log(`player lines ${failure.gameId} not stored: ${failure.problem}`);
    for (const failure of playerRun.summaryProblems) log(`548 score stints ${failure.gameId} not built: ${failure.problem}`);
    if (stintDays) {
      try {
        const backfill = await backfillStints({
          stintDays,
          playerDays,
          games: seasonGames,
          fetchJson: timedFetchJson(),
          // Together with the player lines, never more summary requests or time than before.
          maxRequests: Math.min(STINT_BACKFILL_PER_RUN, PLAYER_GAMES_PER_RUN - playerRun.requests),
          deadline: started + PLAYER_GAMES_BUDGET_MS,
        });
        stintRequests = backfill.requests;
        for (const etDate of backfill.changedDates) stintChanged.add(etDate);
        for (const rejected of backfill.rejected) stintRejected.push(`${rejected.gameId} (${rejected.reason})`);
        for (const failure of backfill.failed) log(`548 score stints ${failure.gameId} not fetched: ${failure.problem}`);
        log(
          `548 score stints: ${playerRun.added.length - playerRun.summaryProblems.length} with new games, ${backfill.added.length} backfilled ` +
            `(${backfill.requests} requests), ${stintRejected.length} rejected, ${backfill.waiting} stored games still without stints`,
        );
      } catch (error) {
        log(`548 score stint backfill stopped, seals and views unaffected: ${error instanceof Error ? error.message : String(error)}`);
      }
      for (const rejected of stintRejected) log(`548 score stints rejected: ${rejected}`);
    }
    try {
      const flowStarted = Date.now();
      const flowRun = await backfillFlows({
        flowDays: flows.days,
        stintDays,
        playerDays,
        games: seasonGames,
        slate,
        fetchJson: timedFetchJson(FLOW_FETCH_TIMEOUT_MS),
        // Out of what the player lines and the stints left of the run's requests and time, and
        // nothing at all when this run seals or a game is about to tip.
        maxRequests: flowBackfillCap({
          seals: referenceSeals.length + injurySeals.length,
          games: seasonGames,
          nowIso,
          requestsLeft: PLAYER_GAMES_PER_RUN - playerRun.requests - stintRequests,
        }),
        deadline: Math.min(started + PLAYER_GAMES_BUDGET_MS, flowStarted + FLOW_BACKFILL_BUDGET_MS),
      });
      for (const etDate of flowRun.changedDates) flowChanged.add(etDate);
      for (const failure of flowRun.failed) log(`score flow ${failure.gameId} not read: ${failure.problem}`);
      for (const rejected of flowRun.rejected) log(`score flow ${rejected.gameId} rejected: ${rejected.reason}`);
      log(
        `score flows: ${playerRun.added.length} with new games, ${flowRun.read.length} backfilled (${flowRun.requests} requests), ` +
          `${flowRun.seeded} from stored lineup changes, ${flowRun.waiting} still waiting for their plays, in ${((Date.now() - flowStarted) / 1000).toFixed(1)}s`,
      );
    } catch (error) {
      noteFlowProblem("backfill stopped", error);
    }
    const nextReport =
      next && nextDay ? chooseReport(nextDay, nextSucceeded, nowIso) : null;
    views = buildModelViews({
      season: SEASON,
      seasonLabel: LABEL,
      modelVersion: published.modelVersion,
      games: seasonGames,
      slate,
      state,
      model: published.model,
      // Only once v2m is published: before, the views call v2's functions exactly as before.
      ...(v2mPublished ? { engine } : {}),
      tracker: display.tracker,
      current: availability.current,
      absenceAdjustment,
      slateReport:
        reportInUse.point && chosen.at && reportDay
          ? { etDate: slate, point: reportInUse.point, stale: chosen.stale, file: reportDay.reports[chosen.at]?.file ?? null }
          : null,
      nextReport:
        next && nextReport && !nextReport.missing && nextReport.report && nextReport.at
          ? {
              etDate: next.etDate,
              point: toReportPoint(nextReport.report, nextReport.at, (teamId, printed) => live.resolve(SEASON, teamId, printed)),
              stale: nextReport.stale,
              file: nextReport.report.file,
            }
          : null,
      reportDays: (etDate) => reportDays.get(etDate) ?? (etDate === slate ? reportDay : null),
      resolve: (teamId, printed) => live.resolve(SEASON, teamId, printed),
      nameOf: live.nameOf,
      playerDays: [...playerDays.values()],
      ledger: fullLedger,
      scorePrior: scorePrior.prior,
      scorePriorProblem: scorePrior.problem,
      scoreCarried: scoreCarried.carried,
      scoreCarriedProblem: scoreCarried.problem,
      stintDays: stintDays ? [...stintDays.values()] : null,
      stintProblem,
    });
    scoreProblem = views.scoreProblem;
    if (scoreProblem) log(`548 score not fully published, views and seals unaffected: ${scoreProblem}`);
    if (views.score.onCourt) {
      const { checkpoint, rows, stintGames, firstGame } = views.score.onCourt;
      log(
        `548 score: ${views.score.model}, on-court part ${checkpoint ? `from the ${checkpoint} checkpoint (${stintGames} games, ${rows} stints)` : `carried (first checkpoint ${firstGame ? "after" : "once"} the season's first game${firstGame ? ` ${firstGame}` : " is stored"})`}`,
      );
    }
    log(
      `views: ${views.projections.games.length} projections through ${views.projections.throughEtDate}, ${views.players.index.players.length} players, ${views.players.teams.size} team files`,
    );
  } catch (error) {
    viewsProblem = error instanceof Error ? error.message : String(error);
    views = null;
    log(`views not published, seals unaffected: ${viewsProblem}`);
  }

  // The odds history (display only, never a model input, never scored): every team's season
  // odds by ET date, from the stored snapshots and this run's forecast. In its own guard
  // after the other views, so it never stops them, never costs a seal and never fails the
  // job: a failure publishes no odds history this run and says why in `viewsProblem`, and
  // a snapshot it cannot use leaves that date out and is reported there too.
  let oddsHistory: OddsHistoryView | null = null;
  let oddsHistoryProblem: string | null = null;
  try {
    oddsHistory = buildOddsHistoryView({
      season: SEASON,
      seasonLabel: LABEL,
      slate,
      forecast,
      history: state.history,
      snapshots: readSnapshotFiles(SNAPSHOT_DIRECTORY),
    });
    // A stored snapshot the view cannot use is left out and recorded in health.json's
    // `oddsHistorySkipped`. It is not a views problem: the view is published, and a
    // snapshot that stays unusable would otherwise open an issue every slate.
    if (oddsHistory.skipped.length > 0) {
      log(
        `odds history published without ${oddsHistory.skipped.length} stored snapshot(s): ${oddsHistory.skipped
          .slice(0, 5)
          .map((skip) => `${skip.name} (${skip.reason})`)
          .join("; ")}`,
      );
    }
    log(`odds history: ${oddsHistory.file.dates.length} dates, ${Buffer.byteLength(oddsHistory.content)} bytes`);
  } catch (error) {
    oddsHistory = null;
    oddsHistoryProblem = `odds history not published: ${error instanceof Error ? error.message : String(error)}`;
    log(`${oddsHistoryProblem}; seals and the other views unaffected`);
  }

  // v4, the shadow model (registration-v4.md, W1 to W3): last, in its own guard. A failure
  // here writes no v4 row, keeps the previous shadow file and sets `shadowProblem` in
  // health.json; v1's and v2's rows, the record, the state and the views are already fixed.
  let v4Rows: LedgerRow[] = [];
  let shadowContent: string | null = null;
  let shadowProblem: string | null = null;
  try {
    const started = Date.now();
    const v4 = shadowV4({
      season: SEASON,
      seasonLabel: LABEL,
      slate,
      nowIso,
      runId,
      phase,
      observed,
      history,
      seasonGames,
      ledger: [...ledgerAll, ...newRows],
      report: reportInUse,
      source: live.source,
      nameOf: live.nameOf,
      playerDays: playerDays.size > 0 ? playerDays.values() : loadPlayerDays(LABEL).values(),
      marketFor,
      priorHomeWinRate,
    });
    for (const row of v4.seals) log(`${dryRun ? "dry run, would write " : ""}shadow ${describeSeal(row)}`);
    const rows: LedgerRow[] = dryRun ? [] : [...v4.seals, ...v4.missed];
    const v4Problems = ledgerProblems([...ledgerAll, ...newRows, ...(dryRun ? v4.seals : rows)]);
    if (v4Problems.length > 0) throw new Error(`v4 rows failed validation: ${v4Problems.join("; ")}`);
    v4Rows = rows;
    shadowContent = v4.shadow ? `${JSON.stringify(v4.shadow)}\n` : null;
    if (v4.shadow) log(`shadow v4: ${v4.seals.length} sealed, ${v4.missed.length} missed, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  } catch (error) {
    shadowProblem = error instanceof Error ? error.message : String(error);
    v4Rows = [];
    shadowContent = null;
    log(`shadow v4 not written, v1 and v2 unaffected: ${shadowProblem}`);
  }

  // v5, the second shadow model (registration-v5.md, "Wiring as built"): after v4, in its own
  // guard. A failure of any kind writes no v5 row, keeps the previous shadow-v5.json and sets
  // `shadowV5Problem` in health.json; v1's, v2's and v4's rows and everything published are
  // already fixed, and a v4 failure does not stop it. Before anything is kept, the rows go
  // through the ledger rules and the file through `verify:live`'s own v5 check
  // (scripts/live/v5-shadow/check.ts), on exactly the ledger and the bytes this run writes.
  let v5Rows: LedgerRow[] = [];
  let shadowV5Content: string | null = null;
  let shadowV5Problem: string | null = null;
  try {
    const started = Date.now();
    const before = [...ledgerAll, ...newRows, ...v4Rows];
    const v5 = shadowV5({
      season: SEASON,
      seasonLabel: LABEL,
      slate,
      nowIso,
      runId,
      phase,
      observed,
      history,
      seasonGames,
      ledger: before,
      report: reportInUse,
      source: live.source,
      nameOf: live.nameOf,
      playerDays: playerDays.size > 0 ? playerDays.values() : loadPlayerDays(LABEL).values(),
      marketFor,
      priorHomeWinRate,
    });
    for (const row of v5.seals) log(`${dryRun ? "dry run, would write " : ""}shadow v5 ${describeSeal(row)}`);
    const rows: LedgerRow[] = [...v5.seals, ...v5.missed];
    // The ledger as this run leaves it (in a dry run, as it would): the rules apply to it.
    const after = [...before, ...rows];
    const v5Problems = [...ledgerProblems(after), ...v5ParamsProblems()];
    if (v5Problems.length > 0) throw new Error(`v5 rows failed validation: ${v5Problems.join("; ")}`);
    const content = v5.shadow ? `${JSON.stringify(v5.shadow)}\n` : null;
    if (content) {
      const fileProblems = shadowV5FileProblems(JSON.parse(content), after);
      if (fileProblems.length > 0) throw new Error(`shadow-v5.json failed its check: ${fileProblems.join("; ")}`);
    }
    // A dry run writes no row, so it keeps the previous file too: the file on disk always
    // matches the ledger on disk.
    v5Rows = dryRun ? [] : rows;
    shadowV5Content = dryRun ? null : content;
    if (v5.shadow) log(`shadow v5: ${v5.seals.length} sealed, ${v5.missed.length} missed, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  } catch (error) {
    shadowV5Problem = error instanceof Error ? error.message : String(error);
    v5Rows = [];
    shadowV5Content = null;
    log(`shadow v5 not written, v1, v2 and v4 unaffected: ${shadowV5Problem}`);
  }

  // v2m, the shadow model with a new rule for expected minutes (registration-v2m.md, "Wiring as
  // built"): last, after v5, in its own guard. A failure of any kind writes no v2m row, keeps the
  // previous shadow-v2m.json and sets `shadowV2mProblem` in health.json; every other model's rows
  // and everything published are already fixed, and a v4 or v5 failure does not stop it. Its
  // seals are v2's seal rules on its own replay (one replay per sealed ET date, plus v1's number
  // at the same instant, as v2's seals). Before anything is kept, the rows go through the ledger
  // rules and the file through `verify:live`'s own v2m check, on exactly the ledger and bytes this
  // run writes.
  let v2mRows: LedgerRow[] = [];
  let shadowV2mContent: string | null = null;
  let shadowV2mProblem: string | null = null;
  try {
    const started = Date.now();
    const before = [...ledgerAll, ...newRows, ...v4Rows, ...v5Rows];
    const v2m = shadowV2m({
      season: SEASON,
      seasonLabel: LABEL,
      slate,
      nowIso,
      runId,
      history,
      seasonGames,
      ledger: before,
      report: reportInUse,
      source: live.source,
      nameOf: live.nameOf,
      marketFor,
      priorHomeWinRate,
      published: v2mPublished,
    });
    for (const row of v2m.seals) log(`${dryRun ? "dry run, would write " : ""}${v2mPublished ? "" : "shadow "}v2m ${describeSeal(row)}`);
    const rows: LedgerRow[] = [...v2m.seals, ...v2m.missed];
    // The ledger as this run leaves it (in a dry run, as it would): the rules apply to it.
    const after = [...before, ...rows];
    const v2mProblems = ledgerProblems(after);
    if (v2mProblems.length > 0) throw new Error(`v2m rows failed validation: ${v2mProblems.join("; ")}`);
    const content = v2m.shadow ? `${JSON.stringify(v2m.shadow)}\n` : null;
    if (content) {
      const fileProblems = shadowV2mFileProblems(JSON.parse(content), after);
      if (fileProblems.length > 0) throw new Error(`shadow-v2m.json failed its check: ${fileProblems.join("; ")}`);
    }
    // A dry run writes no row, so it keeps the previous file too: the file on disk always
    // matches the ledger on disk.
    v2mRows = dryRun ? [] : rows;
    shadowV2mContent = dryRun ? null : content;
    if (v2m.shadow) log(`shadow v2m: ${v2m.seals.length} sealed, ${v2m.missed.length} missed, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  } catch (error) {
    // Once v2m is the published model its seals are the published forecast: a failure fails the
    // run before anything is written, as a failure of v2's seals always has, and the last good
    // state stays up.
    if (v2mPublished) throw error;
    shadowV2mProblem = error instanceof Error ? error.message : String(error);
    v2mRows = [];
    shadowV2mContent = null;
    log(`shadow v2m not written, v1, v2, v4 and v5 unaffected: ${shadowV2mProblem}`);
  }
  const noteV2mProblem = (note: string) => {
    shadowV2mProblem = shadowV2mProblem ? `${shadowV2mProblem}; ${note}` : note;
    log(`shadow v2m: ${note}`);
  };

  // v2a, the shadow model with status weights banded by expected minutes (registration-v2a.md,
  // "Wiring as built"): last, after v2m, in its own guard, exactly as v2m's. A failure of any
  // kind writes no v2a row, keeps the previous shadow-v2a.json and sets `shadowV2aProblem` in
  // health.json; every other model's rows (v2m's included) and everything published are already
  // fixed, and a v4, v5 or v2m failure does not stop it. Its seals are v2's seal rules on its own
  // replay (v2m's engine and injury parameters, v2a's banded table). Before anything is kept, the
  // rows go through the ledger rules and the file through `verify:live`'s own v2a check, on
  // exactly the ledger and bytes this run writes.
  let v2aRows: LedgerRow[] = [];
  let shadowV2aContent: string | null = null;
  let shadowV2aProblem: string | null = null;
  try {
    const started = Date.now();
    const before = [...ledgerAll, ...newRows, ...v4Rows, ...v5Rows, ...v2mRows];
    const v2a = shadowV2a({
      season: SEASON,
      seasonLabel: LABEL,
      slate,
      nowIso,
      runId,
      history,
      seasonGames,
      ledger: before,
      report: reportInUse,
      source: live.source,
      nameOf: live.nameOf,
      marketFor,
      priorHomeWinRate,
    });
    for (const row of v2a.seals) log(`${dryRun ? "dry run, would write " : ""}shadow v2a ${describeSeal(row)}`);
    const rows: LedgerRow[] = [...v2a.seals, ...v2a.missed];
    const after = [...before, ...rows];
    const v2aProblems = ledgerProblems(after);
    if (v2aProblems.length > 0) throw new Error(`v2a rows failed validation: ${v2aProblems.join("; ")}`);
    const content = v2a.shadow ? `${JSON.stringify(v2a.shadow)}\n` : null;
    if (content) {
      const fileProblems = shadowV2aFileProblems(JSON.parse(content), after);
      if (fileProblems.length > 0) throw new Error(`shadow-v2a.json failed its check: ${fileProblems.join("; ")}`);
    }
    // A dry run writes no row, so it keeps the previous file too.
    v2aRows = dryRun ? [] : rows;
    shadowV2aContent = dryRun ? null : content;
    if (v2a.shadow) log(`shadow v2a: ${v2a.seals.length} sealed, ${v2a.missed.length} missed, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  } catch (error) {
    shadowV2aProblem = error instanceof Error ? error.message : String(error);
    v2aRows = [];
    shadowV2aContent = null;
    log(`shadow v2a not written, v1, v2, v4, v5 and v2m unaffected: ${shadowV2aProblem}`);
  }
  const noteV2aProblem = (note: string) => {
    shadowV2aProblem = shadowV2aProblem ? `${shadowV2aProblem}; ${note}` : note;
    log(`shadow v2a: ${note}`);
  };

  const appended = [...newRows, ...v4Rows, ...v5Rows, ...v2mRows, ...v2aRows];
  // Once v2m is published, the state's records and seals are the published model's and its
  // references', from the ledger as this run leaves it (v4's, v5's and v2a's rows stay out, as ever).
  // v2's and v1's records are the same as they would be without v2m's rows: each is per version.
  if (v2mPublished) {
    const publishedLedger = [...ledgerAll, ...appended].filter((row) => !isV4Row(row) && !isV5Row(row) && !isV2aRow(row));
    const publishedRecords = {
      [V2M_MODEL_VERSION]: summarizeRecord(publishedLedger, V2M_MODEL_VERSION, priorHomeWinRate, { finalSeals: true }),
      [LIVE_MODEL_VERSION]: summarizeRecord(publishedLedger, LIVE_MODEL_VERSION, priorHomeWinRate, { finalSeals: true }),
      [REFERENCE_MODEL_VERSION]: summarizeRecord(publishedLedger, REFERENCE_MODEL_VERSION, priorHomeWinRate, { finalSeals: false }),
    };
    state.records = publishedRecords;
    state.record = publishedRecords[V2M_MODEL_VERSION];
    state.seals = sealsByGame(publishedLedger, windowFirst, windowLast);
  }

  // Everything validated. Only now does anything get written.
  writeText(gamesPath(SEASON), `${JSON.stringify(seasonGames.map(withoutLiveScores))}\n`);
  if (appended.length > 0) {
    fs.mkdirSync(path.dirname(LEDGER_PATH), { recursive: true });
    fs.appendFileSync(
      LEDGER_PATH,
      `${appended.map((row) => JSON.stringify(row)).join("\n")}\n`,
      "utf-8",
    );
  }
  // The shadow files are written inside guards of their own (outside review of PR #44): by now
  // every model's rows are in the ledger, so a shadow file that cannot be written must not stop
  // the run before health and the site files are written, or the push would lose those seals.
  if (shadowContent) {
    const file = path.join(LIVE_DIRECTORY, SHADOW_FILE(LABEL));
    try {
      writeText(file, shadowContent);
    } catch (error) {
      // What is left there is unknown (nothing, the previous file or part of a new one), and
      // `verify:live` reads it, so it is removed: v4's check accepts a missing shadow file.
      const note = `shadow-v4.json could not be written and was withdrawn: ${error instanceof Error ? error.message : String(error)}`;
      try {
        fs.rmSync(file, { force: true, recursive: true });
      } catch {
        // Nothing more can be done here; `verify:live` decides.
      }
      shadowProblem = shadowProblem ? `${shadowProblem}; ${note}` : note;
      log(`shadow v4: ${note}`);
    }
  }
  let shadowV5Written = false;
  if (shadowV5Content) {
    try {
      writeText(path.join(LIVE_DIRECTORY, SHADOW_V5_FILE(LABEL)), shadowV5Content);
      shadowV5Written = true;
    } catch (error) {
      const note = `shadow-v5.json could not be written: ${error instanceof Error ? error.message : String(error)}`;
      shadowV5Problem = shadowV5Problem ? `${shadowV5Problem}; ${note}` : note;
      log(`shadow v5: ${note}`);
    }
  }
  if (!shadowV5Written) {
    // This run wrote no v5 file (v5 failed, nothing was due, a dry run, or the write failed), so
    // whatever is on disk goes to the push as it is, and `verify:live` will check it against this
    // run's ledger and today's constants, which may have changed since it was written (the stop
    // switch). The job runs that same check now and withdraws a file that would fail it, so a
    // stored shadow file can block a push that carries seals only if it can be neither rewritten
    // nor removed. The record page then shows no v5 section until v5 writes a file again.
    const stored = path.join(LIVE_DIRECTORY, SHADOW_V5_FILE(LABEL));
    const stale = shadowV5FileOnDiskProblems(stored, [...ledgerAll, ...appended]);
    if (stale && stale.length > 0) {
      const note = `stored shadow-v5.json withdrawn: ${stale.join("; ")}`;
      try {
        fs.rmSync(stored, { force: true, recursive: true });
      } catch (error) {
        log(`shadow v5: the stored file could not be removed: ${error instanceof Error ? error.message : String(error)}`);
      }
      shadowV5Problem = shadowV5Problem ? `${shadowV5Problem}; ${note}` : note;
      log(`shadow v5: ${note}`);
    }
  }
  // v2m's file, exactly as v5's: written in its own guard, and a stored file that this run's
  // check would reject is withdrawn, so a shadow file can never block a push that carries seals.
  let shadowV2mWritten = false;
  if (shadowV2mContent) {
    try {
      writeText(path.join(LIVE_DIRECTORY, SHADOW_V2M_FILE(LABEL)), shadowV2mContent);
      shadowV2mWritten = true;
    } catch (error) {
      noteV2mProblem(`shadow-v2m.json could not be written: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!shadowV2mWritten) {
    const stored = path.join(LIVE_DIRECTORY, SHADOW_V2M_FILE(LABEL));
    const stale = shadowV2mFileOnDiskProblems(stored, [...ledgerAll, ...appended]);
    if (stale && stale.length > 0) {
      try {
        fs.rmSync(stored, { force: true, recursive: true });
      } catch (error) {
        log(`shadow v2m: the stored file could not be removed: ${error instanceof Error ? error.message : String(error)}`);
      }
      noteV2mProblem(`stored shadow-v2m.json withdrawn: ${stale.join("; ")}`);
    }
  }
  // v2a's file, exactly as v2m's.
  let shadowV2aWritten = false;
  if (shadowV2aContent) {
    try {
      writeText(path.join(LIVE_DIRECTORY, SHADOW_V2A_FILE(LABEL)), shadowV2aContent);
      shadowV2aWritten = true;
    } catch (error) {
      noteV2aProblem(`shadow-v2a.json could not be written: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!shadowV2aWritten) {
    const stored = path.join(LIVE_DIRECTORY, SHADOW_V2A_FILE(LABEL));
    const stale = shadowV2aFileOnDiskProblems(stored, [...ledgerAll, ...appended]);
    if (stale && stale.length > 0) {
      try {
        fs.rmSync(stored, { force: true, recursive: true });
      } catch (error) {
        log(`shadow v2a: the stored file could not be removed: ${error instanceof Error ? error.message : String(error)}`);
      }
      noteV2aProblem(`stored shadow-v2a.json withdrawn: ${stale.join("; ")}`);
    }
  }
  if (boxRun.added.length > 0) {
    writeText(liveBoxScorePath(SEASON), `${JSON.stringify(liveBox)}\n`);
  }
  if (reportChanged && reportDay) {
    writeText(reportDayPath(LABEL, slate), `${JSON.stringify(reportDay)}\n`);
  }
  if (next && nextChanged && nextDay) {
    writeText(reportDayPath(LABEL, next.etDate), `${JSON.stringify(nextDay)}\n`);
  }
  for (const etDate of playerRun.changedDates) {
    const day = playerDays.get(etDate);
    if (day) writeText(playerDayPath(LABEL, etDate), `${JSON.stringify(day)}\n`);
  }
  // The 548 score's stints, display only: a write that fails is logged and costs nothing else.
  for (const etDate of [...stintChanged].sort()) {
    const day = stintDays?.get(etDate);
    if (!day) continue;
    try {
      writeText(stintDayPath(LABEL, etDate), `${JSON.stringify(day)}\n`);
    } catch (error) {
      log(`548 score stints ${etDate} not written: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  // How the score moved, display only: a day that does not pass its check or cannot be written
  // is left out of the manifest, and costs nothing else.
  try {
    flowProblems.push(...writeFlowDays(LIVE_DIRECTORY, LABEL, flows.days, flowChanged, flows.unusable).problems);
  } catch (error) {
    noteFlowProblem("flows not written", error);
  }
  for (const problem of flowProblems) log(`score flows, everything else unaffected: ${problem}`);
  // ESPN's injury list, kept for later study only: at every seal, as before, and
  // whenever it changes, with ESPN's return dates. Never a model input.
  try {
    const injuries: InjuryRow[] = await fetchInjuries(fetchJson);
    const file = path.join(INJURY_DIRECTORY, `${slate}.json`);
    const captures = readJson<Array<{ capturedAt: string; rows: InjuryRow[] }>>(file) ?? [];
    const last = captures.at(-1);
    if (seals.length > 0 || !last || JSON.stringify(last.rows) !== JSON.stringify(injuries)) {
      captures.push({ capturedAt: nowIso, rows: injuries });
      writeText(file, `${JSON.stringify(captures)}\n`);
    }
  } catch (error) {
    log(`injury capture failed, seals unaffected: ${String(error)}`);
  }
  writeText(path.join(SNAPSHOT_DIRECTORY, `${slate}.json`), `${JSON.stringify(forecast)}\n`);
  const changed = publishState(state);
  log(changed ? "state published" : "state unchanged");
  // v2m's numbers on the player index, for the one "In testing (v2m)" line on player pages
  // (registration-v2m.md, "Wiring as built"), only inside v2m's ET dates. After the games, box
  // scores and report days are on disk, from those files, by the same function and check
  // `verify:live` runs, so the two agree by construction. Any failure publishes the index
  // without them (the line is hidden) and says why in `shadowV2mProblem`; nothing else changes.
  if (views && inV2mRange(slate) && !v2mPublished) {
    try {
      const started = Date.now();
      const numbers = inTestingFromDisk(SEASON);
      const index = withInTesting(views.players.index, V2M_MODEL_VERSION, (athleteId) => inTestingOf(numbers, athleteId));
      const problems = inTestingProblems(index, numbers);
      if (problems.length > 0) throw new Error(problems.slice(0, 5).join("; "));
      const content = siteFileContent(index);
      const bytes = Buffer.byteLength(content);
      if (bytes > VIEW_FILE_LIMIT_BYTES) throw new Error(`the player index would be ${bytes} bytes, over ${VIEW_FILE_LIMIT_BYTES}`);
      views.files.set(sitePlayerIndexPath(LABEL), content);
      log(`in testing (v2m): numbers for ${index.players.filter((player) => player.inTesting).length} of ${index.players.length} players on the player index, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    } catch (error) {
      noteV2mProblem(`player index published without v2m's numbers: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  publishModelViews(views);
  // After the snapshot and the state are on disk, and before the manifest: published only
  // if the check `verify:live` will run accepts it, withdrawn otherwise.
  const oddsHistoryPublishProblem = publishOddsHistory(oddsHistory);
  if (oddsHistoryPublishProblem) {
    oddsHistoryProblem = oddsHistoryPublishProblem;
    log(`${oddsHistoryProblem}; seals and the other views unaffected`);
  }
  const oddsHistorySkipped =
    oddsHistory && !oddsHistoryPublishProblem ? oddsHistory.skipped.map((skip) => `${skip.name} (${skip.reason})`) : [];
  publishSiteFiles();

  const healthBody = {
    stuckGames: stuck.map((game) => ({ id: game.id, etDate: game.etDate })),
    standingsLag: crossCheck.lagNotes,
    reportProblem: injuryReportProblem,
    // The other views' failure and the odds history's, each independent of the other.
    viewsProblem: [viewsProblem, oddsHistoryProblem].filter((problem) => problem !== null).join("; ") || null,
    // Only while the views are published: a views failure already says the index is missing.
    scoreProblem: views ? scoreProblem : null,
    // Only when v4 failed: the field is absent otherwise, so health.json is unchanged by v4.
    ...(shadowProblem ? { shadowProblem } : {}),
    // Only when v5 failed, independent of v4's: absent otherwise, so health.json is unchanged by v5.
    ...(shadowV5Problem ? { shadowV5Problem } : {}),
    // Only when v2m failed, independent of v4's and v5's: absent otherwise, so health.json is unchanged by v2m.
    ...(shadowV2mProblem ? { shadowV2mProblem } : {}),
    // Only when v2a failed, independent of the others': absent otherwise, so health.json is unchanged by v2a.
    ...(shadowV2aProblem ? { shadowV2aProblem } : {}),
    // Only when the score flows had a problem: absent otherwise. Display only, not an alert.
    ...(flowProblems.length > 0 ? { flowProblem: flowProblems.slice(0, 5).join("; ") } : {}),
    // Only when a not-expected-back entry lapsed (he played again): absent otherwise. Not an
    // alert; the entry is removed by a pull request (AGENTS.md, live rules).
    ...(absenceAdjustment.lapsed.length > 0
      ? {
          notExpectedBackLapsed: absenceAdjustment.lapsed.map((entry) => ({
            athleteId: entry.athleteId,
            teamId: entry.teamId,
            since: entry.since,
            appearedEtDate: entry.appearedEtDate,
          })),
        }
      : {}),
    // Only when the published odds history left stored snapshots out: absent otherwise. Not an alert.
    ...(oddsHistorySkipped.length > 0 ? { oddsHistorySkipped } : {}),
  };
  const previousHealth = readJson<typeof healthBody & { generatedAt: string }>(HEALTH_PATH);
  if (
    !previousHealth ||
    JSON.stringify({ ...previousHealth, generatedAt: undefined }) !==
      JSON.stringify({ ...healthBody, generatedAt: undefined })
  ) {
    writeText(HEALTH_PATH, `${JSON.stringify({ generatedAt: nowIso, ...healthBody })}\n`);
  }

  // Scheduled workflows stop after 60 quiet days, so never go that long.
  const heartbeat = readJson<{ date: string }>(HEARTBEAT_PATH);
  const heartbeatAge = heartbeat
    ? (Date.parse(`${slate}T12:00:00Z`) - Date.parse(`${heartbeat.date}T12:00:00Z`)) / 86_400_000
    : Number.POSITIVE_INFINITY;
  if (heartbeatAge >= HEARTBEAT_DAYS) {
    writeText(HEARTBEAT_PATH, `${JSON.stringify({ date: slate })}\n`);
  }

  log(
    `done. Title favorite: ${
      [...forecast.teams].sort((a, b) => b.champion - a.champion)[0].teamId
    }. Sums: ${JSON.stringify(forecast.sums)}`,
  );
}

main().catch((error) => {
  console.error(`[live] FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
