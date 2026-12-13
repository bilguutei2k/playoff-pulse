// The live readout of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md, "The live readout"),
// from the 2026-27 ledger file. Reads the ledger; writes nothing unless --archive is given.
//
//   corepack pnpm score:v2c <ledger.jsonl>                    the reading, or running numbers labelled "not a reading"
//   corepack pnpm score:v2c <ledger.jsonl> --archive <file>   the same, and the reading written to <file> once
//   corepack pnpm score:v2c <ledger.jsonl> --all              the end-of-season descriptive line (every counted
//                                                             game in the window; decides nothing)
//
// The ledger is the season's append-only file (data/live/ledger/2026-27.jsonl on the live-data branch).
// The reading is formed on the shortest prefix of that file whose counted set is complete, so it is the
// same whenever this is run and whatever was appended later. No word is printed before that; until then
// the numbers carry the label "not a reading" and no interval or word. A ledger of another season, or one
// without v2 rows, is refused.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { V2C_FIRST_ET_DATE, V2C_K, V2C_LAST_ET_DATE, V2C_MODEL_VERSION, V2C_READING_GAMES } from "../../src/lib/season/params-v2c";
import type { LedgerRow } from "../../src/lib/season/types";
import { v2cCountedGames, v2cLedgerProblems, v2cReading, v2cRunning, v2cStanding, V2C_SEED, type V2cRunning } from "../../src/lib/season/v2c-readout";

const args = process.argv.slice(2);
const archiveAt = args.indexOf("--archive");
const archive = archiveAt >= 0 ? args[archiveAt + 1] : null;
const archiveValueAt = archiveAt >= 0 ? archiveAt + 1 : -1;
const file = args.find((arg, i) => !arg.startsWith("--") && i !== archiveValueAt);
const all = args.includes("--all");
if (!file || (archiveAt >= 0 && !archive)) {
  console.error("Usage: corepack pnpm score:v2c <ledger.jsonl> [--archive <file> | --all]");
  process.exit(1);
}
if (archive && fs.existsSync(archive)) {
  console.error(`${archive} exists: the reading was archived. It is never written again.`);
  process.exit(1);
}
const rawLines = fs.readFileSync(file, "utf-8").split("\n").filter(Boolean);
const ledger = rawLines.map((line) => JSON.parse(line) as LedgerRow);
const problems = v2cLedgerProblems(ledger);
if (problems.length > 0) {
  console.error(`Not the ledger v2c reads: ${problems.join("; ")}.`);
  process.exit(1);
}

const f6 = (value: number) => value.toFixed(6);
const lines = (label: string, running: V2cRunning) => [
  `${label}: ${running.games} counted games`,
  `  v2   Brier ${f6(running.v2.brier)}   log loss ${f6(running.v2.logLoss)}`,
  `  v2c  Brier ${f6(running.v2c.brier)}   log loss ${f6(running.v2c.logLoss)}`,
  `  D_B (v2c - v2) ${f6(running.dBrier)}   D_L ${f6(running.dLogLoss)}`,
];

console.log(`${V2C_MODEL_VERSION}: p_c = Phi(${V2C_K} * Phi^-1(p)) of v2's scored seal; games from ${V2C_FIRST_ET_DATE} to ${V2C_LAST_ET_DATE} (ET).`);

if (all) {
  const count = v2cCountedGames(ledger, { reading: Number.MAX_SAFE_INTEGER });
  const running = v2cRunning(count.games);
  if (!running) console.log("No counted game yet.");
  else for (const line of lines("Descriptive line, all counted games (decides nothing)", running)) console.log(line);
  process.exit(0);
}

const standing = v2cStanding(ledger);
const count = standing.count;
if (standing.prefixRows === null) {
  const running = v2cRunning(count.games);
  console.log(`Not a reading: ${count.games.length} of ${V2C_READING_GAMES} counted games are final.`);
  if (count.blocking.length > 0) console.log(`Waiting on ${count.blocking.length} earlier game(s) with no result: ${count.blocking.map((g) => g.gameId).join(", ")}.`);
  if (count.abandoned.length > 0) console.log(`Abandoned (no result a week after the sealed tip; never counted): ${count.abandoned.map((g) => g.gameId).join(", ")}.`);
  if (running) for (const line of lines("Running numbers, not a reading", running)) console.log(line);
  if (archive) console.log("Nothing archived: there is no reading yet.");
  process.exit(0);
}

const reading = v2cReading(count);
const prefixSha256 = createHash("sha256").update(rawLines.slice(0, standing.prefixRows).map((line) => `${line}\n`).join("")).digest("hex");
const first = count.games[0];
const last = count.games[count.games.length - 1];
for (const line of lines(`The reading (${first.etDate} to ${last.etDate} ET)`, reading.running)) console.log(line);
if (reading.completeBy === "season-end") {
  console.log(`  The window closed with ${reading.games} counted games, fewer than ${V2C_READING_GAMES}: the registered table for ${V2C_READING_GAMES} games does not describe this reading.`);
}
console.log(`  D_B ${f6(reading.dBrier.estimate)}, 95% interval ${f6(reading.dBrier.lower)} to ${f6(reading.dBrier.upper)} (${reading.dBrier.dates} ET dates, ${reading.dBrier.draws} draws, seed ${V2C_SEED})`);
console.log(`  D_L ${f6(reading.dLogLoss.estimate)}, 95% interval ${f6(reading.dLogLoss.lower)} to ${f6(reading.dLogLoss.upper)}`);
console.log(
  reading.k
    ? `  k on these games ${reading.k.estimate.toFixed(4)}, 95% interval ${reading.k.lower.toFixed(4)} to ${reading.k.upper.toFixed(4)}`
    : "  k on these games: not estimable (too few games).",
);
console.log(`  Formed on the first ${standing.prefixRows} rows of the ledger (sha256 of those lines ${prefixSha256}).`);
if (count.abandoned.length > 0) console.log(`  Abandoned, never counted: ${count.abandoned.map((g) => g.gameId).join(", ")}.`);
console.log(`Word: ${reading.word}`);

if (archive) {
  const output = {
    version: V2C_MODEL_VERSION,
    note: "The one live reading of live-2026.27-v2c (docs/live/registration-v2c.md, 'The live readout'). Formed on the shortest prefix of the append-only 2026-27 ledger whose counted set is complete. Differences are v2c minus v2; negative means a lower score. Written once.",
    k: V2C_K,
    firstEtDate: count.firstEtDate,
    lastEtDate: count.lastEtDate,
    registeredGames: V2C_READING_GAMES,
    completeBy: reading.completeBy,
    ledger: { file: path.basename(file), prefixRows: standing.prefixRows, prefixSha256 },
    games: count.games.map((g) => ({ gameId: g.gameId, etDate: g.etDate, tipUtc: g.tipUtc, sealKind: g.sealKind, issuedAt: g.issuedAt, p: g.p, pc: Number(g.pc.toFixed(6)), homeWon: g.homeWon })),
    abandoned: count.abandoned,
    reading: {
      games: reading.games,
      v2: reading.running.v2,
      v2c: reading.running.v2c,
      dBrier: reading.dBrier,
      dLogLoss: reading.dLogLoss,
      k: reading.k,
      seed: V2C_SEED,
      word: reading.word,
    },
  };
  fs.writeFileSync(archive, `${JSON.stringify(output, null, 2)}\n`, { encoding: "utf-8", flag: "wx" });
  console.log(`Archived to ${archive}.`);
}
