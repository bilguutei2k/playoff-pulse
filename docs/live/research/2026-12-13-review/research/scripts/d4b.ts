// D4b (research-protocol.md, 548 review follow-up, 2026-12-13): the Stage 1 primary refitted with
// three-point attempts as a twelfth stat. Training era 2010-11 to 2019-20 only (loadTrainingGames
// refuses anything later), built games read from /Users/bilguutei/dev/548-score (read only).
//
// The model code is the research copy ../d4/lib (box-model, book, score-data: imports rewired, and
// BOX_STATS gains threePointersAttempted only when D4_3PA=1). With D4_3PA unset the copy is checked
// to reproduce docs/score/fit.json's primary (CV cells, α, β, home, MSE) and its training RMSE.
// Run twice from the worktree:
//   corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/d4b.ts
//   D4_3PA=1 corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/d4b.ts

import * as fs from "node:fs";
import * as path from "node:path";
import { fitTeamLine, type BookParams } from "../d4/lib/book";
import { BOX_STATS, STAT_COUNT, crossValidateLineup, fitLineupModel, lineupRows, type LineupRows } from "../d4/lib/box-model";
import {
  TRAINING_TARGET_SEASONS,
  endOfSeasonBookValues,
  loadTrainingGames,
  predictTargets,
  qualifyingValues,
  rmseOfPredictions,
  seasonFacts,
  targetRows,
  teamTargets,
  tuneBook,
  type SeasonFacts,
  type ValuesBySeason,
} from "../d4/lib/score-data";
import { OUT, WT, scoreGameLoader, writeJson } from "./common";

const with3pa = process.env.D4_3PA === "1";
if (with3pa !== (STAT_COUNT === 12)) throw new Error("STAT_COUNT does not match D4_3PA");
const label = with3pa ? "with3PA" : "frozen11";
const log = (m: string) => console.log(`[d4b ${label}] ${m}`);
const fit = JSON.parse(fs.readFileSync(path.join(WT, "docs/score/fit.json"), "utf-8"));
const SETTINGS = { folds: fit.settings.folds as number, seed: fit.settings.lineupSeed as string, alphas: fit.settings.lineupAlphas as number[] };
const FROZEN_BOOK: BookParams = { decay: fit.book.chosen.decay, pseudoPossessions: fit.book.chosen.pseudoPossessions, replacement: fit.book.chosen.replacement };

const seasons = fit.trainingSeasons as number[]; // 2011..2020
const games = loadTrainingGames(seasons, scoreGameLoader);
log(`${games.length} games, ${STAT_COUNT} stats`);

const PERIODS: Record<string, number[]> = {
  "2010-11 to 2014-15": [2011, 2012, 2013, 2014, 2015],
  "2015-16 to 2019-20": [2016, 2017, 2018, 2019, 2020],
  "2010-11 to 2019-20": seasons,
};

const named = (beta: readonly number[]) => Object.fromEntries(BOX_STATS.map((stat, k) => [stat, beta[k]]));
function breakEven(beta: Record<string, number>) {
  const pts = beta.points;
  const fga = beta.fieldGoalsAttempted;
  const tpm = beta.threePointersMade;
  const tpa = beta.threePointersAttempted ?? 0;
  // Value of a two: p (2 pts) + FGA; of a three: p (3 pts + 3PM) + FGA + 3PA. Break-even where it is zero.
  return { two: -fga / (2 * pts), three: -(fga + tpa) / (3 * pts + tpm), note: "Shot value only: points, FGA, 3PM, 3PA terms; ignores rebounds, fouls and free throws." };
}

const output: Record<string, unknown> = { model: label, stats: [...BOX_STATS], settings: SETTINGS };
const periods: Record<string, unknown> = {};
let allRows: LineupRows | null = null;
for (const [name, list] of Object.entries(PERIODS)) {
  const subset = games.filter((g) => list.includes(g.season));
  const rows = lineupRows(subset, { roleAware: false });
  if (name === "2010-11 to 2019-20") allRows = rows;
  const cv = crossValidateLineup(rows, SETTINGS.alphas.map((alpha) => ({ alpha, roleAlpha: 0 })), SETTINGS.folds, SETTINGS.seed);
  const model = fitLineupModel(rows, { alpha: cv.best.alpha, roleAlpha: 0 });
  const beta = named(model.beta);
  periods[name] = { games: subset.length, rows: rows.rowCount, alpha: cv.best.alpha, cv: cv.cells, cvLoss: cv.best.loss, home: model.home, meanSquaredError: model.meanSquaredError, beta, breakEven: breakEven(beta) };
  log(`${name}: ${rows.rowCount} rows, α ${cv.best.alpha}, cv ${cv.best.loss.toFixed(4)}`);
}
output.periods = periods;

