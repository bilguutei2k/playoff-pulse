// Stage B, the one live reading of candidate `live-2026.27-v2a` (docs/live/registration-v2a.md,
// "Stage B, the live reading"), from the 2026-27 ledger file. Reads the ledger; writes nothing
// unless --archive is given. Ported from score-v2m.ts (PR #50).
//
//   corepack pnpm score:v2a <ledger.jsonl>                    the reading, or running numbers labelled "not a reading"
//   corepack pnpm score:v2a <ledger.jsonl> --archive <file>   the same, and the reading written to <file> once
//
// The ledger is the season's append-only file (data/live/ledger/2026-27.jsonl on the live-data
// branch). The reading is formed on the shortest prefix of that file whose counted set is complete,
// so it is the same whenever this is run and whatever was appended later. No word is printed before
// that; until then the numbers carry the label "not a reading" and no interval or word. A ledger of
// another season, or one without v2m rows, is refused. The archive is committed as
// docs/live/evaluation-v2a-reading.json.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { V2A_FIRST_ET_DATE, V2A_LAST_ET_DATE, V2A_MODEL_VERSION, V2A_SEED, V2A_STAGE_B_GAMES } from "../../src/lib/season/params-v2a";
import type { LedgerRow } from "../../src/lib/season/types";
import {
  V2A_NOT_WORSE_MARGIN,
  V2A_STAGE_B_COMPARATOR,
  v2aLedgerProblems,
  v2aReading,
  v2aRunning,
  v2aStanding,
  type V2aRunning,
} from "../../src/lib/season/v2a-readout";

const args = process.argv.slice(2);
const archiveAt = args.indexOf("--archive");
const archive = archiveAt >= 0 ? args[archiveAt + 1] : null;
const archiveValueAt = archiveAt >= 0 ? archiveAt + 1 : -1;
const file = args.find((arg, i) => !arg.startsWith("--") && i !== archiveValueAt);
if (!file || (archiveAt >= 0 && !archive)) {
  console.error("Usage: corepack pnpm score:v2a <ledger.jsonl> [--archive <file>]");
  process.exit(1);
}
if (archive && fs.existsSync(archive)) {
  console.error(`${archive} exists: the reading was archived. It is never written again.`);
  process.exit(1);
}
const rawLines = fs.readFileSync(file, "utf-8").split("\n").filter(Boolean);
const ledger = rawLines.map((line) => JSON.parse(line) as LedgerRow);
const problems = v2aLedgerProblems(ledger);
if (problems.length > 0) {
  console.error(`Not the ledger Stage B reads: ${problems.join("; ")}.`);
  process.exit(1);
}

const f6 = (value: number) => value.toFixed(6);
const lines = (label: string, running: V2aRunning) => [
  `${label}: ${running.games} counted games`,
  `  v2a  Brier ${f6(running.v2a.brier)}   log loss ${f6(running.v2a.logLoss)}`,
  `  v2m  Brier ${f6(running.v2m.brier)}   log loss ${f6(running.v2m.logLoss)}`,
  `  D (v2a - v2m, Brier) ${f6(running.dBrier)}   log loss difference ${f6(running.dLogLoss)} (reported only)`,
];

console.log(`${V2A_MODEL_VERSION} against ${V2A_STAGE_B_COMPARATOR}: each on its own scored seal; games from ${V2A_FIRST_ET_DATE} to ${V2A_LAST_ET_DATE} (ET).`);

const standing = v2aStanding(ledger);
const count = standing.count;
if (standing.prefixRows === null) {
  const running = v2aRunning(count.games);
  console.log(`Not a reading: ${count.games.length} of ${V2A_STAGE_B_GAMES} counted games are final.`);
  if (count.blocking.length > 0) console.log(`Waiting on ${count.blocking.length} earlier game(s) with no result: ${count.blocking.map((g) => g.gameId).join(", ")}.`);
  if (count.abandoned.length > 0) console.log(`Abandoned (no result a week after the sealed tip; never counted): ${count.abandoned.map((g) => g.gameId).join(", ")}.`);
  if (running) for (const line of lines("Running numbers, not a reading", running)) console.log(line);
  if (archive) console.log("Nothing archived: there is no reading yet.");
  process.exit(0);
}

const reading = v2aReading(count);
const prefixSha256 = createHash("sha256").update(rawLines.slice(0, standing.prefixRows).map((line) => `${line}\n`).join("")).digest("hex");
const first = count.games[0];
const last = count.games[count.games.length - 1];
for (const line of lines(`The reading (${first.etDate} to ${last.etDate} ET)`, reading.running)) console.log(line);
if (reading.completeBy === "season-end") {
  console.log(`  The window closed with ${reading.games} counted games, fewer than ${V2A_STAGE_B_GAMES}.`);
}
console.log(`  D ${f6(reading.dBrier.estimate)}, 95% interval ${f6(reading.dBrier.lower)} to ${f6(reading.dBrier.upper)} (${reading.dBrier.dates} ET dates, ${reading.dBrier.draws} draws, seed ${V2A_SEED}); bound ${V2A_NOT_WORSE_MARGIN}`);
console.log(`  Formed on the first ${standing.prefixRows} rows of the ledger (sha256 of those lines ${prefixSha256}).`);
if (count.abandoned.length > 0) console.log(`  Abandoned, never counted: ${count.abandoned.map((g) => g.gameId).join(", ")}.`);
console.log(`Word: ${reading.word}`);
console.log("The two models differ by too little for 500 games to separate them. The reading is a guard against a mistake, not a test of an improvement.");

if (archive) {
  const output = {
    version: V2A_MODEL_VERSION,
    comparator: V2A_STAGE_B_COMPARATOR,
    note: "The one Stage B reading of live-2026.27-v2a (docs/live/registration-v2a.md, 'Stage B, the live reading'). Formed on the shortest prefix of the append-only 2026-27 ledger whose counted set is complete. D is mean v2a Brier minus v2m Brier; negative means a lower score. Written once.",
    firstEtDate: count.firstEtDate,
    lastEtDate: count.lastEtDate,
    registeredGames: V2A_STAGE_B_GAMES,
    completeBy: reading.completeBy,
    ledger: { file: path.basename(file), prefixRows: standing.prefixRows, prefixSha256 },
    games: count.games,
    abandoned: count.abandoned,
    reading: {
      games: reading.games,
      v2a: reading.running.v2a,
      v2m: reading.running.v2m,
      dBrier: reading.dBrier,
      dLogLossReportedOnly: reading.running.dLogLoss,
      notWorseMargin: V2A_NOT_WORSE_MARGIN,
      seed: V2A_SEED,
      word: reading.word,
    },
  };
  fs.writeFileSync(archive, `${JSON.stringify(output, null, 2)}\n`, { encoding: "utf-8", flag: "wx" });
  console.log(`Archived to ${archive}.`);
}
