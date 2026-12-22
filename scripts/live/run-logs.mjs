// GitHub's own logs of the runs that sealed forecasts: reading them, grouping the runs by
// day, and matching what a log printed to the ledger. No packages and no input or output,
// so the daily job (save-run-logs.mjs), the checker anyone can run (check-run-logs.mjs) and
// the tests all use the same rules. What the logs do and do not show is in
// docs/live/run-logs.md.
import zlib from "node:zlib";

export const REPOSITORY = "bilguutei2k/playoff-pulse";
/** How long after a UTC day ends its runs are taken as finished and pushed. */
export const DAY_SETTLE_MS = 2 * 3_600_000;
/** GitHub deletes logs and run records after 90 days; before this age, a missing one is a failure to retry. */
export const GONE_AFTER_MS = 89 * 86_400_000;

const bundleDay = /^548-run-logs-(\d{4}-\d\d-\d\d)\.tar\.gz$/;
export const bundleName = (day) => `548-run-logs-${day}`;
export const releaseTag = (season) => `run-logs-${season}`;
/** The day a release file covers, or null for a file that is not a day's logs. */
export const dayOfBundle = (file) => bundleDay.exec(file)?.[1] ?? null;

/** The files in a zip, by name. GitHub's log archives are ordinary deflate; anything else is refused. */
export function readZip(bytes) {
  let end = bytes.length - 22;
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("not a zip file");
  const files = new Map();
  let at = bytes.readUInt32LE(end + 16);
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left -= 1) {
    if (bytes.readUInt32LE(at) !== 0x02014b50) throw new Error("the zip's list of files is damaged");
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 24);
    const nameEnd = at + 46 + bytes.readUInt16LE(at + 28);
    const name = bytes.toString("utf8", at + 46, nameEnd);
    const local = bytes.readUInt32LE(at + 42);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const packed = bytes.subarray(start, start + bytes.readUInt32LE(at + 20));
    if (method !== 0 && method !== 8) throw new Error(`${name}: unknown compression ${method}`);
    const content = method === 0 ? packed : zlib.inflateRawSync(packed, { maxOutputLength: Math.max(1, size) });
    if (content.length !== size || zlib.crc32(content) !== bytes.readUInt32LE(at + 16)) throw new Error(`${name}: damaged`);
    files.set(name, content);
    at = nameEnd + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return files;
}

/** The text of a run's log: the job's own file ("0_forecast.txt"), which holds every step in order. */
export function logText(zipBytes) {
  const files = readZip(zipBytes);
  const jobs = [...files.keys()].filter((name) => /^\d+_[^/]+\.txt$/.test(name)).sort();
  if (jobs.length === 0) throw new Error("no job log in the archive");
  return jobs.map((name) => files.get(name).toString("utf8")).join("\n");
}

// The line scripts/live/pipeline.ts prints for each forecast it seals (describeSeal), with the
// time GitHub's runner put in front of it. A dry run's "dry run, would write" lines never match.
const SEAL_LINE =
  /^\ufeff?(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z) \[live\] (?:[a-z0-9 ]+ )?(live-\S+) (morning|reissued|final) seal (\d+) \S+: home (\d+\.\d)%/;

/** Every sealed forecast a log prints: when, which model, which seal, which game, and the home chance as printed. */
export function loggedSeals(text) {
  const seals = [];
  for (const line of text.split(/\r?\n/)) {
    const match = SEAL_LINE.exec(line);
    if (match) seals.push({ at: match[1], modelVersion: match[2], sealKind: match[3], gameId: match[4], home: match[5] });
  }
  return seals;
}

/** The ledger's rows, from its JSON lines. */
export const parseLedger = (text) => text.split("\n").filter((line) => line.trim() !== "").map((line) => JSON.parse(line));

/** The runs that sealed something, in ledger order: each with its seals and the UTC day of its first one. */
export function sealingRuns(rows) {
  const runs = new Map();
  for (const row of rows) {
    if (row.type !== "seal") continue;
    const run = runs.get(row.runId) ?? { runId: row.runId, day: null, seals: [] };
    run.seals.push(row);
    const day = row.issuedAt.slice(0, 10);
    if (run.day === null || day < run.day) run.day = day;
    runs.set(row.runId, run);
  }
  return [...runs.values()];
}

