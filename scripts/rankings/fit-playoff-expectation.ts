// Fits the playoff-lift expectation once: weighted least squares of playoff BPM on the same
// season's regular-season BPM over every player-run in the 2024, 2025 and 2026 playoffs in the
// Basketball Reference advanced tables (all players, not only the pool) with 100+ playoff
// minutes and 500+ regular-season minutes, weighted by playoff minutes. A traded player's
// regular season is his combined row. Prints a, b and n; with --write, freezes them in
// criteria.json (winning.playoffLift.expectation). The engine never refits.
//
// Run: corepack pnpm exec tsx scripts/rankings/fit-playoff-expectation.ts [--write]

import * as fs from "node:fs";
import * as path from "node:path";
import { readCriteria } from "../../src/lib/rankings/criteria";
import { fitLine } from "../../src/lib/rankings/evidence";

const PARSED = "/Users/bilguutei/dev/548-top20/external/parsed";
const criteriaFile = path.join(process.cwd(), "data", "rankings", "2026-12", "criteria.json");
const SEASONS = [2024, 2025, 2026];
const MIN_PLAYOFF = 100;
const MIN_REGULAR = 500;

type Row = { bbrefId: string; name: string; team: string; MP: number; bpm: number | null; isCombined: boolean };
const rowsOf = (file: string) => (JSON.parse(fs.readFileSync(path.join(PARSED, file), "utf-8")) as { rows: Row[] }).rows;

const points: Array<{ x: number; y: number; weight: number }> = [];
for (const season of SEASONS) {
  // One regular-season row per player: the combined row when he was traded, else his only row.
  const regular = new Map<string, Row>();
  for (const row of rowsOf(`bbref_advanced_rs_${season}.json`)) {
    const seen = regular.get(row.bbrefId);
    if (!seen || (row.isCombined && !seen.isCombined)) regular.set(row.bbrefId, row);
  }
  for (const po of rowsOf(`bbref_advanced_po_${season}.json`)) {
    const rs = regular.get(po.bbrefId);
    if (!rs || po.bpm === null || rs.bpm === null || po.MP < MIN_PLAYOFF || rs.MP < MIN_REGULAR) continue;
    points.push({ x: rs.bpm, y: po.bpm, weight: po.MP });
  }
}
const fit = fitLine(points);
const a = Number(fit.a.toFixed(3));
const b = Number(fit.b.toFixed(3));
console.log(`n = ${points.length}, a = ${fit.a.toFixed(4)}, b = ${fit.b.toFixed(4)} (frozen as ${a}, ${b})`);

if (process.argv.includes("--write")) {
  const comment = `Weighted least squares of playoff BPM on the same season's regular-season BPM, every Basketball Reference player-run in the 2024, 2025 and 2026 playoffs with ${MIN_PLAYOFF}+ playoff minutes and ${MIN_REGULAR}+ regular-season minutes (traded players: combined regular-season row), weighted by playoff minutes; n = ${points.length}; fitted once by scripts/rankings/fit-playoff-expectation.ts, never refitted by the engine.`;
  const text = fs.readFileSync(criteriaFile, "utf-8");
  const block = `"playoffLift": {\n      "shrinkMinutes": 500,\n      "expectation": { "a": ${a}, "b": ${b}, "n": ${points.length}, "comment": ${JSON.stringify(comment)} }\n    }`;
  // The one-line form (first freeze) or the multi-line block written by an earlier run.
  const pattern = /"playoffLift": \{[^\n]*\}|"playoffLift": \{\n[\s\S]*?\n {4}\}/;
  if (!pattern.test(text)) throw new Error("criteria.json: playoffLift block not found");
  const next = text.replace(pattern, block);
  readCriteria(JSON.parse(next));
  fs.writeFileSync(criteriaFile, next);
  console.log("frozen in criteria.json");
}
