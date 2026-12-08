// The registered development check of `live-2026.27-v2m` (docs/live/registration-v2m.md,
// "The development check"). v2m is v2 with one change, how a player's expected minutes are
// computed; this asks whether it forecasts no worse than v2 on v2's own fit seasons
// (2021-22 to 2023-24, 2020-21 as warm-up). All data comes through scripts/live/v4/dev-data.ts
// (directly or via references.ts and engine-run.ts), which refuses 2024-25 and 2025-26.
//
// Modes:
//   --gate             The registered run: once, in a fresh clone of the registered head, on
//                      the lead's go. Writes docs/live/evaluation-v2m-stage-a.json, committed
//                      unchanged, pass or fail. Exits non-zero on failure.
//   --smoke <file>     A code check before the freeze. v2m's rules are switched off
//                      everywhere (V2M_RULES_OFF_PARAMS: half-life 3, every weight 1, no game
//                      short), so every "v2m" number is v2's own. Output to <file>, outside
//                      docs/. No v2m forecast with its rules on is computed in this mode.
//
// Both modes refuse to run if docs/live/evaluation-v2m-stage-a.json exists.
//
// Run: corepack pnpm exec tsx scripts/live/evaluate-v2m.ts --gate

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as v2 from "../../src/lib/season/injury-model";
import * as v2m from "../../src/lib/season/injury-model-v2m";
import {
  INJURY_PARAMS,
  INJURY_STATUS_TABLE,
  INJURY_SURVIVAL,
  LIVE_PARAMS,
  SIMULATOR_UNCERTAINTY_SCALE,
} from "../../src/lib/season/params";
import { V2M_INJURY_PARAMS, V2M_MINUTES, V2M_MODEL_VERSION, V2M_RULES_OFF_PARAMS, V2M_SEED } from "../../src/lib/season/params-v2m";
import { replayRatings, type FilterState } from "../../src/lib/season/ratings";
import { assertForecastSums, simulateSeason, type SimulationAbsences } from "../../src/lib/season/simulate";
import { SEASON_TEAMS } from "../../src/lib/season/teams";
import type { SeasonGame } from "../../src/lib/season/types";
import { brier, calibrationFit, logLoss, pairedDateBootstrap, round, type ScoredGame } from "./eval-metrics";
import { devAvailability, devGames, devStoredBoxLookup } from "./v4/dev-data";
import { isQualifying, REPORT_SEASONS } from "./v4/engine-run";
import { asOfDate, checkpointDate, seasonOutcome, v2FinalRows, type CheckpointName } from "./v4/references";

const root = process.cwd();
const TARGET = path.join(root, "docs/live/evaluation-v2m-stage-a.json");
if (fs.existsSync(TARGET)) throw new Error("docs/live/evaluation-v2m-stage-a.json exists: the check has run. It is never run again.");

const argv = process.argv.slice(2);
const gate = argv.includes("--gate");
const smokeAt = argv.indexOf("--smoke");
const smoke = smokeAt >= 0;
if (gate === smoke) throw new Error("Pass exactly one of --gate or --smoke <file>.");
const smokeOut = smoke ? argv[smokeAt + 1] : undefined;
if (smoke && (!smokeOut || smokeOut.startsWith("--"))) throw new Error("--smoke needs an output file.");
if (smoke && path.resolve(smokeOut as string).startsWith(path.join(root, "docs") + path.sep)) {
  throw new Error("Smoke output must be outside docs/.");
}
const OUT = smoke ? path.resolve(smokeOut as string) : TARGET;

/** The v2m arm's parameters. With --smoke the rules are off, so nothing here is a rules-on v2m forecast. */
const V2M = smoke ? V2M_RULES_OFF_PARAMS : V2M_INJURY_PARAMS;

