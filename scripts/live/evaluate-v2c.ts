// The registered development check of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md, gates
// C1 to C4 of protocol A). A registered reproduction on development seasons, labelled as seen before
// registration: protocol A's research (docs/live/research/2026-11-30-gap-run/research.md, A2) computed
// these numbers first. Run once, on the lead's go, in a fresh clone of the registered head; it writes
// docs/live/evaluation-v2c-stage-a.json, refuses to run if that file exists, and exits non-zero on failure.
// C4 (the property tests) runs separately at the same commit: tests/v2c-calibration.test.ts.
//
// Data comes through scripts/live/v4/dev-data.ts and references.ts only, which refuse 2024-25 and
// 2025-26: nothing here reads, computes or prints anything on the closed seasons.
//
// Blocking reproductions first: v2's registered fit-season harness at the final point (3,690 games of
// 2021-22 to 2023-24, Brier 0.213927, as in docs/live/evaluation-v4-stage-a.json, gate a2), and k_reg by
// protocol A's rule (the no-intercept probit estimate on those games, rounded to two decimals, equals
// V2C_K; its interval's upper end below 1). Then A2's leave-one-season-out check: k fitted on two seasons,
// applied to the third with calibratedProbability, the three held-out seasons pooled:
//   C1  logit calibration slope (with intercept, eval-metrics calibrationFit) of the calibrated forecasts
//       between 0.90 and 1.10;
//   C2  pooled paired Brier difference (calibrated - raw) at or below zero, and its 95% interval's upper
//       end (10,000-draw bootstrap over whole ET dates, seed "20261130") at or below +0.0005;
//   C3  pooled log-loss difference at or below zero.
// C5 does not apply (the simulator's spread is not part of the candidate).
//
// Run (registered, once): corepack pnpm exec tsx scripts/live/evaluate-v2c.ts
// Smoke (never the record): V2C_GATE_OUT=<file outside docs/> corepack pnpm exec tsx scripts/live/evaluate-v2c.ts

import * as fs from "node:fs";
import * as path from "node:path";
import { calibratedProbability, inverseNormalCdf } from "../../src/lib/season/calibration";
import { V2C_K, V2C_MODEL_VERSION } from "../../src/lib/season/params-v2c";
import { dateBootstrapMean, fitProbitK, probitKInterval, V2C_SEED, type V2cGame } from "../../src/lib/season/v2c-readout";
import { brier, calibrationFit, logLoss, pairedDateBootstrap, round, type ScoredGame } from "./eval-metrics";
import { devGames } from "./v4/dev-data";
import { v2FinalRows } from "./v4/references";

const root = process.cwd();
const smokeOut = process.env.V2C_GATE_OUT;
const target = smokeOut ? path.resolve(smokeOut) : path.join(root, "docs/live/evaluation-v2c-stage-a.json");
if (smokeOut && target.startsWith(path.join(root, "docs") + path.sep)) throw new Error("V2C_GATE_OUT must be outside docs/.");
if (fs.existsSync(target)) throw new Error(`${path.relative(root, target)} exists: the gate has run. It is never run again.`);

const REPRODUCE = { games: 3690, v2Brier: 0.213927 };
const SEASONS = [2022, 2023, 2024];
const LIMITS = { slope: [0.9, 1.1] as const, brierUpper: 0.0005 };

const problems: string[] = [];

// Reproduction: v2 at the final point, through the registered harness.
const v2 = v2FinalRows();
const etDate = new Map(devGames(2021, 2024).map((game) => [game.id, game.etDate]));
const rows = [...v2.values()];
if (rows.some((row) => row.season < 2022 || row.season > 2024)) throw new Error("A season outside 2021-22 to 2023-24 reached the gate.");
const reproduction = { games: rows.length, v2Brier: round(brier(rows)), registered: REPRODUCE };
if (reproduction.games !== REPRODUCE.games || reproduction.v2Brier !== REPRODUCE.v2Brier) problems.push("v2's final-point figures do not reproduce");

const asGame = (row: ScoredGame): V2cGame => ({
  gameId: row.id,
  etDate: etDate.get(row.id) as string,
  tipUtc: "",
  sealKind: "final",
  issuedAt: "",
  p: row.p,
  pc: row.p,
  homeWon: row.y === 1,
});
if (rows.some((row) => !etDate.has(row.id))) throw new Error("A v2 row has no ET date.");
const zOf = (list: readonly ScoredGame[]) => Float64Array.from(list, (row) => inverseNormalCdf(row.p));
const yOf = (list: readonly ScoredGame[]) => Uint8Array.from(list, (row) => row.y);

