// The in-repo development check of `live-2026.27-v2a` (docs/live/registration-v2a.md, "The
// development check"): a reproduction. v2a's registered check is the research run of 2026-12-13
// (docs/live/research/2026-12-13-review/, protocol hashed before any number was computed). This
// script recomputes, with the repository's shipped code, that run's leave-one-season-out arms B0
// (v2m, unbanded table) and B1 (v2m, banded table) and its final banded table, exactly as the
// research script (research/scripts/d3.ts) did, and requires every number to match the research
// output: full-precision values to 1e-9, rounded values exactly after the same rounding, the final
// table's Q/P/A cells equal to the frozen ones in params-v2a.ts bit for bit, and its O and D equal
// to v2m's (v2's INJURY_STATUS_TABLE). It proves the shipped code is the tested
// code. All season data comes through scripts/live/v4/dev-data.ts (directly or via engine-run.ts),
// which refuses 2024-25 and 2025-26; the only other files read are the committed research outputs,
// each checked against its SHA-256 first.
//
// Shipped code on the probability path:
// - B1's absences come from live-injury-v2a.ts's `absenceDetail` (the function v2a's seals call)
//   with the fold's banded table, and must equal injury-model-v2a.ts's `expectedAbsenceV2a` in
//   "throw" mode (so any listing the table does not cover stops the run);
// - B0's from live-injury-v2m.ts's `absenceDetail` with the fold's unbanded table;
// - both read the v2m engine's book at forecast time, inside the replay.
//
// Modes:
//   --gate             The registered run: once, in a fresh clone of the pushed head, on the
//                      lead's go. Writes docs/live/evaluation-v2a-stage-a.json, committed unchanged,
//                      pass or fail. Exits non-zero on failure.
//   --smoke <file>     The same computation, before the freeze, written to <file> outside docs/.
//                      Not the record. (Every number it forms already exists in the research
//                      output, so the smoke run is no new look at the development seasons.)
//
// Both modes refuse to run if docs/live/evaluation-v2a-stage-a.json exists.
//
// Run: corepack pnpm exec tsx scripts/live/evaluate-v2a.ts --gate

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { StatusCode } from "../../src/lib/season/availability";
import { expectedAbsenceV2a, statusWeightV2a, type V2aStatusTable } from "../../src/lib/season/injury-model-v2a";
import * as v2m from "../../src/lib/season/injury-model-v2m";
import { absenceDetail as absenceDetailV2a, type InjuryModel as V2aModel } from "../../src/lib/season/live-injury-v2a";
import { absenceDetail as absenceDetailV2m, type InjuryModel as V2mModel } from "../../src/lib/season/live-injury-v2m";
import { clampProbability, normalCdf } from "../../src/lib/season/math";
import { INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "../../src/lib/season/params";
import { V2A_MODEL_VERSION, V2A_SEED, V2A_STATUS_TABLE } from "../../src/lib/season/params-v2a";
import { V2M_INJURY_PARAMS } from "../../src/lib/season/params-v2m";
import { replayRatings, type FilterState } from "../../src/lib/season/ratings";
import type { SeasonGame } from "../../src/lib/season/types";
import { brier, calibrationFit, logLoss, pairedDateBootstrap, round, type ScoredGame } from "./eval-metrics";
import { devAvailability, devGames, devStoredBoxLookup } from "./v4/dev-data";
import { fitStatusTable, isQualifying, REPORT_SEASONS } from "./v4/engine-run";

const root = process.cwd();
const TARGET = path.join(root, "docs/live/evaluation-v2a-stage-a.json");
if (fs.existsSync(TARGET)) throw new Error("docs/live/evaluation-v2a-stage-a.json exists: the check has run. It is never run again.");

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

/** The research record, committed unchanged. Each file is checked against its SHA-256 before it is read. */
const RESEARCH = path.join(root, "docs/live/research/2026-12-13-review");
const RESEARCH_FILES = {
  protocol: { file: "research-protocol.md", sha256: "4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461" },
  results: { file: "research/d3/results.json", sha256: "ff6c1b8473fe9034735f64315e255bac412e8732e28fd3d5b5b86630108d2079" },
  rows: { file: "research/d3/rows.csv", sha256: "c5f4f7aa1588d0ac05e0d8b61ffaae318da731a9f1d1302e11a6c569215de3b1" },
} as const;

const SEED = V2A_SEED;
const DRAWS = 10_000;
const TOLERANCE = 1e-9;
const SEASONS = [2022, 2023, 2024] as const;
const BANDS = ["<15", "15-24", ">=24"] as const;
const BANDED: StatusCode[] = ["Q", "P", "A"];
const ORDER: StatusCode[] = ["O", "D", "Q", "P", "A"];
const MIN_CELL = 30;
const bandOf = (minutes: number) => (minutes < 15 ? 0 : minutes < 24 ? 1 : 2);
const TESTS = [
  "tests/injury-model-v2a.test.ts",
  "tests/v2a-params.test.ts",
  "tests/v2a-isolation.test.ts",
  "tests/injury-model-v2m.test.ts",
  "tests/v2m-params.test.ts",
];

const log = (message: string) => console.log(`[v2a] ${message}`);

// ---------------------------------------------------------------------------
// The research record
// ---------------------------------------------------------------------------

function readResearch(key: keyof typeof RESEARCH_FILES): string {
  const { file, sha256 } = RESEARCH_FILES[key];
  const bytes = fs.readFileSync(path.join(RESEARCH, file));
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== sha256) throw new Error(`research file ${file}: SHA-256 ${actual}, expected ${sha256}.`);
  return bytes.toString("utf-8");
}
readResearch("protocol");
type Cell = { n: number; absent: number };
type ResearchBanded = {
  cells: Array<{ status: string; band: string; n: number; absent: number; pooledRate: number }>;
  table: Record<string, Record<string, number>>;
};
type ResearchCompare = {
  pooled: { difference: number; lower: number; upper: number; dates: number; draws: number };
  bySeason: Array<{ season: number; games: number; difference: number; lower: number; upper: number; dates: number }>;
  logLossDifference: number;
  slope: { candidate: number; reference: number; difference: number };
};
type ResearchMetrics = { games: number; brier: number; logLoss: number; calibrationSlope: number; calibrationIntercept: number };
const research = JSON.parse(readResearch("results")) as {
  gate: {
    passed: boolean;
    condition5: {
      passed: boolean;
      correctnessGainV2mMinutes: {
        listings: number;
        meanWeight: { B0: number; B1: number };
        ratio: number;
        holds: boolean;
        bySeason: Record<string, { listings: number; B0: number; B1: number }>;
      };
    };
  };
  B1minusB0: ResearchCompare;
  arms: Record<string, { pooled: ResearchMetrics; bySeason: Record<string, ResearchMetrics> }>;
  folds: Record<string, { unbanded: { table: Record<StatusCode, number>; cells: Record<StatusCode, Cell> }; unbandedSameForV2m: boolean; bandedByV2mMinutes: ResearchBanded }>;
  finalBandedTableAllThreeSeasons: { byV2mMinutes: ResearchBanded & { unbandedStatuses: { O: number; D: number } } };
  inSampleUnbanded: { table: Record<StatusCode, number>; cells: Record<StatusCode, Cell> };
};
const researchRows = new Map<string, { B0: number; B1: number; v2mPublished: number }>();
{
  const lines = readResearch("rows").trim().split("\n");
  const header = lines[0].split(",");
  const at = (name: string) => header.indexOf(name);
  const [id, b0, b1, pub] = ["gameId", "B0_homeWinProbability", "B1_homeWinProbability", "v2mPublished_homeWinProbability"].map(at);
  if ([id, b0, b1, pub].some((index) => index < 0)) throw new Error("research rows.csv: unexpected header.");
  for (const line of lines.slice(1)) {
    const cells = line.split(",");
    researchRows.set(cells[id], { B0: Number(cells[b0]), B1: Number(cells[b1]), v2mPublished: Number(cells[pub]) });
  }
}