const SEED = V2M_SEED;
const DRAWS = 10_000;
const ITERATIONS = 4000;
const SCORED_SEASONS = [2022, 2023, 2024] as const;
const M5_CHECKPOINTS: CheckpointName[] = ["dec1", "feb1", "apr1"];
const REPRODUCE = { games: 3690, brier: 0.213927, logLoss: 0.616843 };
const LIMITS = {
  r2MaxAbs: 1e-12,
  m1Brier: 0.00025,
  m1Upper: 0.0005,
  m2LogLoss: 0.0006,
  m3SeasonBrier: 0.00075,
  m4Slope: 0.02,
  m5Brier: 0.003,
  m5WinRmse: 0.15,
};
/** v2's registered season-level values on 2021-22 to 2023-24 (as v4's Stage A carries them). Reported only. */
const REGISTERED_V2_T4 = { makePlayoffsBrier: [0.1429, 0.0958, 0.041], winRmse: [6.5, 3.76, 1.07] };
const M6_TESTS = [
  "tests/injury-model-v2m.test.ts",
  "tests/v2m-params.test.ts",
  "tests/v2m-isolation.test.ts",
  "tests/season-injury-model.test.ts",
  "tests/season-live-injury.test.ts",
];
const TIERS = [
  { name: "28+", min: 28, max: Number.POSITIVE_INFINITY },
  { name: "20-28", min: 20, max: 28 },
  { name: "under 20", min: Number.NEGATIVE_INFINITY, max: 20 },
] as const;

const log = (message: string) => console.log(`[v2m] ${message}`);

// ---------------------------------------------------------------------------
// Data: v2's registered fit-season harness inputs (as references.ts's v2FinalRows reads them)
// ---------------------------------------------------------------------------

const all = devGames(2005, 2024);
const base = replayRatings(all.filter((game) => game.season < 2021), LIVE_PARAMS).state;
const availability = devAvailability(REPORT_SEASONS);
const boxScores = devStoredBoxLookup([2021, ...REPORT_SEASONS]);
const replayGames = all.filter((game) => game.season >= 2021);
const copyBase = (): FilterState => ({ mean: Float64Array.from(base.mean), cov: Float64Array.from(base.cov) });
const outcome = (game: SeasonGame): 0 | 1 => ((game.homeScore as number) > (game.awayScore as number) ? 1 : 0);
const finalMargin = (game: SeasonGame) => (game.homeScore as number) - (game.awayScore as number);

// ---------------------------------------------------------------------------
// One harness for both arms: each arm's own engine, nothing else changed
// ---------------------------------------------------------------------------

type Engine = "v2" | "v2m";
type Book = ReadonlyMap<string, { gameMinutes: number; gameWeight: number }>;
const v2Minutes = (book: Book, athleteId: string) => {
  const track = book.get(athleteId);
  return !track || track.gameWeight === 0 ? 0 : track.gameMinutes / track.gameWeight;
};

type ArmGame = ScoredGame & {
  game: SeasonGame;
  pMorning: number;
  plainMargin: number;
  /** beta x (home - away) expected absence at the final point, in points. */
  finalGap: number;
  /** A player with v2 expected minutes of 28+ is on the final report, either team. */
  listed28: boolean;
  told: { actualHome: number; actualAway: number; absent: Array<{ sign: 1 | -1; lost: number; v2Minutes: number; armMinutes: number }> } | null;
};
type PlayerGame = { season: number; gameId: string; teamId: string; athleteId: string; margin: number; played: number; prior: number; v2: number; arm: number };
type ArmRun = { games: Map<string, ArmGame>; playerGames: PlayerGame[]; events: v2m.RoleEvent[] };