// k by protocol A's rule.
const kInterval = probitKInterval(rows.map(asGame), V2C_SEED);
const rule = {
  k: round(kInterval.estimate, 4),
  lower: round(kInterval.lower, 4),
  upper: round(kInterval.upper, 4),
  kReg: Number(kInterval.estimate.toFixed(2)),
  registered: V2C_K,
};
if (rule.kReg !== V2C_K) problems.push(`k by the rule is ${rule.kReg}, registered ${V2C_K}`);
if (!(kInterval.upper < 1)) problems.push("k's interval reaches 1: protocol A gives no candidate");

if (problems.length > 0) {
  fs.writeFileSync(target, `${JSON.stringify({ version: V2C_MODEL_VERSION, reproduction, rule, problems, passed: false }, null, 2)}\n`, "utf-8");
  console.error(`[v2c gate] blocking: ${problems.join("; ")}`);
  process.exit(2);
}

// A2: leave one season out.
const held: Array<{ raw: ScoredGame; calibrated: ScoredGame; k: number }> = [];
for (const season of SEASONS) {
  const train = rows.filter((row) => row.season !== season);
  const k = fitProbitK(zOf(train), yOf(train));
  for (const row of rows.filter((r) => r.season === season)) held.push({ raw: row, calibrated: { ...row, p: calibratedProbability(row.p, k) }, k });
}
const raw = held.map((h) => h.raw);
const calibrated = held.map((h) => h.calibrated);
const dateOf = (id: string) => etDate.get(id) as string;
const brierInterval = pairedDateBootstrap(calibrated, raw, dateOf, V2C_SEED);
// The log-loss interval (reported; C3 reads the point): the same algorithm on per-game differences
// (dateBootstrapMean equals pairedDateBootstrap draw for draw, tests/v2c-readout.test.ts).
const logLossInterval = dateBootstrapMean(
  held.map((h) => dateOf(h.raw.id)),
  held.map((h) => logLoss([h.calibrated]) - logLoss([h.raw])),
  V2C_SEED,
);
const before = calibrationFit(raw);
const after = calibrationFit(calibrated);
const brierDifference = brier(calibrated) - brier(raw);
const logLossDifference = logLoss(calibrated) - logLoss(raw);

const perSeason = SEASONS.map((season) => {
  const part = held.filter((h) => h.raw.season === season);
  const r = part.map((h) => h.raw);
  const c = part.map((h) => h.calibrated);
  return {
    season,
    games: part.length,
    kApplied: round(part[0].k, 4),
    brierRaw: round(brier(r)),
    brierCalibrated: round(brier(c)),
    brierDifference: round(brier(c) - brier(r)),
    logLossDifference: round(logLoss(c) - logLoss(r)),
    slopeBefore: round(calibrationFit(r).slope, 4),
    slopeAfter: round(calibrationFit(c).slope, 4),
  };
});

const c1 = { slope: round(after.slope, 4), intercept: round(after.intercept, 4), limits: LIMITS.slope, passed: after.slope >= LIMITS.slope[0] && after.slope <= LIMITS.slope[1] };
const c2 = {
  games: held.length,
  difference: round(brierDifference),
  lower: round(brierInterval.lower),
  upper: round(brierInterval.upper),
  dates: brierInterval.clusters,
  draws: brierInterval.draws,
  limits: { difference: 0, upper: LIMITS.brierUpper },
  passed: brierDifference <= 0 && brierInterval.upper <= LIMITS.brierUpper,
};
const c3 = { difference: round(logLossDifference), lower: round(logLossInterval.lower), upper: round(logLossInterval.upper), passed: logLossDifference <= 0 };
const passed = c1.passed && c2.passed && c3.passed;
const output = {
  version: V2C_MODEL_VERSION,
  note:
    "Registered development check of live-2026.27-v2c: a reproduction on development seasons (2021-22 to 2023-24) of numbers seen before registration (protocol A's research, A2). Not an untouched test. Differences are calibrated minus raw; negative is better. C4 (property tests, tests/v2c-calibration.test.ts) is run separately at the same commit. C5 does not apply.",
  reproduction,
  rule,
  gates: { c1, c2, c3 },
  reported: { slopeBefore: round(before.slope, 4), interceptBefore: round(before.intercept, 4), perSeason, seasonsNegative: perSeason.filter((row) => row.brierDifference < 0).length },
  passed,
};
fs.writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`, "utf-8");
console.log(JSON.stringify({ passed, c1: c1.passed, c2: c2.passed, c3: c3.passed }, null, 1));
if (!passed) process.exit(2);
