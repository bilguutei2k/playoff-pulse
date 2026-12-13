// D5 (research-protocol.md, 548 review follow-up, 2026-12-13): star under-pricing.
//
// The 3,690 development games (2021-22 to 2023-24; 2020-21 warm-up), v2 replayed exactly as
// v2FinalRows and evaluate-v2m's runArm replay it. "Told participation" is v2's own: the absentees
// are the rotation players (v2's rule: the team's last ten rosters plus anyone on the final report)
// who did not play, as `teamAbsences` returns them (the construction evaluate-v2m's registered
// starShortfall uses; reproduced below as a harness check).
//
// Residual = final margin (uncapped) − [v2 plain expected margin − β (actual home − actual away)].
// Regressors, home minus away: S1 Σ lost, S2 Σ lost², S3 (Σ lost)², S4 Σ value × expected minutes / 48,
// value = the as-of 548 Stage 1 value from the frozen book (SCORE_COEFFICIENTS, SCORE_BOOK) on score
// games strictly before the game's ET date. Score games are read for 2018-19 to 2023-24 only.
//
// Run from the worktree: corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/d5.ts

import * as path from "node:path";
import * as v2 from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/injury-model";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, LIVE_PARAMS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/params";
import { replayRatings, type FilterState } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/ratings";
import type { SeasonGame } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/season/types";
import { playerValuesOnDate, walkDates, type BookValue } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/book";
import { SCORE_BOOK, SCORE_COEFFICIENTS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/params";
import type { ScoreGame } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/types";
import { round } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/eval-metrics";
import { devAvailability, devGames, devStoredBoxLookup, filesRead } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/dev-data";
import { isQualifying, REPORT_SEASONS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/engine-run";
import { v2FinalRows } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/references";
import { OUT, assertOpenSeason, invert, scoreGameLoader, wlsClustered, writeCsv, writeJson } from "./common";

const SEASONS = [2022, 2023, 2024] as const;
const SCORE_SEASONS = [2019, 2020, 2021, 2022, 2023, 2024];
const BETA = INJURY_PARAMS.beta;
const log = (m: string) => console.log(`[d5] ${m}`);

// ---------------------------------------------------------------------------
// v2 replay with told participation
// ---------------------------------------------------------------------------

const all = devGames(2005, 2024);
const base = replayRatings(all.filter((game) => game.season < 2021), LIVE_PARAMS).state;
const availability = devAvailability(REPORT_SEASONS);
const boxScores = devStoredBoxLookup([2021, ...REPORT_SEASONS]);
const replayGames = all.filter((game) => game.season >= 2021);
const copyBase = (): FilterState => ({ mean: Float64Array.from(base.mean), cov: Float64Array.from(base.cov) });

type Absentee = { sign: 1 | -1; athleteId: string; lost: number; minutes: number; value: number | null; hasPiece: boolean };
type Rec = { id: string; season: number; etDate: string; margin: number; plain: number; actualHome: number; actualAway: number; told: boolean; absent: Absentee[] };
const recs = new Map<string, Rec>();
const tracker = v2.createTracker();
const minutesOf = (id: string) => {
  const t = tracker.book.get(id);
  return !t || t.gameWeight === 0 ? 0 : t.gameMinutes / t.gameWeight;
};
v2.replayInjuryModel({
  games: replayGames,
  state: copyBase(),
  stateSeason: 2020,
  params: LIVE_PARAMS,
  injury: INJURY_PARAMS,
  statusTable: INJURY_STATUS_TABLE,
  boxScores,
  availability,
  tracker,
  onForecast: (row) => {
    if (!isQualifying(row.game, availability)) return;
    const g: SeasonGame = row.game;
    recs.set(g.id, {
      id: g.id,
      season: g.season,
      etDate: g.etDate,
      margin: (g.homeScore as number) - (g.awayScore as number),
      plain: row.plain.expectedMargin,
      actualHome: 0,
      actualAway: 0,
      told: false,
      absent: [],
    });
  },
  onAbsences: (game, teamId, absences) => {
    const rec = recs.get(game.id);
    if (!rec) return;
    const sign: 1 | -1 = teamId === game.homeId ? 1 : -1;
    rec.told = true;
    if (sign === 1) rec.actualHome = absences.actual;
    else rec.actualAway = absences.actual;
    for (const entry of absences.absent) rec.absent.push({ sign, athleteId: entry.athleteId, lost: entry.lost, minutes: minutesOf(entry.athleteId), value: null, hasPiece: false });
  },
});

const reference = v2FinalRows();
const ids = [...reference.keys()];
if (ids.length !== 3690 || recs.size !== 3690) throw new Error(`games: reference ${ids.length}, collected ${recs.size}`);
const missingTold = ids.filter((id) => !(recs.get(id) as Rec).told).length;
log(`3,690 games; ${missingTold} without a box score (no told participation)`);

// ---------------------------------------------------------------------------
// As-of 548 Stage 1 values (frozen book), strictly before each game's date
// ---------------------------------------------------------------------------

for (const s of SCORE_SEASONS) assertOpenSeason(s);
const scoreGames: ScoreGame[] = SCORE_SEASONS.flatMap((s) => scoreGameLoader(s));
if (scoreGames.some((g) => g.season > 2024)) throw new Error("closed season in score games");
log(`${scoreGames.length} score games, seasons ${SCORE_SEASONS[0]}-${SCORE_SEASONS[SCORE_SEASONS.length - 1]}`);
const needed = new Map<string, Set<string>>(); // etDate -> athleteIds
for (const id of ids) {
  const rec = recs.get(id) as Rec;
  const set = needed.get(rec.etDate) ?? new Set<string>();
  for (const a of rec.absent) set.add(a.athleteId);
  needed.set(rec.etDate, set);
}
const valueAt = new Map<string, Map<string, BookValue | null>>(); // walk date -> values
const walkDatesSeen: string[] = [];
walkDates(scoreGames, [...SEASONS], SCORE_COEFFICIENTS, SCORE_BOOK, (_season, etDate, _day, valueOf) => {
  walkDatesSeen.push(etDate);
  const wanted = needed.get(etDate);
  if (!wanted) return;
  const m = new Map<string, BookValue | null>();
  for (const a of wanted) m.set(a, valueOf(a));
  valueAt.set(etDate, m);
});
const unmatchedDates = [...needed.keys()].filter((d) => !valueAt.has(d));
if (unmatchedDates.length > 0) throw new Error(`v2 dates without a score-game date: ${unmatchedDates.slice(0, 5).join(", ")}`);
let noPiece = 0;
let absentees = 0;
for (const id of ids) {
  const rec = recs.get(id) as Rec;
  for (const a of rec.absent) {
    const v = (valueAt.get(rec.etDate) as Map<string, BookValue | null>).get(a.athleteId) ?? null;
    absentees += 1;
    // A player with no piece yet has the book's replacement value (combinePieces with no pieces).
    a.value = v ? v.value : SCORE_BOOK.replacement;
    a.hasPiece = v !== null;
    if (!v) noPiece += 1;
  }
}
log(`${absentees} absentees, ${noPiece} without a 548 piece (replacement value ${SCORE_BOOK.replacement})`);

// Leakage check: on sampled dates, recompute with playerValuesOnDate, which reads only games of
// earlier seasons and of the same season with etDate < date, and compare.
const sampleDates = (() => {
  const dates = [...needed.keys()].sort();
  const step = Math.floor(dates.length / 12);
  return dates.filter((_, i) => i % step === 0).slice(0, 12);
})();
let leakMax = 0;
let leakCompared = 0;
for (const date of sampleDates) {
  const season = (recs.get(ids.find((id) => (recs.get(id) as Rec).etDate === date) as string) as Rec).season;
  const explicit = playerValuesOnDate(scoreGames.filter((g) => g.season <= season), season, date, SCORE_COEFFICIENTS, SCORE_BOOK);
  for (const [athleteId, v] of valueAt.get(date) as Map<string, BookValue | null>) {
    const e = explicit.get(athleteId);
    if (v === null && e === undefined) continue;
    if (v === null || e === undefined) {
      leakMax = Number.POSITIVE_INFINITY;
      continue;
    }
    leakMax = Math.max(leakMax, Math.abs(v.value - e.value));
    leakCompared += 1;
  }
}
// Note on the explicit recomputation: playerValuesOnDate builds past seasons from `usable`, the games
// of earlier seasons and same-season games before the date; nothing on or after the date enters.
const leakage = {
  rule: "value from score games of earlier seasons (full-season pieces) and of the same season with etDate strictly before the game's ET date",
  sampledDates: sampleDates,
  valuesCompared: leakCompared,
  maxAbsDifferenceVsExplicitFilter: leakMax,
  passed: leakMax <= 1e-9 && leakCompared > 0,
  scoreSeasonsRead: SCORE_SEASONS,
};
log(`leakage check ${JSON.stringify({ compared: leakCompared, max: leakMax })}`);
if (!leakage.passed) throw new Error("leakage check failed");

// ---------------------------------------------------------------------------
// Harness check: evaluate-v2m's registered starShortfall for v2 (tiers by v2 minutes, no intercept, HC1)
// ---------------------------------------------------------------------------

function olsHc1(xs: number[][], ys: number[]) {
  const n = ys.length;
  const k = xs[0].length;
  const xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);
  for (let i = 0; i < n; i += 1) for (let a = 0; a < k; a += 1) {
    xty[a] += xs[i][a] * ys[i];
    for (let b = 0; b < k; b += 1) xtx[a][b] += xs[i][a] * xs[i][b];
  }
  const inv = invert(xtx) as number[][];
  const coef = inv.map((row) => row.reduce((s, v, b) => s + v * xty[b], 0));
  const meat = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < n; i += 1) {
    const e = ys[i] - xs[i].reduce((s, v, a) => s + v * coef[a], 0);
    for (let a = 0; a < k; a += 1) for (let b = 0; b < k; b += 1) meat[a][b] += e * e * xs[i][a] * xs[i][b];
  }
  const scale = n / (n - k);
  const se = coef.map((_, a) => {
    let v = 0;
    for (let b = 0; b < k; b += 1) for (let c = 0; c < k; c += 1) v += inv[a][b] * meat[b][c] * inv[c][a];
    return Math.sqrt(Math.max(0, v * scale));
  });
  return { coef, se };
}
const residualOf = (rec: Rec) => rec.margin - (rec.plain - BETA * (rec.actualHome - rec.actualAway));
const charged = (rec: Rec, keep: (a: Absentee) => boolean) => rec.absent.reduce((s, a) => (keep(a) ? s - a.sign * BETA * a.lost : s), 0);
const TIERS = [
  { name: "28+", min: 28, max: Infinity },
  { name: "20-28", min: 20, max: 28 },
  { name: "under 20", min: -Infinity, max: 20 },
];
const archived = { "28+": [0.0434, 0.0778], "20-28": [0.294, 0.2103], "under 20": [-0.3585, 0.3496] } as Record<string, [number, number]>;
const told = ids.map((id) => recs.get(id) as Rec).filter((rec) => rec.told);
const h = olsHc1(told.map((rec) => TIERS.map((t) => charged(rec, (a) => a.minutes >= t.min && a.minutes < t.max))), told.map(residualOf));
const harnessTiers = TIERS.map((t, i) => ({ tier: t.name, coefficient: round(h.coef[i], 4), se: round(h.se[i], 4), archived: archived[t.name] }));
const harnessOk = harnessTiers.every((t) => t.coefficient === t.archived[0] && t.se === t.archived[1]);
log(`harness: evaluate-v2m starShortfall (v2, tiers by v2 minutes) ${JSON.stringify(harnessTiers)} -> ${harnessOk}`);
if (!harnessOk) throw new Error("told construction does not reproduce evaluate-v2m's archived starShortfall");

