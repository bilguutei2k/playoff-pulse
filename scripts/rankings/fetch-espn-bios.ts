// Fetches the ESPN bio of every reference-pool player missing from the outside agent's
// parsed/espn_bios.json, from the same endpoint it used, caching each raw response as
// external/raw/espn_athlete_{athleteId}.json (never refetched). One request at a time.
//
// Run: corepack pnpm exec tsx scripts/rankings/fetch-espn-bios.ts [externalDirectory]

import * as fs from "node:fs";
import * as path from "node:path";
import type { InhouseDataset } from "../../src/lib/rankings/types";

const external = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/external";
const URL = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/";
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const dataset = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/rankings/2026-12/inhouse.json"), "utf-8")) as InhouseDataset;
  const parsed = JSON.parse(fs.readFileSync(path.join(external, "parsed/espn_bios.json"), "utf-8")) as { rows: Array<{ athleteId: string }> };
  const have = new Set(parsed.rows.map((row) => row.athleteId));
  const wanted = dataset.players.filter((player) => player.inPool && !have.has(player.athleteId)).map((player) => player.athleteId);
  const log: string[] = [];
  for (const athleteId of wanted) {
    const file = path.join(external, "raw", `espn_athlete_${athleteId}.json`);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) continue;
    const response = await fetch(`${URL}${athleteId}`, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (data backfill)" } });
    const body = await response.text();
    if (response.ok) fs.writeFileSync(file, body);
    log.push(JSON.stringify({ url: `${URL}${athleteId}`, fetchedAt: new Date().toISOString(), status: response.status, bytes: body.length, file: path.basename(file) }));
    await pause(400);
  }
  if (log.length) fs.appendFileSync(path.join(external, "raw", "_fetchlog.jsonl"), `${log.join("\n")}\n`);
  console.log(`[bios] ${wanted.length} pool players missing from espn_bios.json; fetched ${log.length}: ${log.filter((line) => line.includes('"status":200')).length} ok`);
}

void main();