// ---------------------------------------------------------------------------
// Data, exactly as d3.ts (and v2FinalRows / evaluate-v2m) read it
// ---------------------------------------------------------------------------

const all = devGames(2005, 2024);
const base = replayRatings(all.filter((game) => game.season < 2021), LIVE_PARAMS).state;
const availability = devAvailability(REPORT_SEASONS);
const boxScores = devStoredBoxLookup([2021, ...REPORT_SEASONS]);
const replayGames = all.filter((game) => game.season >= 2021);
const copyBase = (): FilterState => ({ mean: Float64Array.from(base.mean), cov: Float64Array.from(base.cov) });
const outcome = (game: SeasonGame): 0 | 1 => ((game.homeScore as number) > (game.awayScore as number) ? 1 : 0);
const SIGMA2 = LIVE_PARAMS.sigma * LIVE_PARAMS.sigma;
const INJURY = V2M_INJURY_PARAMS;

type Listing = {
  athleteId: string | null;
  status: StatusCode;
  minutes: number;
  inPopulation: boolean;
  played: boolean | null;
};
type GameRec = { id: string; season: number; etDate: string; y: 0 | 1; listings: Listing[] };

/** One replay of v2m (rules on) with v2's published table, as d3.ts's `collect("v2m")`. */
function replayV2m(onForecast: (row: v2m.ForecastRow, tracker: v2m.AvailabilityTracker) => void): void {
  const tracker = v2m.createTracker();
  v2m.replayInjuryModel({
    games: replayGames,
    state: copyBase(),
    stateSeason: 2020,
    params: LIVE_PARAMS,
    injury: INJURY,
    statusTable: INJURY_STATUS_TABLE,
    boxScores,
    availability,
    tracker,
    onForecast: (row) => {
      if (isQualifying(row.game, availability)) onForecast(row, tracker);
    },
  });
}

