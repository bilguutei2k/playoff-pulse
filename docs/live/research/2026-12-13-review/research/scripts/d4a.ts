// D4a (research-protocol.md, 548 review follow-up, 2026-12-13): the mover test of the 548 score's team frame.
//
// Training era only (2010-11 to 2019-20; loadTrainingGames refuses later seasons). Built games read
// from /Users/bilguutei/dev/548-score (read only). Frozen Stage 1 β (SCORE_COEFFICIENTS, equal to
// docs/score/fit.json's primary, checked in ../harness-check.json).
//
// For season N (2010-11 to 2018-19), each piece (player, team, N) with 500+ minutes has
//   T = the team's adjusted net rating in N / 5,
//   W = Σ β (rate − team rate)  (so the Stage 1 piece rating = T + W, checked).
// Outcome: the player's single-season RAPM total in N+1 (src/lib/score/rapm.ts on N+1's stints), with
// the training era's frozen penalties (fit.json rapm.frozenPenalties, λO 2000, λD 4000).
// Movers: one 500+ piece in N (old team) and one 500+ piece in N+1 on a different team.
// Stayers: one 500+ piece in N and one 500+ piece in N+1 on the same team.
// Model: RAPM_{N+1} ~ a + bT T + bW W, weighted by the player's N+1 possessions on the new (or same)
// team (box-estimated on-court possessions of that piece), standard errors clustered by player.
//
// Run from the worktree: corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/d4a.ts

import * as fs from "node:fs";
import * as path from "node:path";
import { adjustedNetRatings, buildSeasonTotals, seasonPieceRatings, type PieceRating } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/box-model";
import { SCORE_COEFFICIENTS } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/params";
import { buildRapmDesign, fitRapm, type RapmPlayer } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/rapm";
import { loadTrainingGames } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/scripts/score/score-data";
import { OUT, WT, scoreGameLoader, wlsClustered, writeCsv, writeJson, r } from "./common";

const MIN_MINUTES = 500;
const log = (m: string) => console.log(`[d4a] ${m}`);
const fit = JSON.parse(fs.readFileSync(path.join(WT, "docs/score/fit.json"), "utf-8"));
const penalties = fit.rapm.frozenPenalties as { offence: number; defence: number };
const seasons = fit.trainingSeasons as number[];
const games = loadTrainingGames(seasons, scoreGameLoader);
log(`${games.length} games; RAPM penalties λO ${penalties.offence}, λD ${penalties.defence}`);

type PieceInfo = PieceRating & { T: number; W: number };
const piecesBySeason = new Map<number, PieceInfo[]>();
let identityMax = 0;
for (const season of seasons) {
  const totals = buildSeasonTotals(games, season);
  const adjusted = adjustedNetRatings(totals.teams.values());
  const rated = seasonPieceRatings(totals, SCORE_COEFFICIENTS, adjusted);
  piecesBySeason.set(
    season,
    rated.map((p) => {
      const T = (adjusted.get(p.teamId) ?? 0) / 5;
      return { ...p, T, W: p.rating - T };
    }),
  );
  // Identity check: possession-weighted ratings × 5 = adjusted net, per team.
  const byTeam = new Map<string, { w: number; s: number }>();
  for (const p of rated) {
    const e = byTeam.get(p.teamId) ?? { w: 0, s: 0 };
    e.w += p.possessions;
    e.s += p.possessions * p.rating;
    byTeam.set(p.teamId, e);
  }
  for (const [teamId, e] of byTeam) identityMax = Math.max(identityMax, Math.abs((5 * e.s) / e.w - (adjusted.get(teamId) ?? 0)));
}
log(`identity: max |5 × Σw·rating/Σw − adjNet| = ${identityMax}`);

const rapmBySeason = new Map<number, Map<string, RapmPlayer>>();
for (const season of seasons.slice(1)) {
  const design = buildRapmDesign(games.filter((g) => g.season === season));
  const rapm = fitRapm(design, penalties);
  rapmBySeason.set(season, new Map(rapm.players.map((p) => [p.athleteId, p])));
  log(`RAPM ${season}: ${design.athleteIds.length} players, ${design.rowCount} rows`);
}

