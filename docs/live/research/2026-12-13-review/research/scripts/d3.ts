// D3 (research-protocol.md, 548 review follow-up, 2026-12-13): status weights banded by expected minutes.
//
// Development data only (2021-22 to 2023-24 scored, 2020-21 warm-up), all through
// scripts/live/v4/dev-data.ts (directly or via references.ts / engine-run.ts), which refuses 2024-25+.
//
// Method. Each engine (v2, v2m with its rules on) is replayed once, exactly as v2FinalRows and
// evaluate-v2m's runArm replay it, with v2's published table. The status table only enters the
// forecast through the absence offset: p = clamp(Φ((plain − β(absH − absA)) / sqrt(σ² + var))),
// and never enters the rating update (which uses actual absences). So for each qualifying game the
// replay stores the plain margin, the rating variance, and each final-point listing with the
// engine's lost value and expected minutes at that game (from games before it); any table's
// probability is then recomputed from those. The recomputation is checked to equal the engine's own
// final probability exactly under the published table, for both engines.
//
// Run from the worktree: corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/d3.ts

import * as path from "node:path";
import * as v2 from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/injury-model";
import * as v2m from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/injury-model-v2m";
import { clampProbability, normalCdf } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/math";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, LIVE_PARAMS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/params";
import { V2M_INJURY_PARAMS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/params-v2m";
import { replayRatings, type FilterState } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/ratings";
import type { SeasonGame } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/types";
import type { StatusCode } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/availability";
import { brier, calibrationFit, logLoss, pairedDateBootstrap, round, type ScoredGame } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/eval-metrics";
import { devAvailability, devGames, devStoredBoxLookup, filesRead } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/dev-data";
import { fitStatusTable, isQualifying, REPORT_SEASONS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/engine-run";
import { v2FinalRows } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/references";
import { OUT, writeCsv, writeJson } from "./common";

const SEED = "20261213";
const DRAWS = 10_000;
const SEASONS = [2022, 2023, 2024] as const;
const BANDS = ["<15", "15-24", ">=24"] as const;
const BANDED: StatusCode[] = ["Q", "P", "A"];
const ORDER: StatusCode[] = ["O", "D", "Q", "P", "A"];
const MIN_CELL = 30;
const bandOf = (minutes: number) => (minutes < 15 ? 0 : minutes < 24 ? 1 : 2);
const log = (m: string) => console.log(`[d3] ${m}`);

// ---------------------------------------------------------------------------
// Data, exactly as v2FinalRows / evaluate-v2m
// ---------------------------------------------------------------------------

const all = devGames(2005, 2024);
const base = replayRatings(all.filter((game) => game.season < 2021), LIVE_PARAMS).state;
const availability = devAvailability(REPORT_SEASONS);
const boxScores = devStoredBoxLookup([2021, ...REPORT_SEASONS]);
const replayGames = all.filter((game) => game.season >= 2021);
const copyBase = (): FilterState => ({ mean: Float64Array.from(base.mean), cov: Float64Array.from(base.cov) });
const outcome = (game: SeasonGame): 0 | 1 => ((game.homeScore as number) > (game.awayScore as number) ? 1 : 0);

type Listing = {
  teamId: string;
  athleteId: string | null;
  sign: 1 | -1;
  status: StatusCode;
  lost: number;
  minutes: number;
  /** Team box exists: the listing is in the table's fitting population (athleteId non-null too). */
  inPopulation: boolean;
  played: boolean | null;
};
type GameRec = {
  id: string;
  season: number;
  etDate: string;
  y: 0 | 1;
  plain: number;
  variance: number;
  pEngine: number;
  listings: Listing[];
};

function collect(engine: "v2" | "v2m"): Map<string, GameRec> {
  const games = new Map<string, GameRec>();
  const injury = engine === "v2" ? INJURY_PARAMS : V2M_INJURY_PARAMS;
  const tracker = engine === "v2" ? v2.createTracker() : v2m.createTracker();
  const lostOf = (id: string) => (engine === "v2" ? v2.lostValue(tracker.book, id, injury) : v2m.lostValue(tracker.book as v2m.PlayerBook, id, injury));
  const minutesOf = (id: string) => {
    if (engine === "v2m") return v2m.expectedMinutesOf(tracker.book as v2m.PlayerBook, id, injury);
    const track = tracker.book.get(id);
    return !track || track.gameWeight === 0 ? 0 : track.gameMinutes / track.gameWeight;
  };
  const onForecast = (row: v2.ForecastRow) => {
    if (!isQualifying(row.game, availability)) return;
    const game = row.game;
    const box = boxScores(game.id);
    const listings: Listing[] = [];
    for (const entry of row.availability?.final?.rows ?? []) {
      if (entry.teamId !== game.homeId && entry.teamId !== game.awayId) continue;
      const teamBox = box?.[entry.teamId];
      listings.push({
        teamId: entry.teamId,
        athleteId: entry.athleteId,
        sign: entry.teamId === game.homeId ? 1 : -1,
        status: entry.status,
        lost: entry.athleteId === null ? 0 : lostOf(entry.athleteId),
        minutes: entry.athleteId === null ? 0 : minutesOf(entry.athleteId),
        inPopulation: entry.athleteId !== null && teamBox !== undefined,
        played: entry.athleteId === null || !teamBox ? null : teamBox.some((line) => line[0] === entry.athleteId),
      });
    }
    games.set(game.id, {
      id: game.id,
      season: game.season,
      etDate: game.etDate,
      y: outcome(game),
      plain: row.plain.expectedMargin,
      variance: row.plain.ratingVariance,
      pEngine: row.final.homeWinProbability,
      listings,
    });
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
  };
  if (engine === "v2") v2.replayInjuryModel({ ...input, injury, tracker: tracker as v2.AvailabilityTracker });
  else v2m.replayInjuryModel({ ...input, injury, tracker: tracker as v2m.AvailabilityTracker });
  return games;
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

type Weight = (status: StatusCode, minutes: number) => number;
type Cell = { n: number; absent: number };

function unbandedTable(listings: readonly Listing[]) {
  const cells = Object.fromEntries(ORDER.map((s) => [s, { n: 0, absent: 0 }])) as Record<StatusCode, Cell>;
  for (const l of listings) {
    if (!l.inPopulation) continue;
    cells[l.status].n += 1;
    if (l.played === false) cells[l.status].absent += 1;
  }
  // v2's rule (fit-injury.ts / engine-run.ts fitStatusTable), operation for operation.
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
  return { table, cells, pooledGroups: groups.map((g) => g.codes.join("+")) };
}

function bandedTable(listings: readonly Listing[], unbanded: Record<StatusCode, number>) {
  // Raw cells.
  const raw = Object.fromEntries(BANDED.map((s) => [s, BANDS.map(() => ({ n: 0, absent: 0 }))])) as Record<string, Cell[]>;
  for (const l of listings) {
    if (!l.inPopulation || !BANDED.includes(l.status)) continue;
    const cell = raw[l.status][bandOf(l.minutes)];
    cell.n += 1;
    if (l.played === false) cell.absent += 1;
  }
  // Step 1: a cell with fewer than 30 listings is pooled with its neighbouring band toward 15-24.
  const notes: string[] = [];
  const effective = {} as Record<string, Cell[]>;
  const memberOf = {} as Record<string, string[]>;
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
      notes.push(`${s} 15-24 (after pooling) has n=${sums[1].n} < 30: all bands of ${s} pooled (not foreseen by the protocol)`);
      const total = { n: raw[s].reduce((t, c) => t + c.n, 0), absent: raw[s].reduce((t, c) => t + c.absent, 0) };
      effective[s] = [total, total, total];
      memberOf[s] = ["all", "all", "all"];
    } else {
      effective[s] = [0, 1, 2].map((b) => sums[groupOf[b]]);
      memberOf[s] = [0, 1, 2].map((b) => [0, 1, 2].filter((x) => groupOf[x] === groupOf[b]).map((x) => BANDS[x]).join("+"));
    }
  }
  // Step 2: within each band, Q, P, A pooled (v2's adjacent rule) until absence never rises as status improves.
  const pooled = Object.fromEntries(BANDED.map((s) => [s, [0, 0, 0]])) as Record<string, number[]>;
  const statusGroups: string[][] = [];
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
    statusGroups.push(groups.map((g) => g.codes.join("+")));
    for (const g of groups) for (const code of g.codes) pooled[code][b] = g.absent / g.count;
  }
  const weight: Weight = (status, minutes) => (BANDED.includes(status) ? pooled[status][bandOf(minutes)] : unbanded[status]);
  const cells = BANDED.flatMap((s) =>
    BANDS.map((band, b) => ({
      status: s,
      band,
      n: raw[s][b].n,
      absent: raw[s][b].absent,
      rawRate: raw[s][b].n > 0 ? round(raw[s][b].absent / raw[s][b].n, 4) : null,
      bandPooledWith: memberOf[s][b],
      pooledRate: round(pooled[s][b], 4),
    })),
  );
  return {
    weight,
    report: {
      cells,
      unbandedStatuses: { O: round(unbanded.O, 4), D: round(unbanded.D, 4) },
      statusPoolingByBand: Object.fromEntries(BANDS.map((band, b) => [band, statusGroups[b]])),
      smallCellNotes: notes,
      table: Object.fromEntries(BANDED.map((s) => [s, Object.fromEntries(BANDS.map((band, b) => [band, pooled[s][b]]))])),
    },
  };
}

