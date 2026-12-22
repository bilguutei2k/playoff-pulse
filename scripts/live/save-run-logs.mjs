// Packs GitHub's own logs of the runs that sealed forecasts, one file for each UTC day, for
// .github/workflows/save-run-logs.yml to sign and add to the season's release. GitHub deletes a
// run's logs, and since 2026-10-01 its record too, 90 days after the run.
//
// A day is packed once: when it has been over for two hours, a run on it sealed something
// (`runId` on the ledger's seal rows), and the release has no file for it yet. So a missed or
// failed day is picked up by the next run, and nothing already saved is made again.
//
// Each day's file holds, for every such run, the log archive exactly as GitHub returned it and,
// in index.json, its SHA-256 and what GitHub's record of the run says: when it was created,
// started and finished, the commit it ran and how it ended. Those times are GitHub's servers',
// not the job's. No name or email address from the record is copied.
//
// Usage: node scripts/live/save-run-logs.mjs <out folder>   writes <out>/<season>/548-run-logs-<day>.tar.gz
// Needs gh (GH_TOKEN with actions: read and contents: read), tar, and git with
// origin/live-data fetched. GITHUB_REPOSITORY names the repository. MAX_RUNS (default 350, two
// requests a run) keeps one execution inside GITHUB_TOKEN's 1,000 requests an hour, which the
// live job shares; the rest wait for the next. DRY_RUN=1 packs the two newest finished days,
// saved or not, so a change can be tried at any time.
// It only reads from GitHub. A day with a log it cannot get is left out, reported and tried
// again next time, and the exit status is 1 after every other day is packed.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  GONE_AFTER_MS,
  REPOSITORY,
  bundleName,
  dayOfBundle,
  daysToSave,
  logText,
  loggedSeals,
  parseLedger,
  releaseTag,
  sealingRuns,
  withinLimit,
} from "./run-logs.mjs";

const LEDGER_DIR = "data/live/ledger/";
const DRY_RUN_DAYS = 2;
const out = process.argv[2];
if (!out) throw new Error("usage: node scripts/live/save-run-logs.mjs <out folder>");
const repo = process.env.GITHUB_REPOSITORY || REPOSITORY;
const ref = process.env.DATA_REF || "origin/live-data";
const now = process.env.NOW ? Date.parse(process.env.NOW) : Date.now();
const maxRuns = Number(process.env.MAX_RUNS) > 0 ? Number(process.env.MAX_RUNS) : 350;
const dry = process.env.DRY_RUN === "1";

const run = (command, args, options = {}) =>
  execFileSync(command, args, { maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...options });
const git = (...args) => run("git", args).toString("utf8").trim();
const reason = (error) => (error?.stderr?.toString().trim() || error?.message || String(error)).split("\n")[0];

/** `gh api <path>` as bytes, or null when GitHub says it is gone and the run is old enough for that to be true. */
function fromGitHub(route, ageMs) {
  try {
    return run("gh", ["api", `repos/${repo}/${route}`]);
  } catch (error) {
    if (/\(HTTP (?:404|410)\)/.test(error?.stderr?.toString() ?? "") && ageMs > GONE_AFTER_MS) return null;
    throw error;
  }
}

/**
 * Days the season's release already has a file for. No release yet means none; any other failure
 * stops the job. A half-finished upload does not count, so it fails loudly instead of passing
 * for a saved day.
 */
function savedDays(season) {
  let release;
  try {
    release = run("gh", ["api", `repos/${repo}/releases/tags/${releaseTag(season)}`, "--jq", ".id"]).toString("utf8").trim();
  } catch (error) {
    if (/\(HTTP 404\)/.test(error?.stderr?.toString() ?? "")) return [];
    throw error;
  }
  const names = run("gh", ["api", "--paginate", `repos/${repo}/releases/${release}/assets?per_page=100`, "--jq", '.[] | select(.state == "uploaded") | .name']);
  return names.toString("utf8").split("\n").map(dayOfBundle).filter(Boolean);
}