// ---------------------------------------------------------------------------
// Tables: d3.ts's rules, operation for operation
// ---------------------------------------------------------------------------

function unbandedTable(listings: readonly Listing[]) {
  const cells = Object.fromEntries(ORDER.map((s) => [s, { n: 0, absent: 0 }])) as Record<StatusCode, Cell>;
  for (const l of listings) {
    if (!l.inPopulation) continue;
    cells[l.status].n += 1;
    if (l.played === false) cells[l.status].absent += 1;
  }
  const groups = ORDER.map((code) => ({ codes: [code], absent: cells[code].absent, count: cells[code].n }));
  for (let index = 1; index < groups.length; ) {
    const before = groups[index - 1];
    const after = groups[index];
    if (after.absent / after.count > before.absent / before.count) {
      before.codes.push(...after.codes);
      before.absent += after.absent;
      before.count += after.count;
      groups.splice(index, 1);
      index = Math.max(1, index - 1);
    } else index += 1;
  }
  const table = {} as Record<StatusCode, number>;
  for (const group of groups) for (const code of group.codes) table[code] = group.absent / group.count;
  return { table, cells };
}

function bandedTable(listings: readonly Listing[], unbanded: Record<StatusCode, number>) {
  const raw = Object.fromEntries(BANDED.map((s) => [s, BANDS.map(() => ({ n: 0, absent: 0 }))])) as Record<string, Cell[]>;
  for (const l of listings) {
    if (!l.inPopulation || !BANDED.includes(l.status)) continue;
    const cell = raw[l.status][bandOf(l.minutes)];
    cell.n += 1;
    if (l.played === false) cell.absent += 1;
  }
  const notes: string[] = [];
  const effective = {} as Record<string, Cell[]>;
  for (const s of BANDED) {
    const groupOf = [0, 1, 2];
    if (raw[s][0].n < MIN_CELL) {
      groupOf[0] = 1;
      notes.push(`${s} <15 has n=${raw[s][0].n} < 30: pooled with 15-24`);
    }
    if (raw[s][2].n < MIN_CELL) {
      groupOf[2] = 1;
      notes.push(`${s} >=24 has n=${raw[s][2].n} < 30: pooled with 15-24`);
    }
    const sums = [0, 1, 2].map((g) => {
      const members = [0, 1, 2].filter((b) => groupOf[b] === g);
      return { n: members.reduce((t, b) => t + raw[s][b].n, 0), absent: members.reduce((t, b) => t + raw[s][b].absent, 0) };
    });
    if (sums[1].n < MIN_CELL) {
      notes.push(`${s} 15-24 (after pooling) has n=${sums[1].n} < 30: all bands of ${s} pooled`);
      const total = { n: raw[s].reduce((t, c) => t + c.n, 0), absent: raw[s].reduce((t, c) => t + c.absent, 0) };
      effective[s] = [total, total, total];
    } else {
      effective[s] = [0, 1, 2].map((b) => sums[groupOf[b]]);
    }
  }
  const pooled = Object.fromEntries(BANDED.map((s) => [s, [0, 0, 0]])) as Record<string, number[]>;
  for (let b = 0; b < 3; b += 1) {
    const groups = BANDED.map((code) => ({ codes: [code], absent: effective[code][b].absent, count: effective[code][b].n }));
    for (let index = 1; index < groups.length; ) {
      const before = groups[index - 1];
      const after = groups[index];
      if (after.absent / after.count > before.absent / before.count) {
        before.codes.push(...after.codes);
        before.absent += after.absent;
        before.count += after.count;
        groups.splice(index, 1);
        index = Math.max(1, index - 1);
      } else index += 1;
    }
    for (const g of groups) for (const code of g.codes) pooled[code][b] = g.absent / g.count;
  }
  const table: V2aStatusTable = {
    edges: [15, 24],
    unbanded: { O: unbanded.O, D: unbanded.D },
    banded: {
      Q: [pooled.Q[0], pooled.Q[1], pooled.Q[2]],
      P: [pooled.P[0], pooled.P[1], pooled.P[2]],
      A: [pooled.A[0], pooled.A[1], pooled.A[2]],
    },
  };
  return { table, raw, notes };
}

