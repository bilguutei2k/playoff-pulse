// Writes src/lib/elo/past-teams-data.ts, the past teams on /rankings (see past-teams.ts).
//
// Run: corepack pnpm elo:past-teams
// By hand, once a season's games and box scores are stored (then move `SEASONS.last` in
// past-teams.ts), or when the site publishes a new model. Never by the job or in CI.

import * as fs from "node:fs";
import * as path from "node:path";
import { eloRounded } from "../../src/lib/elo/scale";
import { teamById } from "../../src/lib/season/teams";
import { buildPastTeams, pastTeamsSource } from "./past-teams";

const FILE = path.join(__dirname, "..", "..", "src", "lib", "elo", "past-teams-data.ts");

const data = buildPastTeams();
fs.writeFileSync(FILE, pastTeamsSource(data), "utf-8");
for (const { season, teamId, wins, losses, rating, rank, after } of [...data.teams].sort((a, b) => b.rating - a.rating)) {
  const name = `${season - 1}-${String(season).slice(2)} ${teamById(teamId).shortName}`;
  console.log(`${name.padEnd(22)} ${`${wins}-${losses}`.padEnd(6)} ${eloRounded(rating)} (${rank} of 30), after the playoffs ${eloRounded(after)}`);
}
console.log(Object.entries(data.averages).map(([key, value]) => `${key} ${eloRounded(value)}`).join(", "));
console.log(`wrote ${path.relative(process.cwd(), FILE)}`);