// ---------------------------------------------------------------------------
// Probabilities under a table
// ---------------------------------------------------------------------------

const SIGMA2 = LIVE_PARAMS.sigma * LIVE_PARAMS.sigma;
function absence(rec: GameRec, sign: 1 | -1, weight: Weight): number {
  // Same summation order as expectedAbsence: report rows in order, one team at a time.
  let total = 0;
  for (const l of rec.listings) {
    if (l.sign !== sign || l.athleteId === null) continue;
    total += weight(l.status, l.minutes) * l.lost;
  }
  return total;
}
function probability(rec: GameRec, weight: Weight): number {
  const adjustment = -INJURY_PARAMS.beta * (absence(rec, 1, weight) - absence(rec, -1, weight));
  const margin = rec.plain + adjustment;
  return clampProbability(normalCdf(margin / Math.sqrt(SIGMA2 + rec.variance)));
}
const published: Weight = (status) => INJURY_STATUS_TABLE[status];

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

log("replay v2");
const recV2 = collect("v2");
log("replay v2m (rules on)");
const recV2m = collect("v2m");

// Harness checks.
const reference = v2FinalRows();
const ids = [...reference.keys()];
const problems: string[] = [];
if (ids.length !== 3690) problems.push(`reference has ${ids.length} games`);
if (recV2.size !== ids.length || recV2m.size !== ids.length) problems.push(`collected ${recV2.size}/${recV2m.size} games`);
let maxEngineV2 = 0;
let maxEngineV2m = 0;
let maxReferenceV2 = 0;
for (const id of ids) {
  const a = recV2.get(id) as GameRec;
  const b = recV2m.get(id) as GameRec;
  maxEngineV2 = Math.max(maxEngineV2, Math.abs(probability(a, published) - a.pEngine));
  maxEngineV2m = Math.max(maxEngineV2m, Math.abs(probability(b, published) - b.pEngine));
  maxReferenceV2 = Math.max(maxReferenceV2, Math.abs(a.pEngine - (reference.get(id) as ScoredGame).p));
}
if (maxEngineV2 !== 0 || maxEngineV2m !== 0 || maxReferenceV2 !== 0) problems.push(`recomputation differs: v2 ${maxEngineV2}, v2m ${maxEngineV2m}, ref ${maxReferenceV2}`);
// The unbanded rule on all three seasons must give v2's published table and counts; and equal engine-run's fitStatusTable.
const allListings = ids.flatMap((id) => (recV2.get(id) as GameRec).listings);
const inSample = unbandedTable(allListings);
const registered = fitStatusTable([...SEASONS]);
const publishedCounts = { O: 27765, D: 422, Q: 3762, P: 1148, A: 3221 };
// Disclosed, not blocking: dev-data's name index leaves out the closed seasons' identities, so a few
// listings v2's original fit resolved (fit-injury.ts, loadAvailabilityData) stay unresolved here.
const publishedVsDevData: Record<string, unknown> = {};
for (const s of ORDER) {
  publishedVsDevData[s] = { publishedRate: INJURY_STATUS_TABLE[s], devDataRate: round(inSample.table[s], 6), publishedRows: publishedCounts[s], devDataRows: inSample.cells[s].n };
  if (inSample.table[s] !== registered.table[s] || inSample.cells[s].n !== registered.counts[s]) problems.push(`in-sample ${s} differs from engine-run fitStatusTable`);
}
// LOSO unbanded tables must also equal engine-run's fitStatusTable on the same two seasons.
for (const test of SEASONS) {
  const fitSeasons = SEASONS.filter((s) => s !== test);
  const mine = unbandedTable(ids.filter((id) => fitSeasons.includes((recV2.get(id) as GameRec).season as 2022)).flatMap((id) => (recV2.get(id) as GameRec).listings));
  const theirs = fitStatusTable(fitSeasons);
  for (const s of ORDER) if (mine.table[s] !== theirs.table[s] || mine.cells[s].n !== theirs.counts[s]) problems.push(`fold ${test}: ${s} differs from fitStatusTable`);
}
const harness = { games: ids.length, maxAbsRecomputeMinusEngine: { v2: maxEngineV2, v2m: maxEngineV2m }, maxAbsEngineMinusV2FinalRows: maxReferenceV2, unbandedRuleEqualsEngineRunFitStatusTable: problems.length === 0, publishedVsDevDataInSample: publishedVsDevData, problems };
log(`harness ${JSON.stringify(harness)}`);
if (problems.length > 0) {
  writeJson(path.join(OUT, "d3/harness-failed.json"), harness);
  throw new Error(`D3 harness failed: ${problems.join("; ")}`);
}

