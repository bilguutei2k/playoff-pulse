// Writes data/rankings/2026-12/ranking.json from the in-house dataset, the criteria and any
// outside inputs, and prints the top 40 and the pool distribution of every component.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-ranking.ts [externalInputs.json] [panel.json]
// Without outside inputs (Stage 1) the ranking is in-house only and marked incomplete.

import * as fs from "node:fs";
import * as path from "node:path";
import { readCriteria } from "../../src/lib/rankings/criteria";
import { PILLARS, rankPlayers, type PlayerCard, type RankingResult } from "../../src/lib/rankings/engine";
import type { ExternalInputs, InhouseDataset, PanelGrades } from "../../src/lib/rankings/types";
import { isLeagueTeam, teamById } from "../../src/lib/season/teams";

const root = process.cwd();
const MONTH = "2026-12";
const folder = path.join(root, "data", "rankings", MONTH);
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;

const dataset = readJson<InhouseDataset>(path.join(folder, "inhouse.json"));
const criteria = readCriteria(readJson(path.join(folder, "criteria.json")));
const external = process.argv[2] ? readJson<ExternalInputs>(process.argv[2]) : undefined;
const panel = process.argv[3] ? readJson<Record<string, PanelGrades>>(process.argv[3]) : undefined;

const result = rankPlayers({ dataset, criteria, external, panel });
const round = (value: number | null, digits: number) => (value === null ? null : Number(value.toFixed(digits)));
const team = (id: string) => (isLeagueTeam(id) ? teamById(id).abbreviation : id);

function compactCard(card: PlayerCard) {
  return {
    rank: card.rank,
    athleteId: card.athleteId,
    name: card.name,
    teamId: card.teamId,
    age: card.age,
    weightedMinutes: round(card.weightedMinutes, 0),
    inPool: card.inPool,
    score: card.score,
    rawTotal: card.rawTotal,
    pillars: Object.fromEntries(PILLARS.map((pillar) => [pillar, card.pillars[pillar].points])),
    availability: { share: round(card.availability.share, 4), factor: round(card.availability.factor, 4), outLong: card.availability.outLong, cost: card.availability.cost },
    components: Object.fromEntries(
      Object.entries(card.components).map(([id, value]) => [
        id,
        { raw: round(value.raw, 4), weight: round(value.weight, 1), shrunk: round(value.shrunk, 4), score: round(value.score, 4), kind: value.kind },
      ]),
    ),
    families: Object.fromEntries(Object.entries(card.families).map(([id, value]) => [id, { score: round(value.score, 4), weight: round(value.weight, 4), metrics: value.metrics }])),
    weights: Object.fromEntries(PILLARS.map((pillar) => [pillar, Object.fromEntries(Object.entries(card.pillars[pillar].weights).map(([part, weight]) => [part, round(weight, 4)]))])),
  };
}

const output = {
  version: 1,
  stage: external || panel ? "with outside inputs" : "Stage 1: in-house inputs only (incomplete)",
  throughEtDate: dataset.throughEtDate,
  complete: result.complete,
  missing: result.missing,
  c: result.c,
  pillarWeights: result.pillarWeights,
  poolSize: result.poolSize,
  distribution: result.distribution.map((row) => ({
    component: row.component,
    n: row.n,
    mean: round(row.mean, 4),
    sd: round(row.sd, 4),
    top: row.top.map((entry) => ({ athleteId: entry.athleteId, name: entry.name, value: round(entry.value, 4) })),
  })),
  players: result.cards.map(compactCard),
  outForSeason: result.outForSeason.map(compactCard),
};
const { players, outForSeason, ...head } = output;
fs.writeFileSync(
  path.join(folder, "ranking.json"),
  `${JSON.stringify(head, null, 1).slice(0, -2)},\n"players":[\n${players.map((p) => JSON.stringify(p)).join(",\n")}\n],\n"outForSeason":${JSON.stringify(outForSeason)}}\n`,
);

printTable(result);

function printTable(ranking: RankingResult): void {
  console.log(`\n${output.stage}. Missing: ${ranking.missing.join("; ") || "none"}`);
  console.log(`c = ${ranking.c}; pillar weights ${JSON.stringify(Object.fromEntries(Object.entries(ranking.pillarWeights).map(([k, v]) => [k, Number(v.toFixed(2))])))}; pool ${ranking.poolSize}\n`);
  console.log("| # | Player | Team | Age | Wtd min | Score | Impact | Production | Winning | Eye test | Avail. cost |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const card of ranking.cards.slice(0, 40)) {
    const p = card.pillars;
    console.log(
      `| ${card.rank} | ${card.name} | ${team(card.teamId)} | ${card.age ?? "n/a"} | ${Math.round(card.weightedMinutes)} | ${card.score.toFixed(2)} | ${p.impact.points.toFixed(2)} | ${p.production.points.toFixed(2)} | ${p.winning.points.toFixed(2)} | ${p.eyeTest.missing ? "n/a" : p.eyeTest.points.toFixed(2)} | ${card.availability.cost.toFixed(2)} |`,
    );
  }
  console.log("\nPool distribution (input to each score: shrunk value for z components, raw for bounded):");
  for (const row of ranking.distribution) {
    console.log(
      `${row.component}: n ${row.n}, mean ${row.mean.toFixed(3)}, sd ${row.sd.toFixed(3)}; top ${row.top.map((entry) => `${entry.name} ${entry.value.toFixed(3)}`).join(", ")}`,
    );
  }
  const scores = ranking.cards.filter((card) => card.inPool).map((card) => card.score);
  const sorted = [...scores].sort((a, b) => b - a);
  console.log(`\nPool scores: n ${scores.length}, max ${sorted[0]?.toFixed(2)}, 20th ${sorted[19]?.toFixed(2)}, 40th ${sorted[39]?.toFixed(2)}, median ${sorted[Math.floor(sorted.length / 2)]?.toFixed(2)}, min ${sorted.at(-1)?.toFixed(2)}`);
}
