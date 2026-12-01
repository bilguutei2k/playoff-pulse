// The live readout of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md, "The live readout"),
// from a ledger file. Reads only; writes nothing.
//
//   corepack pnpm score:v2c <ledger.jsonl>          the reading, or running numbers labelled "not a reading"
//   corepack pnpm score:v2c <ledger.jsonl> --all     the end-of-season descriptive line (every counted game
//                                                     from the first date; decides nothing)
//
// The ledger is the season's append-only file (data/live/ledger/{season}.jsonl on the live-data branch).
// No word is printed before the 500th counted game is final and no earlier game is still without a
// result; before that, the numbers carry the label "not a reading" and no interval or word.

import * as fs from "node:fs";
import { V2C_FIRST_ET_DATE, V2C_K, V2C_MODEL_VERSION, V2C_READING_GAMES } from "../../src/lib/season/params-v2c";
import type { LedgerRow } from "../../src/lib/season/types";
import { v2cCountedGames, v2cReading, v2cRunning, type V2cRunning } from "../../src/lib/season/v2c-readout";

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith("--"));
const all = args.includes("--all");
if (!file) {
  console.error("Usage: corepack pnpm score:v2c <ledger.jsonl> [--all]");
  process.exit(1);
}
const ledger = fs
  .readFileSync(file, "utf-8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as LedgerRow);

const f6 = (value: number) => value.toFixed(6);
const lines = (label: string, running: V2cRunning) => [
  `${label}: ${running.games} counted games`,
  `  v2   Brier ${f6(running.v2.brier)}   log loss ${f6(running.v2.logLoss)}`,
  `  v2c  Brier ${f6(running.v2c.brier)}   log loss ${f6(running.v2c.logLoss)}`,
  `  D_B (v2c - v2) ${f6(running.dBrier)}   D_L ${f6(running.dLogLoss)}`,
];

console.log(`${V2C_MODEL_VERSION}: p_c = Phi(${V2C_K} * Phi^-1(p)) of v2's scored seal; games from ${V2C_FIRST_ET_DATE} (ET).`);

if (all) {
  const count = v2cCountedGames(ledger, { reading: Number.MAX_SAFE_INTEGER });
  const running = v2cRunning(count.games);
  if (!running) console.log("No counted game yet.");
  else for (const line of lines("Descriptive line, all counted games (decides nothing)", running)) console.log(line);
  process.exit(0);
}

const count = v2cCountedGames(ledger);
if (!count.complete) {
  const running = v2cRunning(count.games);
  console.log(`Not a reading: ${count.games.length} of ${V2C_READING_GAMES} counted games are final.`);
  if (count.blocking.length > 0) console.log(`Waiting on ${count.blocking.length} earlier game(s) with no result: ${count.blocking.map((g) => g.gameId).join(", ")}.`);
  if (running) for (const line of lines("Running numbers, not a reading", running)) console.log(line);
  process.exit(0);
}

const reading = v2cReading(count);
const first = count.games[0];
const last = count.games[count.games.length - 1];
for (const line of lines(`The reading (${first.etDate} to ${last.etDate} ET)`, reading.running)) console.log(line);
console.log(`  D_B ${f6(reading.dBrier.estimate)}, 95% interval ${f6(reading.dBrier.lower)} to ${f6(reading.dBrier.upper)} (${reading.dBrier.dates} ET dates, ${reading.dBrier.draws} draws, seed 20261130)`);
console.log(`  D_L ${f6(reading.dLogLoss.estimate)}, 95% interval ${f6(reading.dLogLoss.lower)} to ${f6(reading.dLogLoss.upper)}`);
console.log(`  k on these games ${reading.k.estimate.toFixed(4)}, 95% interval ${reading.k.lower.toFixed(4)} to ${reading.k.upper.toFixed(4)}`);
console.log(`Word: ${reading.word}`);