const recordOf = (runId, attempt, ageMs) => {
  const body = fromGitHub(attempt === null ? `actions/runs/${runId}` : `actions/runs/${runId}/attempts/${attempt}`, ageMs);
  return body ? JSON.parse(body.toString("utf8")) : null;
};

/**
 * A run's record and log, written to `folder`. A run that was started again keeps the logs of
 * every attempt: the first is the one that sealed.
 */
function saveRun(runId, ageMs, folder) {
  const latest = recordOf(runId, null, ageMs);
  if (latest && latest.status !== "completed") throw new Error(`run ${runId} has not finished (${latest.status})`);
  const attempts = latest?.run_attempt ?? 1;
  const entries = [];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const record = attempt === attempts ? latest : recordOf(runId, attempt, ageMs);
    const zip = fromGitHub(`actions/runs/${runId}/attempts/${attempt}/logs`, ageMs);
    const file = attempt === 1 ? `${runId}.zip` : `${runId}-attempt-${attempt}.zip`;
    // Read before it is kept, so an answer that is not a log fails the day instead of being saved.
    const printed = zip ? loggedSeals(logText(zip)).length : null;
    if (zip) fs.writeFileSync(path.join(folder, file), zip);
    entries.push({
      runId,
      attempt,
      workflow: record?.path ?? null,
      event: record?.event ?? null,
      headSha: record?.head_sha ?? null,
      createdAt: record?.created_at ?? null,
      startedAt: record?.run_started_at ?? null,
      completedAt: record?.updated_at ?? null,
      conclusion: record?.conclusion ?? null,
      log: zip ? file : null,
      sha256: zip ? createHash("sha256").update(zip).digest("hex") : null,
      forecastsPrinted: printed,
    });
  }
  return entries;
}

function packDay(season, commit, { day, runs }) {
  const name = bundleName(day);
  const target = path.join(out, season);
  const folder = path.join(target, name);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  try {
    const entries = runs.flatMap(({ runId, seals }) => saveRun(runId, now - Date.parse(seals[0].issuedAt), folder));
    const index = {
      schema: 1,
      repository: repo,
      day,
      savedAt: new Date(now).toISOString(),
      ledger: { file: `${LEDGER_DIR}${season}.jsonl`, commit },
      runs: entries,
    };
    fs.writeFileSync(path.join(folder, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
    run("tar", ["-czf", `${name}.tar.gz`, name], { cwd: target, env: { ...process.env, COPYFILE_DISABLE: "1" } });
    const bytes = fs.statSync(path.join(target, `${name}.tar.gz`)).size;
    const gone = entries.filter((entry) => entry.log === null).length;
    console.log(`${day}: ${entries.length} runs, ${bytes} bytes${gone ? `, ${gone} already deleted by GitHub` : ""}`);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const commit = git("rev-parse", ref);
const failures = [];
let packed = 0;
let left = maxRuns;
for (const file of git("ls-tree", "--name-only", ref, LEDGER_DIR).split("\n").filter((name) => name.endsWith(".jsonl"))) {
  const season = path.basename(file, ".jsonl");
  const rows = parseLedger(run("git", ["show", `${ref}:${file}`]).toString("utf8"));
  const saved = savedDays(season);
  const waiting = daysToSave(sealingRuns(rows), dry ? [] : saved, now);
  const days = dry ? waiting.slice(-DRY_RUN_DAYS) : left > 0 ? withinLimit(waiting, left) : [];
  console.log(
    dry
      ? `${season}: dry run of the newest ${days.length} finished days (${saved.length} already saved)`
      : `${season}: ${saved.length} days saved, ${waiting.length} to save${days.length < waiting.length ? `, ${days.length} of them now` : ""}`,
  );
  for (const entry of days) {
    left -= entry.runs.length;
    try {
      packDay(season, commit, entry);
      packed += 1;
    } catch (error) {
      failures.push(`${entry.day}: ${reason(error)}`);
      console.error(`${entry.day}: not saved, will be tried again: ${reason(error)}`);
    }
  }
}
console.log(`${packed} ${packed === 1 ? "day" : "days"} packed`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `packed=${packed}\n`);
if (failures.length > 0) process.exitCode = 1;