// Folds: tables fitted without the test season.
type FoldTables = { A0: Weight; A1: Weight; B0: Weight; B1: Weight };
const folds = new Map<number, FoldTables>();
const foldReports: Record<string, unknown> = {};
const listingsOf = (recs: Map<string, GameRec>, seasons: readonly number[]) =>
  ids.filter((id) => seasons.includes((recs.get(id) as GameRec).season)).flatMap((id) => (recs.get(id) as GameRec).listings);
for (const test of SEASONS) {
  const fitSeasons = SEASONS.filter((s) => s !== test);
  const unbV2 = unbandedTable(listingsOf(recV2, fitSeasons));
  const unbV2m = unbandedTable(listingsOf(recV2m, fitSeasons));
  const banV2 = bandedTable(listingsOf(recV2, fitSeasons), unbV2.table);
  const banV2m = bandedTable(listingsOf(recV2m, fitSeasons), unbV2m.table);
  folds.set(test, {
    A0: (s) => unbV2.table[s],
    A1: banV2.weight,
    B0: (s) => unbV2m.table[s],
    B1: banV2m.weight,
  });
  foldReports[String(test)] = {
    fitSeasons,
    unbanded: { table: Object.fromEntries(ORDER.map((s) => [s, round(unbV2.table[s], 4)])), cells: unbV2.cells, pooledGroups: unbV2.pooledGroups },
    unbandedSameForV2m: ORDER.every((s) => unbV2.table[s] === unbV2m.table[s]),
    bandedByV2Minutes: banV2.report,
    bandedByV2mMinutes: banV2m.report,
  };
}
const finalV2 = bandedTable(listingsOf(recV2, SEASONS), inSample.table);
const finalV2m = bandedTable(listingsOf(recV2m, SEASONS), unbandedTable(listingsOf(recV2m, SEASONS)).table);

