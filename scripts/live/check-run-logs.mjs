// Checks saved run logs against the public ledger: is each sealed forecast in its run's log,
// with the same number, before tip? Anyone can run it; it needs Node 24 and tar, no install and
// no GitHub account. docs/live/run-logs.md has the three commands (download, signature, this).
//
// Usage: node scripts/live/check-run-logs.mjs <folder with the 548-run-logs-*.tar.gz files>
//          [--ledger <file> | --ledger-ref <git ref>]
// It reads the published ledger from GitHub, or the file given, or, as the daily job does, the
// one at a git ref. Exit status 1 when a forecast differs from its log, was printed at or after
// tip or is missing from its log (opening day's first four excepted, see PRINTED_ONLY_A_COUNT),
// or when a saved log is damaged.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  PRINTED_ONLY_A_COUNT,
  REPOSITORY,
  dayOfBundle,
  emptyTally,
  logText,
  loggedSeals,
  parseLedger,
  sealingRuns,
  tallyRun,
} from "./run-logs.mjs";

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : null;
};
const ledgerFile = option("--ledger");
const ledgerRef = option("--ledger-ref");
const [folder] = args;
if (!folder || args.length > 1) {
  console.error("usage: node scripts/live/check-run-logs.mjs <folder with the 548-run-logs-*.tar.gz files> [--ledger <file> | --ledger-ref <git ref>]");
  process.exit(2);
}

const files = fs
  .readdirSync(folder, { recursive: true })
  .map(String)
  .filter((name) => dayOfBundle(path.basename(name)))
  .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
if (files.length === 0) {
  console.error(`No 548-run-logs-*.tar.gz files in ${folder}.`);
  process.exit(2);
}

async function readLedger(file) {
  if (ledgerFile) return fs.readFileSync(ledgerFile, "utf8");
  if (ledgerRef) return execFileSync("git", ["show", `${ledgerRef}:${file}`], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const url = `https://raw.githubusercontent.com/${REPOSITORY}/live-data/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not read ${url}: HTTP ${response.status}`);
  return response.text();
}

const saved = new Map();
const ledgers = new Set();
const problems = [];
let deleted = 0;
const work = fs.mkdtempSync(path.join(os.tmpdir(), "548-run-logs-"));
try {
  for (const file of files) {
    execFileSync("tar", ["-xzf", path.resolve(folder, file), "-C", work]);
    const home = path.join(work, path.basename(file, ".tar.gz"));
    const index = JSON.parse(fs.readFileSync(path.join(home, "index.json"), "utf8"));
    ledgers.add(index.ledger.file);
    for (const run of index.runs) {
      const attempts = saved.get(run.runId) ?? [];
      saved.set(run.runId, attempts);
      if (run.log === null) {
        deleted += 1;
        attempts.push({ logged: [], completedAt: run.completedAt });
        continue;
      }
      const zip = fs.readFileSync(path.join(home, path.basename(run.log)));
      if (createHash("sha256").update(zip).digest("hex") !== run.sha256) {
        problems.push(`${path.basename(file)}: the log of run ${run.runId} is not the one its index names`);
        attempts.push({ logged: [], completedAt: null });
        continue;
      }
      attempts.push({ logged: loggedSeals(logText(zip)), completedAt: run.completedAt });
    }
    fs.rmSync(home, { recursive: true, force: true });
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}

const tally = emptyTally();
const notes = [];
let waiting = 0;
for (const ledger of ledgers) {
  for (const run of sealingRuns(parseLedger(await readLedger(ledger)))) {
    const attempts = saved.get(run.runId);
    if (attempts) notes.push(...tallyRun(tally, run.seals, attempts));
    else waiting += run.seals.length;
  }
}

const n = (value) => value.toLocaleString("en-US");
const lines = [];
const report = (label, count, status = null, more = "") => {
  lines.push(`${label}: ${n(count)}${more}`);
  for (const { seal } of notes.filter((note) => note.status === status)) {
    lines.push(`  ${seal.etDate} ${seal.modelVersion} ${seal.sealKind ?? "morning"} seal, game ${seal.gameId}, run ${seal.runId}`);
  }
};
lines.push(`Saved days: ${n(files.length)}. Runs: ${n(saved.size)}. Sealed forecasts: ${n(tally.seals)}.`);
const closest = tally.closestMinutes === null ? "" : `, the closest ${Math.floor(tally.closestMinutes)} minutes before`;
report("In their run's log with the same number, before tip", tally.matched, null, closest);
report("  of those, whole run finished before tip by GitHub's record", tally.finishedBeforeTip);
report("Different from their log", tally.differs, "differs");
report("Printed at or after tip", tally.late, "late");
report("Not in their run's log", tally.notPrinted, "not-printed");
if (deleted > 0) report("Logs GitHub had already deleted when their day was saved", deleted);
if (waiting > 0) report("Sealed by runs that are not in this folder", waiting);
for (const problem of problems) lines.push(`DAMAGED: ${problem}`);
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${lines.join("\n")}\n\`\`\`\n`);

const unexplained = notes.filter((note) => note.status === "not-printed" && !PRINTED_ONLY_A_COUNT.has(note.seal.runId));
if (tally.differs > 0 || tally.late > 0 || unexplained.length > 0 || problems.length > 0) process.exitCode = 1;