type Pair = { athleteId: string; seasonN: number; oldTeam: string; newTeam: string; group: "mover" | "stayer"; T: number; W: number; stage1: number; rapm: number; weight: number; minutesN: number; minutesN1: number; otherPiecesN1: number; rapmPossessions: number };
const pairs: Pair[] = [];
const exclusions = { multiple500N: 0, multiple500N1: 0, no500N1: 0, noRapm: 0 };
for (const seasonN of seasons.slice(0, -1)) {
  const nPieces = piecesBySeason.get(seasonN) as PieceInfo[];
  const n1Pieces = piecesBySeason.get(seasonN + 1) as PieceInfo[];
  const rapm = rapmBySeason.get(seasonN + 1) as Map<string, RapmPlayer>;
  const qualifyingN = new Map<string, PieceInfo[]>();
  for (const p of nPieces) if (p.minutes >= MIN_MINUTES) qualifyingN.set(p.athleteId, [...(qualifyingN.get(p.athleteId) ?? []), p]);
  const allN1 = new Map<string, PieceInfo[]>();
  for (const p of n1Pieces) allN1.set(p.athleteId, [...(allN1.get(p.athleteId) ?? []), p]);
  for (const [athleteId, list] of [...qualifyingN].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (list.length > 1) {
      exclusions.multiple500N += 1;
      continue;
    }
    const old = list[0];
    const next = (allN1.get(athleteId) ?? []).filter((p) => p.minutes >= MIN_MINUTES);
    if (next.length === 0) {
      exclusions.no500N1 += 1;
      continue;
    }
    if (next.length > 1) {
      exclusions.multiple500N1 += 1;
      continue;
    }
    const player = rapm.get(athleteId);
    if (!player) {
      exclusions.noRapm += 1;
      continue;
    }
    pairs.push({
      athleteId,
      seasonN,
      oldTeam: old.teamId,
      newTeam: next[0].teamId,
      group: next[0].teamId === old.teamId ? "stayer" : "mover",
      T: old.T,
      W: old.W,
      stage1: old.rating,
      rapm: player.total,
      weight: next[0].possessions,
      minutesN: old.minutes,
      minutesN1: next[0].minutes,
      otherPiecesN1: (allN1.get(athleteId) ?? []).length - 1,
      rapmPossessions: (player.offencePossessions + player.defencePossessions) / 2,
    });
  }
}

function regress(rows: Pair[], terms: Array<"T" | "W" | "stage1">, weighted = true) {
  const res = wlsClustered(rows.map((p) => [1, ...terms.map((t) => p[t])]), rows.map((p) => p.rapm), rows.map((p) => p.athleteId), weighted ? rows.map((p) => p.weight) : undefined);
  if (!res) return null;
  const out: Record<string, unknown> = {
    n: res.n,
    players: res.clusters,
    r2: r(res.r2, 4),
    intercept: { coefficient: r(res.coef[0], 4), se: r(res.se[0], 4) },
    ...Object.fromEntries(terms.map((t, i) => [t, { coefficient: r(res.coef[i + 1], 4), se: r(res.se[i + 1], 4) }])),
  };
  if (terms.includes("T") && terms.includes("W")) {
    const iT = terms.indexOf("T") + 1;
    const iW = terms.indexOf("W") + 1;
    const diff = res.coef[iT] - res.coef[iW];
    const se = Math.sqrt(res.cov[iT][iT] + res.cov[iW][iW] - 2 * res.cov[iT][iW]);
    out.bTminusBW = { difference: r(diff, 4), se: r(se, 4), z: r(diff / se, 2) };
  }
  return out;
}
const sd = (rows: Pair[], key: "T" | "W") => {
  const w = rows.reduce((s, p) => s + p.weight, 0);
  const m = rows.reduce((s, p) => s + p.weight * p[key], 0) / w;
  return r(Math.sqrt(rows.reduce((s, p) => s + p.weight * (p[key] - m) ** 2, 0) / w), 4);
};
const movers = pairs.filter((p) => p.group === "mover");
const stayers = pairs.filter((p) => p.group === "stayer");
const groups = Object.fromEntries(
  ([["movers", movers], ["stayers", stayers]] as const).map(([name, rows]) => [
    name,
    {
      n: rows.length,
      players: new Set(rows.map((p) => p.athleteId)).size,
      weightedSd: { T: sd(rows, "T"), W: sd(rows, "W") },
      primary: regress(rows, ["T", "W"]),
      stage1Only: regress(rows, ["stage1"]),
      unweighted: regress(rows, ["T", "W"], false),
      bySeasonN: Object.fromEntries([...new Set(rows.map((p) => p.seasonN))].sort().map((s) => [s, { n: rows.filter((p) => p.seasonN === s).length }])),
      withOtherTeamInN1: rows.filter((p) => p.otherPiecesN1 > 0).length,
    },
  ]),
);
writeJson(path.join(OUT, "d4/a-results.json"), {
  protocol: "research-protocol.md D4a (SHA-256 4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461)",
  note: "Outcome: single-season RAPM total (offence + defence, points per 100 vs an average player) in N+1. T = old team's adjusted net / 5; W = Σβ(rate − team rate) with frozen β; Stage 1 piece rating = T + W. Weighted by N+1 on-court possessions of the N+1 piece; CR1 errors clustered by player. Under the score's own assumption bT ≈ bW.",
  penalties,
  minMinutes: MIN_MINUTES,
  identityCheckMaxAbs: identityMax,
  exclusions,
  groups,
  coverageNote: "ESPN's built games lack Chicago and New Orleans box scores 2012-13 to 2017-18 (fit.json coverage), so those team-seasons have no pieces or stints; players moving to or from them in those years are not in either group.",
});
writeCsv(
  path.join(OUT, "d4/a-rows.csv"),
  ["athleteId", "seasonN", "group", "oldTeam", "newTeam", "T", "W", "stage1", "rapmN1", "weightN1Possessions", "minutesN", "minutesN1", "otherPiecesN1", "rapmPossessionsN1"],
  pairs.map((p) => [p.athleteId, p.seasonN, p.group, p.oldTeam, p.newTeam, p.T, p.W, p.stage1, p.rapm, p.weight, p.minutesN, p.minutesN1, p.otherPiecesN1, p.rapmPossessions]),
);
console.log(JSON.stringify({ identityMax, exclusions, groups }, null, 1));