// ---------------------------------------------------------------------------
// Pass 1: listings (status, v2m expected minutes, who played), as d3.ts collects them
// ---------------------------------------------------------------------------

const problems: string[] = [];
log("pass 1: replay v2m (rules on), collect final-point listings");
const recs = new Map<string, GameRec>();
replayV2m((row, tracker) => {
  const game = row.game;
  const box = boxScores(game.id);
  const listings: Listing[] = [];
  for (const entry of row.availability?.final?.rows ?? []) {
    if (entry.teamId !== game.homeId && entry.teamId !== game.awayId) continue;
    const teamBox = box?.[entry.teamId];
    listings.push({
      athleteId: entry.athleteId,
      status: entry.status,
      minutes: entry.athleteId === null ? 0 : v2m.expectedMinutesOf(tracker.book, entry.athleteId, INJURY),
      inPopulation: entry.athleteId !== null && teamBox !== undefined,
      played: entry.athleteId === null || !teamBox ? null : teamBox.some((line) => line[0] === entry.athleteId),
    });
  }
  recs.set(game.id, { id: game.id, season: game.season, etDate: game.etDate, y: outcome(game), listings });
});
const ids = [...researchRows.keys()];
if (ids.length !== 3690 || recs.size !== 3690 || ids.some((id) => !recs.has(id))) {
  problems.push(`games: research ${ids.length}, replay ${recs.size}; expected the same 3,690`);
}
const listingsOf = (seasons: readonly number[]) =>
  ids.filter((id) => seasons.includes((recs.get(id) as GameRec).season)).flatMap((id) => (recs.get(id) as GameRec).listings);

// Folds and the final table.
type Fold = { B0: Record<StatusCode, number>; B1: V2aStatusTable; unbandedCells: Record<StatusCode, Cell>; bandedRaw: Record<string, Cell[]>; notes: string[] };
const folds = new Map<number, Fold>();
for (const test of SEASONS) {
  const fitSeasons = SEASONS.filter((s) => s !== test);
  const unb = unbandedTable(listingsOf(fitSeasons));
  const ban = bandedTable(listingsOf(fitSeasons), unb.table);
  folds.set(test, { B0: unb.table, B1: ban.table, unbandedCells: unb.cells, bandedRaw: ban.raw, notes: ban.notes });
  // v4's registered refit of v2's rule must give the same unbanded table (d3.ts's harness check).
  const theirs = fitStatusTable(fitSeasons);
  for (const s of ORDER) if (unb.table[s] !== theirs.table[s] || unb.cells[s].n !== theirs.counts[s]) problems.push(`fold ${test}: unbanded ${s} differs from engine-run's fitStatusTable`);
}
const finalUnbanded = unbandedTable(listingsOf(SEASONS));
const finalBanded = bandedTable(listingsOf(SEASONS), finalUnbanded.table);

// ---------------------------------------------------------------------------
// Pass 2: probabilities through the shipped seal code, inside the replay
// ---------------------------------------------------------------------------