function runArm(engine: Engine, injury: v2.InjuryParams, detail: boolean): ArmRun {
  const games = new Map<string, ArmGame>();
  const playerGames: PlayerGame[] = [];
  const events: v2m.RoleEvent[] = [];
  const prior = new Map<string, number>();
  const tracker = engine === "v2" ? v2.createTracker() : v2m.createTracker();
  const armMinutes = (athleteId: string) =>
    engine === "v2" ? v2Minutes(tracker.book, athleteId) : v2m.expectedMinutesOf(tracker.book as v2m.PlayerBook, athleteId, injury);
  const onForecast = (row: v2.ForecastRow) => {
    if (!isQualifying(row.game, availability)) return;
    const rows = row.availability?.final?.rows ?? [];
    games.set(row.game.id, {
      id: row.game.id,
      season: row.game.season,
      p: row.final.homeWinProbability,
      y: outcome(row.game),
      game: row.game,
      pMorning: row.morning.homeWinProbability,
      plainMargin: row.plain.expectedMargin,
      finalGap: injury.beta * (row.finalAbsence.home - row.finalAbsence.away),
      listed28: rows.some((entry) => entry.athleteId !== null && v2Minutes(tracker.book, entry.athleteId) >= 28),
      told: null,
    });
  };
  const onAbsences = (game: SeasonGame, teamId: string, absences: v2.TeamAbsences) => {
    if (!detail) return;
    const row = games.get(game.id);
    if (row) {
      const sign: 1 | -1 = teamId === game.homeId ? 1 : -1;
      const told = row.told ?? { actualHome: 0, actualAway: 0, absent: [] };
      if (sign === 1) told.actualHome = absences.actual;
      else told.actualAway = absences.actual;
      for (const entry of absences.absent) {
        told.absent.push({ sign, lost: entry.lost, v2Minutes: v2Minutes(tracker.book, entry.athleteId), armMinutes: armMinutes(entry.athleteId) });
      }
      row.told = told;
    }
    for (const [athleteId, minutes] of boxScores(game.id)?.[teamId] ?? []) {
      const seen = prior.get(athleteId) ?? 0;
      prior.set(athleteId, seen + 1);
      if (game.season < 2022) continue;
      playerGames.push({
        season: game.season,
        gameId: game.id,
        teamId,
        athleteId,
        margin: finalMargin(game),
        played: minutes,
        prior: seen,
        v2: v2Minutes(tracker.book, athleteId),
        arm: armMinutes(athleteId),
      });
    }
  };
  const input = {
    games: replayGames,
    state: copyBase(),
    stateSeason: 2020,
    params: LIVE_PARAMS,
    statusTable: INJURY_STATUS_TABLE,
    boxScores,
    availability,
    onForecast,
    onAbsences,
  };
  if (engine === "v2") {
    v2.replayInjuryModel({ ...input, injury, tracker: tracker as v2.AvailabilityTracker });
  } else {
    v2m.replayInjuryModel({ ...input, injury, tracker: tracker as v2m.AvailabilityTracker, onRoleEvent: detail ? (event) => events.push(event) : undefined });
  }
  return { games, playerGames, events };
}

