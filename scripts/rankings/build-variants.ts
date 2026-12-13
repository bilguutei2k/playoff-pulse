// Writes data/rankings/2026-12/variants.json: the top 30 (athlete ID, rank, score) under each
// "If you weigh it differently" variant (scripts/rankings/variants.ts). Reads the same inputs
// as build-ranking.ts and changes no file but variants.json.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-variants.ts

import * as fs from "node:fs";
import * as path from "node:path";
import { MONTH, folder, loadRankingInputs } from "./ranking-inputs";
import { buildVariants } from "./variants";

const inputs = loadRankingInputs();
const file = buildVariants({ dataset: inputs.dataset, criteria: inputs.criteria, external: inputs.external, edition: MONTH });
fs.writeFileSync(path.join(folder, "variants.json"), `${JSON.stringify(file, null, 1)}\n`);
for (const variant of file.variants) {
  console.log(`${variant.id.padEnd(16)} ${variant.top30.slice(0, 5).map((row) => `${row.rank}. ${row.athleteId} ${row.score.toFixed(2)}`).join("  ")}`);
}