// Arms.
type Arm = "A0" | "A1" | "B0" | "B1";
const ARMS: Arm[] = ["A0", "A1", "B0", "B1"];
const recOf = (arm: Arm) => (arm.startsWith("A") ? recV2 : recV2m);
const armRows = {} as Record<Arm | "v2Published" | "v2mPublished", ScoredGame[]>;
for (const arm of ARMS) {
  armRows[arm] = ids.map((id) => {
    const rec = recOf(arm).get(id) as GameRec;
    return { id, season: rec.season, p: probability(rec, (folds.get(rec.season) as FoldTables)[arm]), y: rec.y };
  });
}
armRows.v2Published = ids.map((id) => reference.get(id) as ScoredGame);
armRows.v2mPublished = ids.map((id) => {
  const rec = recV2m.get(id) as GameRec;
  return { id, season: rec.season, p: rec.pEngine, y: rec.y };
});
const dateOf = (id: string) => (recV2.get(id) as GameRec).etDate;

const metrics = (rows: ScoredGame[]) => {
  const cal = calibrationFit(rows);
  return { games: rows.length, brier: round(brier(rows), 7), logLoss: round(logLoss(rows), 7), calibrationSlope: round(cal.slope, 4), calibrationIntercept: round(cal.intercept, 4) };
};
const armMetrics = Object.fromEntries(
  (Object.keys(armRows) as Array<keyof typeof armRows>).map((arm) => [
    arm,
    { pooled: metrics(armRows[arm]), bySeason: Object.fromEntries(SEASONS.map((s) => [s, metrics(armRows[arm].filter((r) => r.season === s))])) },
  ]),
);