function seasonAt(engine: Engine, injury: v2.InjuryParams, season: number, etDate: string) {
  const known = asOfDate(seasonOutcome(season).seasonGames, etDate);
  const input = {
    games: replayGames,
    state: copyBase(),
    stateSeason: 2020,
    params: LIVE_PARAMS,
    statusTable: INJURY_STATUS_TABLE,
    boxScores,
    availability,
    throughEtDate: etDate,
  };
  const pending: Record<string, number> = {};
  for (const game of known) {
    if (game.kind !== "regular" || game.status !== "scheduled") continue;
    pending[game.homeId] = (pending[game.homeId] ?? 0) + 1;
    pending[game.awayId] = (pending[game.awayId] ?? 0) + 1;
  }
  let state: FilterState;
  let lastGameEtDate: Record<string, string | null>;
  let absences: SimulationAbsences;
  if (engine === "v2") {
    const replay = v2.replayInjuryModel({ ...input, injury });
    ({ state, lastGameEtDate } = replay);
    absences = v2.simulationAbsences(v2.currentAbsences(replay.tracker, injury, INJURY_SURVIVAL), pending);
  } else {
    const replay = v2m.replayInjuryModel({ ...input, injury });
    ({ state, lastGameEtDate } = replay);
    absences = v2m.simulationAbsences(v2m.currentAbsences(replay.tracker, injury, INJURY_SURVIVAL), pending);
  }
  const forecast = simulateSeason({
    season,
    phase: "regular-season",
    games: known,
    state,
    params: LIVE_PARAMS,
    asOfEtDate: etDate,
    lastGameEtDate,
    iterations: ITERATIONS,
    uncertaintyScale: SIMULATOR_UNCERTAINTY_SCALE,
    absences,
  });
  assertForecastSums(forecast);
  return {
    pMake: new Map(forecast.teams.map((team) => [team.teamId, team.makePlayoffs])),
    projected: new Map(forecast.teams.map((team) => [team.teamId, team.projectedWins])),
  };
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

/** OLS without intercept, HC1 standard errors. Null if the design is singular. */
function olsHc1(xs: number[][], ys: number[]): { coef: number[]; se: number[]; n: number } | null {
  const n = ys.length;
  const k = xs[0]?.length ?? 0;
  if (n <= k || k === 0) return null;
  const xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);
  for (let i = 0; i < n; i += 1) {
    for (let a = 0; a < k; a += 1) {
      xty[a] += xs[i][a] * ys[i];
      for (let b = 0; b < k; b += 1) xtx[a][b] += xs[i][a] * xs[i][b];
    }
  }
  const inv = invert(xtx);
  if (!inv) return null;
  const coef = inv.map((row) => row.reduce((sum, value, b) => sum + value * xty[b], 0));
  const meat = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < n; i += 1) {
    const e = ys[i] - xs[i].reduce((sum, value, a) => sum + value * coef[a], 0);
    for (let a = 0; a < k; a += 1) for (let b = 0; b < k; b += 1) meat[a][b] += e * e * xs[i][a] * xs[i][b];
  }
  const scale = n / (n - k);
  const se = coef.map((_, a) => {
    let v = 0;
    for (let b = 0; b < k; b += 1) for (let c = 0; c < k; c += 1) v += inv[a][b] * meat[b][c] * inv[c][a];
    return Math.sqrt(Math.max(0, v * scale));
  });
  return { coef, se, n };
}

function invert(matrix: number[][]): number[][] | null {
  const k = matrix.length;
  const a = matrix.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < k; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < k; row += 1) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const head = a[col][col];
    for (let j = 0; j < 2 * k; j += 1) a[col][j] /= head;
    for (let row = 0; row < k; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = 0; j < 2 * k; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row.slice(k));
}

/** 3.2, star shortfall: residual against "told who plays" regressed on three tiers of absentee value. */
function starShortfall(arm: ArmRun, ids: readonly string[], tierBy: "v2" | "arm") {
  const fit = (seasons: readonly number[]) => {
    const xs: number[][] = [];
    const ys: number[] = [];
    for (const id of ids) {
      const row = arm.games.get(id) as ArmGame;
      if (!row.told || !seasons.includes(row.season)) continue;
      const muTold = row.plainMargin - INJURY_PARAMS.beta * (row.told.actualHome - row.told.actualAway);
      ys.push(finalMargin(row.game) - muTold);
      xs.push(
        TIERS.map((tier) =>
          row.told!.absent.reduce((sum, entry) => {
            const minutes = tierBy === "v2" ? entry.v2Minutes : entry.armMinutes;
            // beta x (away - home): an away absentee adds, a home absentee subtracts.
            return minutes >= tier.min && minutes < tier.max ? sum - entry.sign * INJURY_PARAMS.beta * entry.lost : sum;
          }, 0),
        ),
      );
    }
    const result = olsHc1(xs, ys);
    return result
      ? { games: result.n, terms: TIERS.map((tier, index) => ({ tier: tier.name, coefficient: round(result.coef[index], 4), se: round(result.se[index], 4) })) }
      : { games: ys.length, terms: null };
  };
  return {
    pooled: fit(SCORED_SEASONS),
    bySeason: SCORED_SEASONS.map((season) => ({ season, ...fit([season]) })),
  };
}