log("pass 2: replay v2m again, absences through live-injury-v2m/-v2a absenceDetail");
const v2mModel = (statusTable: Record<StatusCode, number>): V2mModel => ({ params: LIVE_PARAMS, injury: INJURY, statusTable, survival: INJURY_SURVIVAL });
const v2aModel = (statusBands: V2aStatusTable): V2aModel => ({ params: LIVE_PARAMS, injury: INJURY, statusTable: INJURY_STATUS_TABLE, survival: INJURY_SURVIVAL, statusBands });
const nameOf = () => undefined;
const probability = (plain: number, variance: number, home: number, away: number) =>
  clampProbability(normalCdf((plain + -INJURY.beta * (home - away)) / Math.sqrt(SIGMA2 + variance)));
const probs = new Map<string, { B0: number; B1: number; published: number; engine: number }>();
let maxLiveMinusEngineAbsence = 0;
replayV2m((row, tracker) => {
  const game = row.game;
  const rec = recs.get(game.id);
  if (!rec) return;
  const fold = folds.get(rec.season) as Fold;
  const point = row.availability?.final ?? null;
  const sides = (detail: (teamId: string) => number) => [detail(game.homeId), detail(game.awayId)] as const;
  const published = sides((teamId) => absenceDetailV2m(point, teamId, tracker, v2mModel(INJURY_STATUS_TABLE), nameOf).absence);
  const b0 = sides((teamId) => absenceDetailV2m(point, teamId, tracker, v2mModel(fold.B0), nameOf).absence);
  const b1 = sides((teamId) => {
    const live = absenceDetailV2a(point, teamId, tracker, v2aModel(fold.B1), nameOf).absence;
    const engine = expectedAbsenceV2a(point, teamId, tracker.book, fold.B1, INJURY_STATUS_TABLE, INJURY, "throw");
    maxLiveMinusEngineAbsence = Math.max(maxLiveMinusEngineAbsence, Math.abs(live - engine));
    return live;
  });
  const { expectedMargin: plain, ratingVariance: variance } = row.plain;
  probs.set(game.id, {
    B0: probability(plain, variance, ...b0),
    B1: probability(plain, variance, ...b1),
    published: probability(plain, variance, ...published),
    engine: row.final.homeWinProbability,
  });
});
let maxPublishedMinusEngine = 0;
for (const id of ids) {
  const p = probs.get(id);
  if (!p) continue;
  maxPublishedMinusEngine = Math.max(maxPublishedMinusEngine, Math.abs(p.published - p.engine));
}
if (probs.size !== ids.length) problems.push(`pass 2 priced ${probs.size} games`);
if (maxPublishedMinusEngine !== 0) problems.push(`v2m's absenceDetail with the published table differs from the engine's final probability by ${maxPublishedMinusEngine}`);
if (maxLiveMinusEngineAbsence !== 0) problems.push(`live-injury-v2a's absenceDetail differs from expectedAbsenceV2a by ${maxLiveMinusEngineAbsence}`);

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

const armRows = (arm: "B0" | "B1"): ScoredGame[] =>
  ids.map((id) => {
    const rec = recs.get(id) as GameRec;
    return { id, season: rec.season, p: (probs.get(id) as { B0: number; B1: number })[arm], y: rec.y };
  });
const B0 = armRows("B0");
const B1 = armRows("B1");
const dateOf = (id: string) => (recs.get(id) as GameRec).etDate;
const metrics = (rows: ScoredGame[]) => {
  const cal = calibrationFit(rows);
  return { games: rows.length, brier: brier(rows), logLoss: logLoss(rows), calibrationSlope: cal.slope, calibrationIntercept: cal.intercept };
};
const armMetrics = (rows: ScoredGame[]) => ({
  pooled: metrics(rows),
  bySeason: Object.fromEntries(SEASONS.map((s) => [s, metrics(rows.filter((r) => r.season === s))])),
});
const arms = { B0: armMetrics(B0), B1: armMetrics(B1) };
const pooledInterval = pairedDateBootstrap(B1, B0, dateOf, SEED, DRAWS);
const bySeason = SEASONS.map((s) => {
  const iv = pairedDateBootstrap(B1.filter((r) => r.season === s), B0.filter((r) => r.season === s), dateOf, SEED, DRAWS);
  return { season: s, games: B1.filter((r) => r.season === s).length, difference: iv.difference, lower: iv.lower, upper: iv.upper, dates: iv.clusters };
});
const slope = { candidate: calibrationFit(B1).slope, reference: calibrationFit(B0).slope };
const comparison = {
  pooled: { difference: pooledInterval.difference, lower: pooledInterval.lower, upper: pooledInterval.upper, dates: pooledInterval.clusters, draws: pooledInterval.draws },
  bySeason,
  logLossDifference: logLoss(B1) - logLoss(B0),
  slope: { ...slope, difference: slope.candidate - slope.reference },
};