function compare(cand: Arm, ref: Arm) {
  const pooled = pairedDateBootstrap(armRows[cand], armRows[ref], dateOf, SEED, DRAWS);
  const bySeason = SEASONS.map((s) => {
    const iv = pairedDateBootstrap(armRows[cand].filter((r) => r.season === s), armRows[ref].filter((r) => r.season === s), dateOf, SEED, DRAWS);
    return { season: s, games: armRows[cand].filter((r) => r.season === s).length, difference: round(iv.difference, 7), lower: round(iv.lower, 7), upper: round(iv.upper, 7), dates: iv.clusters };
  });
  const ll = round(logLoss(armRows[cand]) - logLoss(armRows[ref]), 7);
  const slope = { candidate: calibrationFit(armRows[cand]).slope, reference: calibrationFit(armRows[ref]).slope };
  return {
    pooled: { difference: round(pooled.difference, 7), lower: round(pooled.lower, 7), upper: round(pooled.upper, 7), dates: pooled.clusters, draws: pooled.draws },
    bySeason,
    logLossDifference: ll,
    slope: { candidate: round(slope.candidate, 4), reference: round(slope.reference, 4), difference: round(slope.candidate - slope.reference, 4) },
    _raw: { pooled, slope },
  };
}
const AB = compare("A1", "A0");
const BB = compare("B1", "B0");

// Correctness gain: listed A or P at the final point, 24+ expected minutes (the arm's measure), then played.
function correctness(arm0: Arm, arm1: Arm) {
  const recs = recOf(arm0);
  let n = 0;
  let w0 = 0;
  let w1 = 0;
  const bySeason: Record<string, { n: number; w0: number; w1: number }> = {};
  for (const id of ids) {
    const rec = recs.get(id) as GameRec;
    const t = folds.get(rec.season) as FoldTables;
    for (const l of rec.listings) {
      if (!l.inPopulation || l.played !== true || (l.status !== "A" && l.status !== "P") || l.minutes < 24) continue;
      n += 1;
      w0 += t[arm0](l.status, l.minutes);
      w1 += t[arm1](l.status, l.minutes);
      const b = (bySeason[rec.season] = bySeason[rec.season] ?? { n: 0, w0: 0, w1: 0 });
      b.n += 1;
      b.w0 += t[arm0](l.status, l.minutes);
      b.w1 += t[arm1](l.status, l.minutes);
    }
  }
  return {
    listings: n,
    meanWeight: { [arm0]: round(w0 / n, 4), [arm1]: round(w1 / n, 4) },
    ratio: round(w1 / w0, 4),
    holds: w1 / n <= 0.5 * (w0 / n),
    bySeason: Object.fromEntries(Object.entries(bySeason).map(([s, b]) => [s, { listings: b.n, [arm0]: round(b.w0 / b.n, 4), [arm1]: round(b.w1 / b.n, 4) }])),
  };
}
const gainA = correctness("A0", "A1");
const gainB = correctness("B0", "B1");