// ---------------------------------------------------------------------------
// The four fits
// ---------------------------------------------------------------------------

type Row = { id: string; season: number; etDate: string; y: number; S1: number; S2: number; S3: number; S4: number; c28: number; cRest: number; cAll: number };
const rows: Row[] = told.map((rec) => {
  const side = (sign: 1 | -1) => rec.absent.filter((a) => a.sign === sign);
  const s1 = (sign: 1 | -1) => side(sign).reduce((s, a) => s + a.lost, 0);
  const s2 = (sign: 1 | -1) => side(sign).reduce((s, a) => s + a.lost * a.lost, 0);
  const s4 = (sign: 1 | -1) => side(sign).reduce((s, a) => s + (a.value as number) * (a.minutes / 48), 0);
  return {
    id: rec.id,
    season: rec.season,
    etDate: rec.etDate,
    y: residualOf(rec),
    S1: s1(1) - s1(-1),
    S2: s2(1) - s2(-1),
    S3: s1(1) ** 2 - s1(-1) ** 2,
    S4: s4(1) - s4(-1),
    c28: charged(rec, (a) => a.minutes >= 28),
    cRest: charged(rec, (a) => a.minutes < 28),
    cAll: charged(rec, () => true),
  };
});
// Sanity: S1 equals actual home − actual away exactly as the engine summed it.
const s1Check = Math.max(...told.map((rec, i) => Math.abs(rows[i].S1 - (rec.actualHome - rec.actualAway))));

