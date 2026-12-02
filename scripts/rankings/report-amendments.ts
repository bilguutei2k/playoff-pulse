// Stage 2b checks, printed (writes nothing): the top-40 players with a load factor below 1;
// for the top 20, whether his place changes at loadMinutes = 28; and the rank changes inside
// the top 30 against the Stage 2 draft (both amendments off), with the cause: A (the fitted
// playoff-lift expectation) or B (the load factor). Uses the frozen c; ranks do not depend on c
// except through rounding to hundredths.
//
// Run: corepack pnpm exec tsx scripts/rankings/report-amendments.ts [stage2-ranking.json]

import * as fs from "node:fs";
import type { Criteria } from "../../src/lib/rankings/criteria";
import { rankPlayers, type RankingResult } from "../../src/lib/rankings/engine";
import { isLeagueTeam, teamById } from "../../src/lib/season/teams";
import { loadRankingInputs } from "./ranking-inputs";

const { dataset, criteria, externalBare: external } = loadRankingInputs();
const abbr = (id: string) => (isLeagueTeam(id) ? teamById(id).abbreviation : id);

// L = 1 for everyone: m / loadMinutes ≥ 1 for any m > 0.
const noLoad = (rules: Criteria): Criteria => ({ ...rules, loadMinutes: Number.MIN_VALUE });
const plainLift = (rules: Criteria): Criteria => ({
  ...rules,
  winning: { ...rules.winning, playoffLift: { ...rules.winning.playoffLift, expectation: { ...rules.winning.playoffLift.expectation, a: 0, b: 1 } } },
});
const run = (rules: Criteria) => rankPlayers({ dataset, criteria: rules, external });
const ranks = (result: RankingResult) => new Map(result.cards.map((card) => [card.athleteId, card.rank]));

// The Stage 2 file, when given, also gives the draft's own c (ties far down the list depend on rounding at c).
const saved = process.argv[2] ? (JSON.parse(fs.readFileSync(process.argv[2], "utf-8")) as { c: number; players: Array<{ athleteId: string; rank: number; score: number }> }) : null;
const final = run(criteria);
const draftRules = noLoad(plainLift(criteria));
const draft = run(saved ? { ...draftRules, scale: { ...draftRules.scale, c: saved.c } } : draftRules);
const onlyA = ranks(run(noLoad(criteria)));
const onlyB = ranks(run(plainLift(criteria)));
const at28 = ranks(run({ ...criteria, loadMinutes: 28 }));
const finalRank = ranks(final);
const draftRank = ranks(draft);

// The recomputed draft must match the Stage 2 file when one is given.
if (saved) {
  const scores = new Map(draft.cards.map((card) => [card.athleteId, card.score]));
  const mismatches = saved.players.filter((row) => draftRank.get(row.athleteId) !== row.rank || scores.get(row.athleteId) !== row.score).length;
  console.log(`Stage 2 draft recomputed with both amendments off at c = ${saved.c}: ${mismatches} rank or score mismatches against ${process.argv[2]}\n`);
}

console.log(`## Top 40 with L below 1 (loadMinutes ${criteria.loadMinutes})\n\n| # | Player | Team | m (min/game) | L | Impact before → after | Production before → after |\n|---|---|---|---|---|---|---|`);
for (const card of final.cards.slice(0, 40)) {
  if (card.load.factor >= 1) continue;
  const p = card.pillars;
  console.log(
    `| ${card.rank} | ${card.name} | ${abbr(card.teamId)} | ${card.load.minutesPerGame?.toFixed(1)} | ${card.load.factor.toFixed(3)} | ${p.impact.pointsBeforeLoad.toFixed(2)} → ${p.impact.points.toFixed(2)} | ${p.production.pointsBeforeLoad.toFixed(2)} → ${p.production.points.toFixed(2)} |`,
  );
}

console.log("\n## Top 20 at loadMinutes = 28\n");
const moved = final.cards.slice(0, 20).filter((card) => at28.get(card.athleteId) !== card.rank);
console.log(moved.length ? moved.map((card) => `- ${card.name}: ${card.rank} → ${at28.get(card.athleteId)}`).join("\n") : "No top-20 place changes.");
const entering = final.cards.filter((card) => card.rank > 20 && (at28.get(card.athleteId) as number) <= 20);
if (entering.length) console.log(entering.map((card) => `- enters: ${card.name} ${card.rank} → ${at28.get(card.athleteId)}`).join("\n"));

console.log("\n## Rank changes inside the top 30 against the Stage 2 draft\n\n| Player | Draft | Now | A only | B only | Cause |\n|---|---|---|---|---|---|");
const ids = new Set([...final.cards.slice(0, 30), ...draft.cards.slice(0, 30)].map((card) => card.athleteId));
const rows = [...ids]
  .map((id) => ({ card: final.cards.find((card) => card.athleteId === id) ?? final.outForSeason.find((card) => card.athleteId === id), id }))
  .map(({ card, id }) => ({ name: card?.name ?? id, draft: draftRank.get(id) as number, now: finalRank.get(id) as number, a: onlyA.get(id) as number, b: onlyB.get(id) as number }))
  .filter((row) => row.draft !== row.now)
  .sort((x, y) => x.now - y.now);
for (const row of rows) {
  const direction = Math.sign(row.now - row.draft);
  const byA = Math.sign(row.a - row.draft) === direction;
  const byB = Math.sign(row.b - row.draft) === direction;
  const cause = byA && byB ? "A and B" : byA ? "A" : byB ? "B" : "A and B together";
  console.log(`| ${row.name} | ${row.draft} | ${row.now} | ${row.a} | ${row.b} | ${cause} |`);
}