// Training-era endpoint (registration): RMSE of the season-to-season team prediction over the
// training pairs, with the frozen book (φ, k, r), and, for reference, with a book retuned for this β.
const all = periods["2010-11 to 2019-20"] as { beta: Record<string, number> };
const coefficients = { beta: BOX_STATS.map((stat) => all.beta[stat]) };
const facts = new Map<number, SeasonFacts>(seasons.map((season) => [season, seasonFacts(games, season)]));
const targetSeasons = TRAINING_TARGET_SEASONS.filter((s) => seasons.includes(s) && seasons.includes(s - 1));
const targets = teamTargets(facts, targetSeasons);
function endpointRmse(params: BookParams) {
  const raw = endOfSeasonBookValues(games, targetSeasons.map((s) => s - 1), coefficients, params);
  const values: ValuesBySeason = new Map([...raw].map(([season, map]) => [season, qualifyingValues(map, (facts.get(season) as SeasonFacts).minutes)]));
  const rows = targetRows(targets, values);
  const line = fitTeamLine(rows, { teamNet: false });
  return { rmse: rmseOfPredictions(predictTargets(rows, line)), line, pairs: rows.length };
}
const frozenBook = endpointRmse(FROZEN_BOOK);
log(`training RMSE (frozen book): ${frozenBook.rmse}`);
const tuned = tuneBook(games, targets, facts, coefficients);
const tunedBook = endpointRmse({ decay: tuned.chosen.decay, pseudoPossessions: tuned.chosen.pseudoPossessions, replacement: tuned.chosen.replacement });
log(`book retuned: φ ${tuned.chosen.decay}, k ${tuned.chosen.pseudoPossessions}, r ${tuned.chosen.replacement}; RMSE ${tunedBook.rmse}`);
output.trainingEndpoint = {
  note: "The registration's endpoint metric on training pairs: RMSE over team-seasons of next-season net predicted from end-of-season-N values (fitTeamLine a, b, c). frozenBook uses φ 0.25, k 250, r −7; retunedBook reruns the registration's book tuning (game-margin LOSO criterion) for this β.",
  teamSeasons: targets.length,
  frozenBook: { ...FROZEN_BOOK, rmse: frozenBook.rmse, line: frozenBook.line, pairs: frozenBook.pairs },
  retunedBook: { chosen: tuned.chosen, rmse: tunedBook.rmse, pairs: tunedBook.pairs },
};

// Harness (frozen model only): the copy reproduces fit.json.
if (!with3pa) {
  const p = periods["2010-11 to 2019-20"] as { rows: number; alpha: number; cv: Array<{ loss: number }>; home: number; meanSquaredError: number; beta: Record<string, number> };
  const betaDiff = Math.max(...BOX_STATS.map((stat) => Math.abs(p.beta[stat] - fit.primary.beta[stat])));
  const cvDiff = Math.max(...p.cv.map((c, i) => Math.abs(c.loss - fit.primary.cv[i].loss)));
  const harness = {
    rows: p.rows === fit.primary.rows,
    alpha: p.alpha === fit.primary.alpha,
    maxAbsBetaDiff: betaDiff,
    homeDiff: Math.abs(p.home - fit.primary.home),
    cvMaxAbsDiff: cvDiff,
    mseDiff: Math.abs(p.meanSquaredError - fit.primary.meanSquaredError),
    trainingRmse: { reproduced: frozenBook.rmse, frozen: fit.trainingRmse.score, diff: Math.abs(frozenBook.rmse - fit.trainingRmse.score) },
    bookRetunedEqualsFrozen: tuned.chosen.decay === FROZEN_BOOK.decay && tuned.chosen.pseudoPossessions === FROZEN_BOOK.pseudoPossessions && tuned.chosen.replacement === FROZEN_BOOK.replacement,
  };
  const ok = harness.rows && harness.alpha && betaDiff <= 1e-6 && harness.homeDiff <= 1e-6 && harness.trainingRmse.diff <= 1e-9 && harness.bookRetunedEqualsFrozen;
  output.harness = { ...harness, passed: ok };
  log(`harness ${JSON.stringify(output.harness)}`);
  if (!ok) {
    writeJson(path.join(OUT, `d4/b-${label}.json`), output);
    throw new Error("D4b: the copy does not reproduce fit.json. Stop.");
  }
}
void allRows;
writeJson(path.join(OUT, `d4/b-${label}.json`), output);
log("wrote");