// Correctness gain: listed A or P at the final point, 24+ v2m expected minutes, then played.
const gain = (() => {
  let n = 0;
  let w0 = 0;
  let w1 = 0;
  const seasons: Record<string, { n: number; w0: number; w1: number }> = {};
  for (const id of ids) {
    const rec = recs.get(id) as GameRec;
    const fold = folds.get(rec.season) as Fold;
    for (const l of rec.listings) {
      if (!l.inPopulation || l.played !== true || (l.status !== "A" && l.status !== "P") || l.minutes < 24) continue;
      const a = fold.B0[l.status];
      const b = statusWeightV2a(l.status, l.minutes, fold.B1, INJURY_STATUS_TABLE, "throw");
      n += 1;
      w0 += a;
      w1 += b;
      const s = (seasons[rec.season] = seasons[rec.season] ?? { n: 0, w0: 0, w1: 0 });
      s.n += 1;
      s.w0 += a;
      s.w1 += b;
    }
  }
  return {
    listings: n,
    meanWeight: { B0: w0 / n, B1: w1 / n },
    ratio: w1 / w0,
    holds: w1 / n <= 0.5 * (w0 / n),
    bySeason: Object.fromEntries(Object.entries(seasons).map(([s, v]) => [s, { listings: v.n, B0: v.w0 / v.n, B1: v.w1 / v.n }])),
  };
})();

// ---------------------------------------------------------------------------
// Reproduction against the research output
// ---------------------------------------------------------------------------

log("reproduction checks");
type Check = { name: string; ours: unknown; research: unknown; passed: boolean; maxAbsDifference?: number };
const checks: Check[] = [];
const near = (name: string, ours: number, theirs: number) => {
  const diff = Math.abs(ours - theirs);
  checks.push({ name, ours, research: theirs, maxAbsDifference: diff, passed: Number.isFinite(diff) && diff <= TOLERANCE });
};
const same = (name: string, ours: unknown, theirs: unknown) => {
  checks.push({ name, ours, research: theirs, passed: JSON.stringify(ours) === JSON.stringify(theirs) });
};