/** 3.2, minutes accuracy: expected minutes before a game against minutes played. */
function minutesAccuracy(arm: ArmRun, nextPlayed: (row: PlayerGame) => boolean | null) {
  const rows = arm.playerGames.filter((row) => row.prior >= 3);
  const block = (subset: PlayerGame[]) =>
    [12, 24, 30].map((threshold) => {
      const pick = subset.filter((row) => row.v2 >= threshold);
      const stats = (key: "v2" | "arm") => ({
        mae: round(pick.reduce((sum, row) => sum + Math.abs(row[key] - row.played), 0) / pick.length, 3),
        bias: round(pick.reduce((sum, row) => sum + (row[key] - row.played), 0) / pick.length, 3),
      });
      return { v2ExpectedAtLeast: threshold, playerGames: pick.length, v2: stats("v2"), v2m: stats("arm") };
    });
  return {
    note: "Error = expected minutes before the game minus minutes played. Populations by v2's expected minutes. Both columns are read from one replay of the v2m arm, whose book keeps v2's expected minutes unchanged.",
    everyGame: block(rows),
    competitiveAndPlayedNext: block(rows.filter((row) => Math.abs(row.margin) < 15 && nextPlayed(row) === true)),
  };
}

const scoreRows = (rows: readonly ArmGame[], key: "p" | "pMorning" = "p"): ScoredGame[] => rows.map((row) => ({ id: row.id, season: row.season, p: row[key], y: row.y }));
function compareSubset(label: string, ids: readonly string[], a: ArmRun, b: ArmRun, key: "p" | "pMorning" = "p") {
  const ra = scoreRows(ids.map((id) => a.games.get(id) as ArmGame), key);
  const rb = scoreRows(ids.map((id) => b.games.get(id) as ArmGame), key);
  if (ra.length === 0) return { subset: label, games: 0 };
  return {
    subset: label,
    games: ra.length,
    v2: { brier: round(brier(ra)), logLoss: round(logLoss(ra)) },
    v2m: { brier: round(brier(rb)), logLoss: round(logLoss(rb)) },
    difference: { brier: round(brier(rb) - brier(ra), 7), logLoss: round(logLoss(rb) - logLoss(ra), 7) },
  };
}