/** The days still to save, oldest first: over for two hours, with a run that sealed something, and not saved yet. */
export function daysToSave(runs, savedDays, now) {
  const saved = new Set(savedDays);
  const days = new Map();
  for (const run of runs) {
    if (saved.has(run.day) || Date.parse(`${run.day}T00:00:00Z`) + 86_400_000 + DAY_SETTLE_MS > now) continue;
    days.set(run.day, [...(days.get(run.day) ?? []), run]);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, dayRuns]) => ({ day, runs: dayRuns }));
}

/**
 * The first days that fit in `maxRuns` runs. Always at least one, so a day larger than the
 * limit cannot block the ones after it for good.
 */
export function withinLimit(days, maxRuns) {
  const taken = [];
  let runs = 0;
  for (const entry of days) {
    if (taken.length > 0 && runs + entry.runs.length > maxRuns) break;
    taken.push(entry);
    runs += entry.runs.length;
  }
  return taken;
}

/**
 * One sealed forecast against its run's log:
 *   matched      printed with the same model, seal, game and home chance, before tip
 *   late         printed with the same numbers, but at or after tip
 *   differs      printed with another home chance
 *   not-printed  the log has no line for it
 * `finishedBeforeTip` says whether GitHub recorded the whole run as finished before tip.
 */
export function checkSeal(seal, logged, completedAt) {
  const tip = Date.parse(seal.tipUtc);
  const finishedBeforeTip = completedAt ? Date.parse(completedAt) < tip : false;
  const kind = seal.sealKind ?? "morning";
  const lines = logged.filter((line) => line.gameId === seal.gameId && line.modelVersion === seal.modelVersion && line.sealKind === kind);
  if (lines.length === 0) return { status: "not-printed", minutesBeforeTip: null, finishedBeforeTip };
  // The same expression describeSeal prints, so an equal forecast gives an equal string.
  const line = lines.find((entry) => entry.home === (seal.homeWinProbability * 100).toFixed(1));
  if (!line) return { status: "differs", minutesBeforeTip: null, finishedBeforeTip };
  const minutesBeforeTip = (tip - Date.parse(line.at)) / 60_000;
  return { status: minutesBeforeTip > 0 ? "matched" : "late", minutesBeforeTip, finishedBeforeTip };
}

/**
 * Opening day's first run printed how many forecasts it sealed, not the four numbers. Its log
 * shows the commit that holds them, 1123b54, being pushed at 11:48 UTC on 2026-11-01, before
 * any game (docs/live/run-logs.md). Every later run prints each forecast.
 */
export const PRINTED_ONLY_A_COUNT = new Set(["41303466616"]);

export const emptyTally = () => ({ seals: 0, matched: 0, finishedBeforeTip: 0, late: 0, differs: 0, notPrinted: 0, closestMinutes: null });

const BEST = ["matched", "late", "differs", "not-printed"];

/**
 * Adds one run's seals to a tally and returns those that are not a plain match, for the report.
 * `attempts` is the run's saved logs, normally one: `{ logged, completedAt }` each.
 */
export function tallyRun(tally, seals, attempts) {
  const notes = [];
  for (const seal of seals) {
    const [check] = attempts
      .map(({ logged, completedAt }) => checkSeal(seal, logged, completedAt))
      .sort((a, b) => BEST.indexOf(a.status) - BEST.indexOf(b.status));
    tally.seals += 1;
    if (check.status === "matched") {
      tally.matched += 1;
      if (check.finishedBeforeTip) tally.finishedBeforeTip += 1;
      if (tally.closestMinutes === null || check.minutesBeforeTip < tally.closestMinutes) tally.closestMinutes = check.minutesBeforeTip;
      continue;
    }
    if (check.status === "late") tally.late += 1;
    else if (check.status === "differs") tally.differs += 1;
    else tally.notPrinted += 1;
    notes.push({ status: check.status, seal });
  }
  return notes;
}