const FITS: Record<string, Array<keyof Row>> = {
  "(i) S1": ["S1"],
  "(ii) S1+S2+S3": ["S1", "S2", "S3"],
  "(iii) S1+S4": ["S1", "S4"],
  "(iv) S1+S2+S3+S4": ["S1", "S2", "S3", "S4"],
};
function fit(subset: Row[], terms: Array<keyof Row>) {
  const res = wlsClustered(subset.map((row) => [1, ...terms.map((t) => row[t] as number)]), subset.map((row) => row.y), subset.map((row) => row.etDate));
  if (!res) return { games: subset.length, singular: true };
  return {
    games: res.n,
    dates: res.clusters,
    r2: round(res.r2, 5),
    intercept: { coefficient: round(res.coef[0], 4), se: round(res.se[0], 4) },
    terms: Object.fromEntries(terms.map((t, i) => [t, { coefficient: round(res.coef[i + 1], 6), se: round(res.se[i + 1], 6), t: round(res.coef[i + 1] / res.se[i + 1], 2) }])),
  };
}
const fits = Object.fromEntries(
  Object.entries(FITS).map(([name, terms]) => [
    name,
    { pooled: fit(rows, terms), bySeason: Object.fromEntries(SEASONS.map((s) => [s, fit(rows.filter((r) => r.season === s), terms)])) },
  ]),
);
const sanity = {
  note: "Per point charged: regressors are β × (away − home) lost value of absentees, so a positive coefficient means v2 charges too little. Intercept included, errors clustered by ET date.",
  twoTier: { pooled: fit(rows, ["c28", "cRest"]), bySeason: Object.fromEntries(SEASONS.map((s) => [s, fit(rows.filter((r) => r.season === s), ["c28", "cRest"])])) },
  allAbsentees: { pooled: fit(rows, ["cAll"]), bySeason: Object.fromEntries(SEASONS.map((s) => [s, fit(rows.filter((r) => r.season === s), ["cAll"])])) },
  knownSplit: "+0.58 (SE 0.19) for 28+ and +0.21 (SE 0.09) overall: v4's told participation over 2015-16 to 2023-24 (2026-11-23 study, told.ts / told_analysis.py), not v2.",
};
const describe = (key: keyof Row) => {
  const v = rows.map((r) => r[key] as number);
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (v.length - 1));
  return { mean: round(mean, 4), sd: round(sd, 4), min: round(Math.min(...v), 4), max: round(Math.max(...v), 4) };
};
const corr = (a: keyof Row, b: keyof Row) => {
  const x = rows.map((r) => r[a] as number);
  const y = rows.map((r) => r[b] as number);
  const mx = x.reduce((s, v) => s + v, 0) / x.length;
  const my = y.reduce((s, v) => s + v, 0) / y.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < x.length; i += 1) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return round(sxy / Math.sqrt(sxx * syy), 4);
};