function writeOutput(output: unknown) {
  if (fs.existsSync(TARGET)) throw new Error("docs/live/evaluation-v2m-stage-a.json appeared during the run.");
  if (gate && fs.existsSync(OUT)) throw new Error(`${path.relative(root, OUT)} exists.`);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(output, null, 2)}\n`, "utf-8");
  log(`wrote ${smoke ? OUT : path.relative(root, OUT)}`);
}

const commit = (() => {
  const result = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf-8" });
  return result.status === 0 ? result.stdout.trim() : null;
})();
const header = {
  model: V2M_MODEL_VERSION,
  mode: smoke ? "smoke: v2m's rules off everywhere (V2M_RULES_OFF_PARAMS); every v2m number is v2's own. Not the record." : "gate",
  commit,
  minutes: smoke ? V2M_RULES_OFF_PARAMS.minutes : V2M_MINUTES,
};

// ---------------------------------------------------------------------------
// Blocking reproductions
// ---------------------------------------------------------------------------

const problems: string[] = [];
log("R1: v2's registered fit-season harness");
const v2Rows = v2FinalRows();
const ids = [...v2Rows.keys()];
const v2Scored = ids.map((id) => v2Rows.get(id) as ScoredGame);
const r1 = { games: ids.length, brier: round(brier(v2Scored)), logLoss: round(logLoss(v2Scored)), expected: REPRODUCE };
if (r1.games !== REPRODUCE.games || r1.brier !== REPRODUCE.brier || r1.logLoss !== REPRODUCE.logLoss) problems.push("R1: v2 does not reproduce");

log("R2: the v2m engine with its rules off");
const rulesOff = runArm("v2m", V2M_RULES_OFF_PARAMS, false);
let r2Max = 0;
let r2Missing = 0;
for (const id of ids) {
  const row = rulesOff.games.get(id);
  if (!row) r2Missing += 1;
  else r2Max = Math.max(r2Max, Math.abs(row.p - (v2Rows.get(id) as ScoredGame).p));
}
const r2 = { games: rulesOff.games.size, missing: r2Missing, maxAbsDifference: r2Max, limit: LIMITS.r2MaxAbs };
if (r2Missing > 0 || rulesOff.games.size !== ids.length || r2Max > LIMITS.r2MaxAbs) problems.push("R2: the rules-off v2m engine does not return v2's probabilities");

if (problems.length > 0) {
  writeOutput({ ...header, reproduction: { r1, r2 }, problems, passed: false, words: "failed" });
  console.error(`[v2m] blocking: ${problems.join("; ")}`);
  process.exit(2);
}

// ---------------------------------------------------------------------------
// The arms (v2m below is rules-off in smoke mode)
// ---------------------------------------------------------------------------

log("v2 arm (diagnostics)");
const armV2 = runArm("v2", INJURY_PARAMS, true);
log(`v2m arm (${smoke ? "rules off" : "rules on"})`);
const armV2m = runArm("v2m", V2M, true);
const harnessMatchesV2 = ids.every((id) => armV2.games.get(id)?.p === (v2Rows.get(id) as ScoredGame).p);
const v2Arm = v2Scored;
const v2mArm = ids.map((id) => {
  const row = armV2m.games.get(id) as ArmGame;
  return { id, season: row.season, p: row.p, y: row.y };
});
const dateOf = (id: string) => (armV2m.games.get(id) as ArmGame).game.etDate;

// M1
const interval = pairedDateBootstrap(v2mArm, v2Arm, dateOf, SEED, DRAWS);
const m1 = {
  games: ids.length,
  v2Brier: round(brier(v2Arm)),
  v2mBrier: round(brier(v2mArm)),
  difference: round(brier(v2mArm) - brier(v2Arm), 7),
  interval: { ...interval, difference: round(interval.difference, 7), lower: round(interval.lower, 7), upper: round(interval.upper, 7) },
  limits: { difference: LIMITS.m1Brier, upper: LIMITS.m1Upper },
  passed: brier(v2mArm) - brier(v2Arm) <= LIMITS.m1Brier && interval.upper <= LIMITS.m1Upper,
};
// M2
const m2 = {
  v2LogLoss: round(logLoss(v2Arm)),
  v2mLogLoss: round(logLoss(v2mArm)),
  difference: round(logLoss(v2mArm) - logLoss(v2Arm), 7),
  limit: LIMITS.m2LogLoss,
  passed: logLoss(v2mArm) - logLoss(v2Arm) <= LIMITS.m2LogLoss,
};
// M3
const m3BySeason = SCORED_SEASONS.map((season) => {
  const a = v2Arm.filter((row) => row.season === season);
  const b = v2mArm.filter((row) => row.season === season);
  return {
    season,
    games: a.length,
    v2: { brier: round(brier(a)), logLoss: round(logLoss(a)) },
    v2m: { brier: round(brier(b)), logLoss: round(logLoss(b)) },
    difference: { brier: round(brier(b) - brier(a), 7), logLoss: round(logLoss(b) - logLoss(a), 7) },
    passed: brier(b) - brier(a) <= LIMITS.m3SeasonBrier,
  };
});
const m3 = { bySeason: m3BySeason, limit: LIMITS.m3SeasonBrier, passed: m3BySeason.every((row) => row.passed) };
// M4
const slopes = { v2: calibrationFit(v2Arm).slope, v2m: calibrationFit(v2mArm).slope };
const m4 = { v2Slope: round(slopes.v2, 4), v2mSlope: round(slopes.v2m, 4), limit: LIMITS.m4Slope, passed: slopes.v2m >= slopes.v2 - LIMITS.m4Slope };

// M5
log(`M5: season level, ${ITERATIONS} iterations`);
const m5 = (() => {
  const checks = M5_CHECKPOINTS.map((checkpoint, index) => {
    const totals = { v2: { brier: 0, wins: 0 }, v2m: { brier: 0, wins: 0 } };
    let count = 0;
    for (const season of SCORED_SEASONS) {
      const date = checkpointDate(season, checkpoint);
      const { made, finalWins } = seasonOutcome(season);
      const reads = { v2: seasonAt("v2", INJURY_PARAMS, season, date), v2m: seasonAt("v2m", V2M, season, date) };
      SEASON_TEAMS.forEach((team, teamIndex) => {
        const y = made.has(team.id) ? 1 : 0;
        for (const arm of ["v2", "v2m"] as const) {
          totals[arm].brier += ((reads[arm].pMake.get(team.id) as number) - y) ** 2;
          totals[arm].wins += ((reads[arm].projected.get(team.id) as number) - finalWins[teamIndex]) ** 2;
        }
        count += 1;
      });
      log(`M5 ${checkpoint} ${season} done`);
    }
    const score = (arm: "v2" | "v2m") => ({ makePlayoffsBrier: round(totals[arm].brier / count), winRmse: round(Math.sqrt(totals[arm].wins / count), 4) });
    const a = score("v2");
    const b = score("v2m");
    return {
      checkpoint,
      teamSeasons: count,
      v2: a,
      v2m: b,
      limits: { makePlayoffsBrier: round(a.makePlayoffsBrier + LIMITS.m5Brier), winRmse: round(a.winRmse + LIMITS.m5WinRmse, 4) },
      v2Registered: { makePlayoffsBrier: REGISTERED_V2_T4.makePlayoffsBrier[index], winRmse: REGISTERED_V2_T4.winRmse[index] },
      passed: totals.v2m.brier / count <= totals.v2.brier / count + LIMITS.m5Brier && Math.sqrt(totals.v2m.wins / count) <= Math.sqrt(totals.v2.wins / count) + LIMITS.m5WinRmse,
    };
  });
  return { iterations: ITERATIONS, seasons: SCORED_SEASONS, survival: "INJURY_SURVIVAL (frozen)", checks, passed: checks.every((row) => row.passed) };
})();

// M6
log("M6: tests");
const m6 = (() => {
  const result = spawnSync("corepack", ["pnpm", "exec", "vitest", "run", ...M6_TESTS], { cwd: root, encoding: "utf-8" });
  const summary = `${result.stdout ?? ""}${result.stderr ?? ""}`.split("\n").filter((line) => /Test Files|Tests /.test(line)).map((line) => line.replace(/\u001b\[[0-9;]*m/g, "").trim());
  const missing = M6_TESTS.filter((file) => !fs.existsSync(path.join(root, file)));
  // Every listed file must exist and run: vitest treats a missing path as a filter and passes.
  const allRan = summary.some((line) => line === `Test Files  ${M6_TESTS.length} passed (${M6_TESTS.length})`);
  return { files: M6_TESTS, missing, exitCode: result.status, summary, passed: result.status === 0 && missing.length === 0 && allRan };
})();

// ---------------------------------------------------------------------------
// Reported only (3.2)
// ---------------------------------------------------------------------------

log("reported diagnostics");
const teamGames = new Map<string, string[]>();
for (const game of replayGames) {
  for (const teamId of [game.homeId, game.awayId]) {
    if (!boxScores(game.id)?.[teamId]) continue;
    teamGames.set(teamId, [...(teamGames.get(teamId) ?? []), game.id]);
  }
}
const teamIndex = new Map([...teamGames].map(([teamId, list]) => [teamId, new Map(list.map((id, index) => [id, index]))]));
const nextPlayed = (row: PlayerGame): boolean | null => {
  const list = teamGames.get(row.teamId) as string[];
  const index = teamIndex.get(row.teamId)?.get(row.gameId);
  if (index === undefined || index + 1 >= list.length) return null;
  return (boxScores(list[index + 1])?.[row.teamId] ?? []).some((line) => line[0] === row.athleteId);
};

const deltas = ids.map((id) => Math.abs((armV2m.games.get(id) as ArmGame).p - (v2Rows.get(id) as ScoredGame).p));
const roleCounts = (() => {
  const bySeason: Record<string, Record<string, number>> = {};
  const seasonOf = new Map(replayGames.map((game) => [game.id, game.season]));
  for (const event of armV2m.events) {
    const season = String(seasonOf.get(event.gameId));
    const key = event.kind === "held-counted" ? `counted after holding: ${event.why}` : event.kind;
    bySeason[season] = bySeason[season] ?? {};
    bySeason[season][key] = (bySeason[season][key] ?? 0) + 1;
  }
  const weights: Record<string, number> = {};
  for (const game of replayGames) {
    if (game.season < 2022 || !boxScores(game.id)) continue;
    const weight = v2m.blowoutWeight(finalMargin(game), V2M.minutes as v2m.V2mMinutesParams);
    const key = weight.toFixed(2);
    weights[key] = (weights[key] ?? 0) + 1;
  }
  return { note: "Role decisions of the v2m arm by game season (2020-21 is warm-up). Blowout weights over 2021-22 to 2023-24 games with a box score.", bySeason, blowoutWeights: weights };
})();

const gap2 = ids.filter((id) => Math.abs((armV2.games.get(id) as ArmGame).finalGap) >= 2);
const gap2Own = ids.filter((id) => Math.abs((armV2m.games.get(id) as ArmGame).finalGap) >= 2);
const listed28 = ids.filter((id) => (armV2.games.get(id) as ArmGame).listed28);
const reported = {
  harnessMatchesV2FinalRows: harnessMatchesV2,
  starShortfall: {
    note: "Residual = final margin (uncapped) minus the arm's plain expected margin plus beta x (actual home - actual away absent value). Joint OLS without intercept on beta x (away - home) lost value of absentees in three tiers of expected minutes; HC1 errors. A positive coefficient means the arm charges too little. No claim attaches.",
    tiersByV2Minutes: { v2: starShortfall(armV2, ids, "v2"), v2m: starShortfall(armV2m, ids, "v2") },
    tiersByOwnMinutes: { v2: starShortfall(armV2, ids, "arm"), v2m: starShortfall(armV2m, ids, "arm") },
  },
  minutesAccuracy: minutesAccuracy(armV2m, nextPlayed),
  roleCounts,
  probabilityChange: {
    meanAbsDifference: round(deltas.reduce((sum, value) => sum + value, 0) / deltas.length, 7),
    shareOver001: round(deltas.filter((value) => value > 0.01).length / deltas.length, 4),
    maxAbsDifference: round(Math.max(...deltas), 6),
  },
  morningPoint: compareSubset("all 3,690 games, morning report", ids, armV2, armV2m, "pMorning"),
  subsets: [
    compareSubset("absence gap of 2+ points under v2", gap2, armV2, armV2m),
    compareSubset("absence gap of 2+ points under v2m", gap2Own, armV2, armV2m),
    compareSubset("a player with v2 expected minutes of 28+ listed at the final point", listed28, armV2, armV2m),
  ],
};

const passed = m1.passed && m2.passed && m3.passed && m4.passed && m5.passed && m6.passed;
const output = {
  ...header,
  note: "The registered development check of live-2026.27-v2m on v2's fit seasons (2021-22 to 2023-24). v2's half-life was fitted on these games and v2m has no fitted parameter. Differences are v2m minus v2: negative means a lower (better) score.",
  reproduction: { r1, r2 },
  gates: { m1, m2, m3, m4, m5, m6 },
  passed,
  words: passed ? "not worse than v2 on the development seasons within the registered margins; v2's half-life was fitted on these games and v2m has no fitted parameter" : "failed",
  reported,
  games: ids.map((id) => {
    const row = armV2m.games.get(id) as ArmGame;
    return { id, season: row.season, etDate: row.game.etDate, y: row.y, v2: (v2Rows.get(id) as ScoredGame).p, v2m: row.p };
  }),
};
writeOutput(output);
console.log(JSON.stringify({ passed, r1, r2, m1: m1.passed, m2: m2.passed, m3: m3.passed, m4: m4.passed, m5: m5.passed, m6: m6.passed }, null, 1));
if (!passed) process.exit(2);