// Per game, full precision.
{
  let b0 = 0;
  let b1 = 0;
  let pub = 0;
  for (const id of ids) {
    const ours = probs.get(id);
    const theirs = researchRows.get(id);
    if (!ours || !theirs) {
      b0 = b1 = pub = Number.POSITIVE_INFINITY;
      break;
    }
    b0 = Math.max(b0, Math.abs(ours.B0 - theirs.B0));
    b1 = Math.max(b1, Math.abs(ours.B1 - theirs.B1));
    pub = Math.max(pub, Math.abs(ours.engine - theirs.v2mPublished));
  }
  for (const [name, diff] of [["per-game B0 probability (3,690 games)", b0], ["per-game B1 probability (3,690 games)", b1], ["per-game v2m-as-published probability", pub]] as const) {
    checks.push({ name, ours: "rows", research: "rows.csv", maxAbsDifference: diff, passed: diff <= TOLERANCE });
  }
}
// Fold tables, full precision for the banded ones (the research stores them unrounded).
for (const test of SEASONS) {
  const fold = folds.get(test) as Fold;
  const theirs = research.folds[String(test)];
  BANDED.forEach((s) => BANDS.forEach((band, b) => near(`fold ${test} banded ${s} ${band}`, fold.B1.banded[s as "Q" | "P" | "A"][b], theirs.bandedByV2mMinutes.table[s][band])));
  same(
    `fold ${test} banded cells (n, absent)`,
    BANDED.flatMap((s) => BANDS.map((band, b) => [s, band, fold.bandedRaw[s][b].n, fold.bandedRaw[s][b].absent])),
    theirs.bandedByV2mMinutes.cells.map((c) => [c.status, c.band, c.n, c.absent]),
  );
  same(`fold ${test} unbanded table (4 decimals, as stored)`, Object.fromEntries(ORDER.map((s) => [s, round(fold.B0[s], 4)])), theirs.unbanded.table);
  same(`fold ${test} unbanded cells`, fold.unbandedCells, theirs.unbanded.cells);
  same(`fold ${test} small-cell notes`, fold.notes, []);
}
// The final table, all three seasons: the research's, and the frozen one.
{
  const ours = finalBanded.table;
  const theirs = research.finalBandedTableAllThreeSeasons.byV2mMinutes;
  BANDED.forEach((s) => BANDS.forEach((band, b) => near(`final banded ${s} ${band}`, ours.banded[s as "Q" | "P" | "A"][b], theirs.table[s][band])));
  near("final unbanded O (the research's refit; not used by v2a)", ours.unbanded.O, research.inSampleUnbanded.table.O);
  near("final unbanded D (the research's refit; not used by v2a)", ours.unbanded.D, research.inSampleUnbanded.table.D);
  same(
    "final banded cells (n, absent)",
    BANDED.flatMap((s) => BANDS.map((band, b) => [s, band, finalBanded.raw[s][b].n, finalBanded.raw[s][b].absent])),
    theirs.cells.map((c) => [c.status, c.band, c.n, c.absent]),
  );
  same("final unbanded cells", finalUnbanded.cells, research.inSampleUnbanded.cells);
  same(
    "V2A_STATUS_TABLE's Q/P/A cells equal the research final table bit for bit",
    { edges: ours.edges, banded: ours.banded },
    { edges: [...V2A_STATUS_TABLE.edges], banded: { Q: [...V2A_STATUS_TABLE.banded.Q], P: [...V2A_STATUS_TABLE.banded.P], A: [...V2A_STATUS_TABLE.banded.A] } },
  );
  same("V2A_STATUS_TABLE's O and D equal v2m's (INJURY_STATUS_TABLE)", { ...V2A_STATUS_TABLE.unbanded }, { O: INJURY_STATUS_TABLE.O, D: INJURY_STATUS_TABLE.D });
}
// The comparison, at the research output's rounding.
{
  const theirs = research.B1minusB0;
  same("B1 - B0 pooled (7 decimals)", { difference: round(comparison.pooled.difference, 7), lower: round(comparison.pooled.lower, 7), upper: round(comparison.pooled.upper, 7), dates: comparison.pooled.dates, draws: comparison.pooled.draws }, theirs.pooled);
  same(
    "B1 - B0 by season (7 decimals)",
    comparison.bySeason.map((r) => ({ season: r.season, games: r.games, difference: round(r.difference, 7), lower: round(r.lower, 7), upper: round(r.upper, 7), dates: r.dates })),
    theirs.bySeason,
  );
  same("B1 - B0 log loss (7 decimals)", round(comparison.logLossDifference, 7), theirs.logLossDifference);
  same("calibration slopes (4 decimals)", { candidate: round(slope.candidate, 4), reference: round(slope.reference, 4), difference: round(slope.candidate - slope.reference, 4) }, theirs.slope);
  const rounded = (m: ReturnType<typeof metrics>) => ({ games: m.games, brier: round(m.brier, 7), logLoss: round(m.logLoss, 7), calibrationSlope: round(m.calibrationSlope, 4), calibrationIntercept: round(m.calibrationIntercept, 4) });
  for (const arm of ["B0", "B1"] as const) {
    same(`arm ${arm} pooled metrics`, rounded(arms[arm].pooled), research.arms[arm].pooled);
    same(`arm ${arm} metrics by season`, Object.fromEntries(SEASONS.map((s) => [s, rounded(arms[arm].bySeason[s])])), research.arms[arm].bySeason);
  }
  const g = research.gate.condition5.correctnessGainV2mMinutes;
  same(
    "correctness gain, v2m minutes (4 decimals)",
    {
      listings: gain.listings,
      meanWeight: { B0: round(gain.meanWeight.B0, 4), B1: round(gain.meanWeight.B1, 4) },
      ratio: round(gain.ratio, 4),
      holds: gain.holds,
      bySeason: Object.fromEntries(Object.entries(gain.bySeason).map(([s, v]) => [s, { listings: v.listings, B0: round(v.B0, 4), B1: round(v.B1, 4) }])),
    },
    g,
  );
  same("research gate recorded as passed", research.gate.passed && research.gate.condition5.passed, true);
}
for (const check of checks) if (!check.passed) problems.push(`reproduction: ${check.name}`);