function gateFor(cmp: typeof AB, gain: typeof gainA) {
  const c1wholly = cmp._raw.pooled.upper < 0;
  const c1noninf = cmp._raw.pooled.upper <= 0.0002 && gain.holds;
  const c2 = Math.abs(cmp._raw.slope.candidate - cmp._raw.slope.reference) <= 0.02;
  const c3 = cmp.bySeason.every((row) => row.difference <= 0.0005);
  return {
    c1: { passed: c1wholly || c1noninf, intervalWhollyBelowZero: c1wholly, upperAtMost0002AndGain: c1noninf, upper: cmp.pooled.upper },
    c2: { passed: c2, slopeDifference: cmp.slope.difference, limit: 0.02 },
    c3: { passed: c3, worstSeason: Math.max(...cmp.bySeason.map((r) => r.difference)), limit: 0.0005 },
  };
}
const gA = gateFor(AB, gainA);
const gB = gateFor(BB, gainB);
const gate = {
  condition1: gA.c1,
  condition2: gA.c2,
  condition3: gA.c3,
  condition4: { passed: gainA.holds, ...gainA },
  condition5: { passed: gB.c1.passed && gB.c2.passed && gB.c3.passed, c1: gB.c1, c2: gB.c2, c3: gB.c3, correctnessGainV2mMinutes: gainB },
};
const passed = gate.condition1.passed && gate.condition2.passed && gate.condition3.passed && gate.condition4.passed && gate.condition5.passed;
const strip = (cmp: typeof AB) => {
  const { _raw, ...rest } = cmp;
  void _raw;
  return rest;
};

writeJson(path.join(OUT, "d3/results.json"), {
  protocol: "research-protocol.md D3 (SHA-256 4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461)",
  note: "Differences are candidate minus reference (negative = better). Intervals: pairedDateBootstrap, 10,000 draws over ET dates, seed 20261213; per-season intervals use the same seed on that season's dates. Tables are fitted leave one season out; v2Published and v2mPublished use v2's published in-sample table (reference only).",
  harness,
  gate: { passed, ...gate },
  A1minusA0: strip(AB),
  B1minusB0: strip(BB),
  arms: armMetrics,
  folds: foldReports,
  finalBandedTableAllThreeSeasons: { byV2Minutes: finalV2.report, byV2mMinutes: finalV2m.report },
  inSampleUnbanded: { table: inSample.table, cells: inSample.cells },
  filesRead: filesRead(),
});

writeCsv(
  path.join(OUT, "d3/rows.csv"),
  ["gameId", "etDate", "season", "homeWon", "A0_homeWinProbability", "A1_homeWinProbability", "B0_homeWinProbability", "B1_homeWinProbability", "v2Published_homeWinProbability", "v2mPublished_homeWinProbability"],
  ids.map((id, i) => {
    const rec = recV2.get(id) as GameRec;
    return [id, rec.etDate, rec.season, rec.y, armRows.A0[i].p, armRows.A1[i].p, armRows.B0[i].p, armRows.B1[i].p, armRows.v2Published[i].p, armRows.v2mPublished[i].p];
  }),
);
// Listings, for recomputing the correctness gain and the tables.
const listingRows: Array<Array<string | number | null>> = [];
for (const id of ids) {
  const a = recV2.get(id) as GameRec;
  const b = recV2m.get(id) as GameRec;
  const t = folds.get(a.season) as FoldTables;
  a.listings.forEach((l, i) => {
    const m = b.listings[i];
    if (m.athleteId !== l.athleteId || m.status !== l.status) throw new Error("listing order differs between engines");
    listingRows.push([
      id, a.season, a.etDate, l.teamId, l.sign === 1 ? "home" : "away", l.athleteId, l.status,
      l.inPopulation ? 1 : 0, l.played === null ? null : l.played ? 1 : 0,
      l.minutes, m.minutes, l.lost, m.lost,
      t.A0(l.status, l.minutes), t.A1(l.status, l.minutes), t.B0(l.status, m.minutes), t.B1(l.status, m.minutes),
    ]);
  });
}
writeCsv(
  path.join(OUT, "d3/listings.csv"),
  ["gameId", "season", "etDate", "teamId", "side", "athleteId", "status", "inTablePopulation", "played", "v2ExpectedMinutes", "v2mExpectedMinutes", "v2LostValue", "v2mLostValue", "A0_weight", "A1_weight", "B0_weight", "B1_weight"],
  listingRows,
);

log(`gate passed: ${passed}`);
console.log(JSON.stringify({ gate: { passed, ...gate }, A1minusA0: strip(AB), B1minusB0: strip(BB) }, null, 1));