writeJson(path.join(OUT, "d5/results.json"), {
  protocol: "research-protocol.md D5 (SHA-256 4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461)",
  note: "Residual = final margin (uncapped) − [v2 plain margin − β (actual home − actual away)], points. S1 Σ lostValue (Game Score), S2 Σ lostValue², S3 (Σ lostValue)², S4 Σ as-of 548 Stage 1 value (points per 100) × v2 expected minutes / 48; each home minus away. OLS with an intercept, standard errors clustered by ET date (CR1). Under-charging shows as a negative S1 coefficient; per point charged = −b(S1)/β with β = 0.4.",
  games: { total: ids.length, withToldParticipation: told.length, absentees, absenteesWithout548Piece: noPiece },
  harness: { starShortfallReproduction: harnessTiers, passed: harnessOk, s1EqualsEngineActualMaxAbs: s1Check },
  leakage,
  descriptives: { residual: describe("y"), S1: describe("S1"), S2: describe("S2"), S3: describe("S3"), S4: describe("S4") },
  correlations: { S1_S2: corr("S1", "S2"), S1_S3: corr("S1", "S3"), S1_S4: corr("S1", "S4"), S2_S3: corr("S2", "S3"), S2_S4: corr("S2", "S4"), S3_S4: corr("S3", "S4") },
  fits,
  sanity,
  filesRead: filesRead(),
});
writeCsv(
  path.join(OUT, "d5/rows.csv"),
  ["gameId", "etDate", "season", "residual", "S1", "S2", "S3", "S4", "charged28plus", "chargedUnder28", "chargedAll"],
  rows.map((r) => [r.id, r.etDate, r.season, r.y, r.S1, r.S2, r.S3, r.S4, r.c28, r.cRest, r.cAll]),
);
writeCsv(
  path.join(OUT, "d5/absentees.csv"),
  ["gameId", "etDate", "season", "side", "athleteId", "lostValue", "v2ExpectedMinutes", "asOf548Value", "has548Piece"],
  told.flatMap((rec) => rec.absent.map((a) => [rec.id, rec.etDate, rec.season, a.sign === 1 ? "home" : "away", a.athleteId, a.lost, a.minutes, a.value, a.hasPiece ? 1 : 0])),
);
console.log(JSON.stringify({ fits: Object.fromEntries(Object.entries(fits).map(([k, v]) => [k, v.pooled])), sanity: { twoTier: sanity.twoTier.pooled, allAbsentees: sanity.allAbsentees.pooled } }, null, 1));