// ---------------------------------------------------------------------------
// Tests at this commit
// ---------------------------------------------------------------------------

log("tests");
const tests = (() => {
  const result = spawnSync("corepack", ["pnpm", "exec", "vitest", "run", ...TESTS], { cwd: root, encoding: "utf-8" });
  const summary = `${result.stdout ?? ""}${result.stderr ?? ""}`.split("\n").filter((line) => /Test Files|Tests /.test(line)).map((line) => line.replace(/\u001b\[[0-9;]*m/g, "").trim());
  const missing = TESTS.filter((file) => !fs.existsSync(path.join(root, file)));
  // Every listed file must exist and run: vitest treats a missing path as a filter and passes.
  const allRan = summary.some((line) => line === `Test Files  ${TESTS.length} passed (${TESTS.length})`);
  return { files: TESTS, missing, exitCode: result.status, summary, passed: result.status === 0 && missing.length === 0 && allRan };
})();
if (!tests.passed) problems.push("tests");

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

const commit = (() => {
  const result = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf-8" });
  return result.status === 0 ? result.stdout.trim() : null;
})();
const passed = problems.length === 0;
const output = {
  model: V2A_MODEL_VERSION,
  mode: smoke ? "smoke: the same computation, written outside docs/. Not the record." : "gate",
  commit,
  note:
    "A reproduction, not a new test. v2a's registered development check is the research run of 2026-12-13 (docs/live/research/2026-12-13-review/, D3), whose gate passed on its non-inferiority branch with the correctness gain. This run recomputes its leave-one-season-out arms B0 (v2m, unbanded table) and B1 (v2m, banded table) and its final table with the repository's shipped code and requires every number to match. Differences are B1 minus B0: negative means a lower (better) Brier score. The interval is not wholly below zero, so this is no evidence that v2a forecasts better than v2m.",
  research: Object.fromEntries(Object.entries(RESEARCH_FILES).map(([key, value]) => [key, value])),
  tolerance: TOLERANCE,
  frozenTable: V2A_STATUS_TABLE,
  harness: {
    games: ids.length,
    maxAbsPublishedTableMinusEngine: maxPublishedMinusEngine,
    maxAbsLiveMinusEngineAbsenceV2a: maxLiveMinusEngineAbsence,
  },
  recomputed: {
    B1minusB0: comparison,
    arms,
    correctnessGain: gain,
    folds: Object.fromEntries(SEASONS.map((s) => {
      const fold = folds.get(s) as Fold;
      return [s, { B0: fold.B0, B1: fold.B1, bandedCells: fold.bandedRaw, unbandedCells: fold.unbandedCells }];
    })),
    finalTable: { table: finalBanded.table, bandedCells: finalBanded.raw, unbandedCells: finalUnbanded.cells },
  },
  checks,
  tests,
  problems,
  passed,
  words: passed ? "reproduced: the shipped code gives the research run's numbers and its frozen table" : "failed",
  games: ids.map((id) => {
    const rec = recs.get(id) as GameRec;
    const p = probs.get(id);
    return { id, season: rec.season, etDate: rec.etDate, y: rec.y, B0: p?.B0 ?? null, B1: p?.B1 ?? null };
  }),
};
if (fs.existsSync(TARGET)) throw new Error("docs/live/evaluation-v2a-stage-a.json appeared during the run.");
if (gate && fs.existsSync(OUT)) throw new Error(`${path.relative(root, OUT)} exists.`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(output, null, 2)}\n`, "utf-8");
log(`wrote ${smoke ? OUT : path.relative(root, OUT)}`);
console.log(
  JSON.stringify(
    {
      passed,
      problems,
      B1minusB0: { pooled: round(comparison.pooled.difference, 7), lower: round(comparison.pooled.lower, 7), upper: round(comparison.pooled.upper, 7), bySeason: bySeason.map((r) => round(r.difference, 7)) },
      slope: { B1: round(slope.candidate, 4), B0: round(slope.reference, 4) },
      correctnessGain: { listings: gain.listings, B0: round(gain.meanWeight.B0, 4), B1: round(gain.meanWeight.B1, 4) },
      failedChecks: checks.filter((c) => !c.passed).map((c) => c.name),
      tests: tests.summary,
    },
    null,
    1,
  ),
);
if (!passed) process.exit(2);
