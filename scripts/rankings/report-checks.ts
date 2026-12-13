// Prints the Stage 2 checks: points per 75 against Basketball Reference, on/off against
// Basketball Reference's on-off column, the playoff series the eight missing ESPN games touch,
// and the top-60 absence list (players who missed their team's last five or more games, with
// the latest injury-report text and date). Reads ranking.json, inhouse.json, outside/ and the
// live-data team injury file in the scratch folder. Writes nothing.
//
// Run: corepack pnpm exec tsx scripts/rankings/report-checks.ts [path/to/team-injuries.json]

import * as fs from "node:fs";
import * as path from "node:path";
import type { InhouseDataset, Phase } from "../../src/lib/rankings/types";
import { isLeagueTeam, teamById } from "../../src/lib/season/teams";

const root = process.cwd();
const folder = path.join(root, "data", "rankings", "2026-12");
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;
const injuriesFile = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/out/live/data/live/site/2026-27/team-injuries.json";

type BbrefLine = { MP: number; pts_per_poss: number | null; plus_minus_net: number | null; G: number };
const dataset = readJson<InhouseDataset>(path.join(folder, "inhouse.json"));
const ranking = readJson<{ players: Array<{ rank: number; athleteId: string; name: string; inPool: boolean; team: string }> }>(path.join(folder, "ranking.json"));
const bbref = readJson<{ players: Record<string, Record<string, Partial<Record<Phase, BbrefLine>>>> }>(path.join(folder, "outside", "bbref.json")).players;
const bios = readJson<{ players: Record<string, { injury: { status: string | null; date: string | null; detail: string | null; returnDate: string | null; comment: string | null } | null }> }>(path.join(folder, "outside", "bios.json")).players;
const injuries = readJson<{ teams: Array<{ teamId: string; report: { at: string } | null; rows: Array<{ athleteId: string | null; status: string | null; reason: string | null; source: string; gamesMissed: number }> }> }>(injuriesFile);
const abbr = (id: string) => (isLeagueTeam(id) ? teamById(id).abbreviation : id);
const rankOf = new Map(ranking.players.map((player) => [player.athleteId, player.rank]));
const pooled = dataset.players.filter((player) => ranking.players.find((entry) => entry.athleteId === player.athleteId)?.inPool);

// Points per 75: in-house (stint possessions) against bbref points per 100 possessions × 0.75.
console.log("## Points per 75, regular season, pool players with 1000+ minutes, differing by more than 5%");
let checked = 0;
const pts: string[] = [];
for (const player of pooled) {
  for (const [season, phases] of Object.entries(player.seasons)) {
    const line = phases.regular;
    const ref = bbref[player.athleteId]?.[season]?.regular;
    if (!line || line.minutes < 1000 || !ref || ref.pts_per_poss === null) continue;
    checked += 1;
    const theirs = ref.pts_per_poss * 0.75;
    const diff = line.per75.points / theirs - 1;
    if (Math.abs(diff) > 0.05) pts.push(`| ${player.name} | ${season} | ${line.per75.points.toFixed(1)} | ${theirs.toFixed(1)} | ${(100 * diff).toFixed(1)}% | ${line.minutes.toFixed(0)} vs ${ref.MP} min |`);
  }
}
console.log(`${checked} player-seasons checked, ${pts.length} differ by more than 5%.`);
if (pts.length) console.log(["| Player | Season | 548 | bbref | Diff | Minutes |", "|---|---|---|---|---|---|", ...pts].join("\n"));

// On/off: in-house on − off net per 100 against bbref's on-off column.
console.log("\n## On/off net per 100, regular season, pool players with 1000+ minutes, differing by more than 3 points");
checked = 0;
const onOff: string[] = [];
for (const player of pooled) {
  for (const [season, phases] of Object.entries(player.onOff)) {
    const mine = phases.regular;
    const line = player.seasons[season]?.regular;
    const ref = bbref[player.athleteId]?.[season]?.regular;
    if (!mine || mine.offNet === null || !line || line.minutes < 1000 || !ref || ref.plus_minus_net === null) continue;
    checked += 1;
    const value = mine.onNet - mine.offNet;
    if (Math.abs(value - ref.plus_minus_net) > 3) onOff.push(`| ${player.name} | ${season} | ${value.toFixed(1)} | ${ref.plus_minus_net.toFixed(1)} | ${(value - ref.plus_minus_net).toFixed(1)} |`);
  }
}
console.log(`${checked} player-seasons checked, ${onOff.length} differ by more than 3.`);
if (onOff.length) console.log(["| Player | Season | 548 | bbref | Diff |", "|---|---|---|---|---|", ...onOff].join("\n"));

// The series with missing ESPN games and the players they touch.
console.log("\n## Series with missing ESPN games (2026) and the pool players who played in them");
const touched = new Map<string, string[]>();
for (const player of dataset.players) {
  for (const series of player.series) {
    if (series.missingGames === 0 || !series.played) continue;
    const key = `${abbr(series.teamId)} v ${abbr(series.opponentId)} ${series.round} (${series.missingGames} missing)`;
    const list = touched.get(key) ?? [];
    const rank = rankOf.get(player.athleteId);
    list.push(`${player.name}${rank && rank <= 60 ? ` (#${rank})` : ""}`);
    touched.set(key, list);
  }
}
for (const [key, names] of [...touched].sort()) console.log(`- ${key}: ${names.join(", ")}`);

// Absences.
console.log("\n## Top 60: missed his team's last five or more games");
const reportAt = new Map(injuries.teams.map((team) => [team.teamId, team.report?.at ?? null]));
const rowOf = new Map(injuries.teams.flatMap((team) => team.rows.filter((row) => row.athleteId).map((row) => [row.athleteId as string, { ...row, teamId: team.teamId }])));
console.log("| Rank | Player | Team | Missed (team's last) | In-house trailing absence | Report status, text | Report time (ET) | ESPN status, date, return |");
console.log("|---|---|---|---|---|---|---|---|");
for (const entry of ranking.players.slice(0, 60)) {
  const row = rowOf.get(entry.athleteId);
  const player = dataset.players.find((candidate) => candidate.athleteId === entry.athleteId);
  const absences = player?.availability["2027"]?.absences ?? [];
  const last = absences.at(-1);
  if (!row || row.gamesMissed < 5) continue;
  const bio = bios[entry.athleteId]?.injury;
  const espn = bio ? `${bio.status ?? "?"}, ${bio.date?.slice(0, 10) ?? "?"}${bio.returnDate ? `, return ${bio.returnDate.slice(0, 10)}` : ""}${bio.detail ? `, ${bio.detail}` : ""}` : "none";
  console.log(
    `| ${entry.rank} | ${entry.name} | ${entry.team} | ${row.gamesMissed} | ${last ? `${last.start} to ${last.end}, ${last.games} games` : "none"} | ${row.status ?? "(box scores)"}, ${row.reason ?? "no text"} | ${row.source === "report" ? (reportAt.get(row.teamId) ?? "?") : "n/a"} | ${espn} |`,
  );
}
