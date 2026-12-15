// Step 2 of the brief: the two harness reproductions, before any measurement.
//   D3: v2's development-check reference: 3,690 games, Brier 0.213927, log loss 0.616843.
//   D4: the frozen Stage 1 β (docs/score/fit.json primary) reproduce to 1e-6, with the original
//       box-model and with the research copy (D4_3PA unset).
import * as fs from "node:fs";
import * as path from "node:path";
import { brier, logLoss, round, type ScoredGame } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/eval-metrics";
import { v2FinalRows } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/live/v4/references";
import * as orig from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/box-model";
import * as copy from "../d4/lib/box-model";
import { loadTrainingGames } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/score/score-data";
import { OUT, WT, scoreGameLoader, writeJson } from "./common";

if (process.env.D4_3PA) throw new Error("Run the check with D4_3PA unset.");
const result: Record<string, unknown> = { at: new Date().toISOString() };

// D3
const rows = v2FinalRows();
const scored = [...rows.values()] as ScoredGame[];
const d3 = { games: scored.length, brier: round(brier(scored)), logLoss: round(logLoss(scored)), expected: { games: 3690, brier: 0.213927, logLoss: 0.616843 } };
const d3ok = d3.games === 3690 && d3.brier === 0.213927 && d3.logLoss === 0.616843;
result.d3 = { ...d3, passed: d3ok };
console.log("D3", JSON.stringify(result.d3));

// D4
const fit = JSON.parse(fs.readFileSync(path.join(WT, "docs/score/fit.json"), "utf-8"));
const seasons = fit.trainingSeasons as number[];
const games = loadTrainingGames(seasons, scoreGameLoader);
console.log(`D4: ${games.length} games, seasons ${seasons[0]}-${seasons[seasons.length - 1]}`);
const penalty = { alpha: fit.primary.alpha as number, roleAlpha: 0 };
const origRows = orig.lineupRows(games, { roleAware: false });
const origFit = orig.fitLineupModel(origRows, penalty);
const copyRows = copy.lineupRows(games, { roleAware: false });
const copyFit = copy.fitLineupModel(copyRows, penalty);
const diffs = orig.BOX_STATS.map((stat, k) => ({ stat, frozen: fit.primary.beta[stat], original: origFit.beta[k], copy: copyFit.beta[k], absDiffOriginal: Math.abs(origFit.beta[k] - fit.primary.beta[stat]), absDiffCopy: Math.abs(copyFit.beta[k] - fit.primary.beta[stat]) }));
const maxOrig = Math.max(...diffs.map((d) => d.absDiffOriginal), Math.abs(origFit.home - fit.primary.home));
const maxCopy = Math.max(...diffs.map((d) => d.absDiffCopy), Math.abs(copyFit.home - fit.primary.home));
const copyIdentical = copyRows.rowCount === origRows.rowCount && copyRows.features.every((v, i) => v === origRows.features[i]) && copyFit.beta.every((v, k) => v === origFit.beta[k]);
const d4ok = origRows.rowCount === fit.primary.rows && maxOrig <= 1e-6 && maxCopy <= 1e-6 && copyIdentical && copy.STAT_COUNT === 11;
result.d4 = {
  rows: { reproduced: origRows.rowCount, frozen: fit.primary.rows },
  alpha: penalty.alpha,
  home: { frozen: fit.primary.home, original: origFit.home, copy: copyFit.home },
  meanSquaredError: { frozen: fit.primary.meanSquaredError, original: origFit.meanSquaredError },
  beta: diffs,
  maxAbsDiffOriginal: maxOrig,
  maxAbsDiffCopy: maxCopy,
  copyBitIdenticalToOriginal: copyIdentical,
  tolerance: 1e-6,
  passed: d4ok,
};
console.log("D4", JSON.stringify({ rows: origRows.rowCount, maxOrig, maxCopy, copyIdentical, passed: d4ok }));
result.passed = d3ok && d4ok;
writeJson(path.join(OUT, "harness-check.json"), result);
if (!result.passed) {
  console.error("HARNESS CHECK FAILED: stop and report.");
  process.exit(2);
}
