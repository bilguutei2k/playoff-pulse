// Saving and checking GitHub's logs of the runs that sealed forecasts (docs/live/run-logs.md):
// the rules in scripts/live/run-logs.mjs on a real log and the ledger rows it belongs to, and
// scripts/live/save-run-logs.mjs, check-run-logs.mjs and publish-run-logs.sh end to end against
// a throwaway repository and a fake `gh`.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import type { LedgerRow, SealRow } from "@/lib/season/types";
import { REPO_ROOT, commitAll, git, liveScript, removeTempDirs, run, tempDir } from "./support/shell";
// @ts-expect-error -- plain JavaScript, run by node without a build step
import * as runLogs from "../scripts/live/run-logs.mjs";

afterAll(removeTempDirs);

const { PRINTED_ONLY_A_COUNT, checkSeal, dayOfBundle, daysToSave, emptyTally, logText, loggedSeals, parseLedger, readZip, sealingRuns, tallyRun, withinLimit } = runLogs;
const TIMEOUT = 60_000;

/** A zip as GitHub writes one: deflated, sizes in the directory at the end. */
function zipOf(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text, "utf8");
    const packed = zlib.deflateRawSync(body);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(Buffer.byteLength(name), 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(zlib.crc32(body), 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(body.length, 24);
    entry.writeUInt16LE(Buffer.byteLength(name), 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), packed);
    directory.push(entry, Buffer.from(name));
    offset += local.length + Buffer.byteLength(name) + packed.length;
  }
  const list = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, list, end]);
}

function seal(gameId: string, runId: string, issuedAt: string, tipUtc: string, extra: Partial<SealRow> = {}): SealRow {
  return {
    type: "seal",
    gameId,
    etDate: issuedAt.slice(0, 10),
    tipUtc,
    issuedAt,
    modelVersion: "live-2026.27-v2",
    paramsHash: "p",
    ratingsHash: "r",
    homeId: "2",
    awayId: "17",
    homeWinProbability: 0.6432,
    expectedMargin: 1,
    inputsIncomplete: false,
    missingGameIds: [],
    runId,
    market: null,
    sealKind: "final",
    ...extra,
  };
}

const lineFor = (row: SealRow, at = row.issuedAt, prefix = "") =>
  `${at.replace(/Z$/, "4567Z")} [live] ${prefix}${row.modelVersion} ${row.sealKind ?? "morning"} seal ${row.gameId} BKN@BOS: home ${(row.homeWinProbability * 100).toFixed(1)}% (v1 60.0%), absences BKN 0.0 / BOS 1.2 pts`;

describe("a real log against the ledger rows it belongs to", () => {
  const RUN = "41431980867";
  const zip = fs.readFileSync(path.join(REPO_ROOT, "tests/fixtures/run-logs", `${RUN}.zip`));
  const rows = parseLedger(fs.readFileSync(path.join(REPO_ROOT, "data/live/ledger/2026-27.jsonl"), "utf8")) as LedgerRow[];
  const seals = rows.filter((row): row is SealRow => row.type === "seal" && row.runId === RUN);
  const logged = loggedSeals(logText(zip));

  it("reads GitHub's archive and finds the thirty forecasts the run printed", () => {
    expect([...readZip(zip).keys()]).toEqual(["0_forecast.txt", "forecast/system.txt"]);
    expect(seals).toHaveLength(30);
    expect(logged).toHaveLength(30);
  });

  it("matches every one: same model, seal, game and number, before tip", () => {
    const tally = emptyTally();
    // GitHub's record of the run: finished 2026-11-02T11:00:35Z.
    expect(tallyRun(tally, seals, [{ logged, completedAt: "2026-11-02T11:00:35Z" }])).toEqual([]);
    expect(tally).toMatchObject({ seals: 30, matched: 30, finishedBeforeTip: 30, late: 0, differs: 0, notPrinted: 0 });
    expect(tally.closestMinutes).toBeGreaterThan(60);
  });

  it("notices a ledger that was changed afterwards", () => {
    const [first, ...rest] = seals;
    const tally = emptyTally();
    const notes = tallyRun(tally, [{ ...first, homeWinProbability: first.homeWinProbability + 0.01 }, ...rest], [{ logged, completedAt: null }]);
    expect(tally).toMatchObject({ matched: 29, differs: 1, finishedBeforeTip: 0 });
    expect(notes).toMatchObject([{ status: "differs", seal: { gameId: first.gameId } }]);
  });

  it("refuses a damaged archive, and something that is not one", () => {
    const damaged = Buffer.from(zip);
    damaged[200] ^= 0xff;
    expect(() => readZip(damaged)).toThrow();
    expect(() => readZip(Buffer.from('{"message":"Not Found"}'))).toThrow("not a zip file");
  });
});

describe("the line a run prints for each forecast", () => {
  const row = seal("401", "1", "2026-12-20T19:00:15.000Z", "2026-12-20T20:00Z");

  it("is the one scripts/live/pipeline.ts writes", () => {
    // If describeSeal changes, change SEAL_LINE in scripts/live/run-logs.mjs with it: logs already saved keep the old form.
    const pipeline = fs.readFileSync(liveScript("pipeline.ts"), "utf8");
    expect(pipeline).toContain('return `${row.modelVersion} ${row.sealKind ?? "morning"} seal ${row.gameId} ${away}@${home}: home ${percent(\n    row.homeWinProbability,\n  )}');
    expect(pipeline).toContain("return `${(value * 100).toFixed(1)}%`;");
    expect(pipeline).toContain("console.log(`[live] ${message}`);");
  });

  it.each(["", "shadow ", "shadow v5 ", "v2m ", "shadow v2m ", "shadow v2a "])('is read after "%s"', (prefix) => {
    expect(loggedSeals(lineFor(row, row.issuedAt, prefix))).toEqual([
      { at: "2026-12-20T19:00:15.0004567Z", modelVersion: "live-2026.27-v2", sealKind: "final", gameId: "401", home: "64.3" },
    ]);
  });

  it("is not read from a dry run, the job's summary or another step", () => {
    expect(loggedSeals(lineFor(row, row.issuedAt, "dry run, would write "))).toEqual([]);
    expect(loggedSeals(lineFor(row, row.issuedAt, "dry run, would write shadow "))).toEqual([]);
    expect(loggedSeals("2026-12-20T19:00:15.3950661Z [live] ledger: 1 sealed, 0 missed, 0 results")).toEqual([]);
    expect(loggedSeals(lineFor(row).replace("[live] ", ""))).toEqual([]);
  });

  it("tells a match from a late, different or missing forecast", () => {
    const logged = loggedSeals(lineFor(row));
    expect(checkSeal(row, logged, "2026-12-20T19:01:00Z")).toMatchObject({ status: "matched", finishedBeforeTip: true });
    expect(checkSeal(row, logged, "2026-12-20T20:01:00Z")).toMatchObject({ status: "matched", finishedBeforeTip: false });
    expect(checkSeal({ ...row, tipUtc: "2026-12-20T19:00Z" }, logged, null)).toMatchObject({ status: "late" });
    expect(checkSeal({ ...row, homeWinProbability: 0.6442 }, logged, null)).toMatchObject({ status: "differs" });
    for (const other of [{ gameId: "402" }, { modelVersion: "live-2026.27-v1" }, { sealKind: "morning" as const }]) {
      expect(checkSeal({ ...row, ...other }, logged, null)).toMatchObject({ status: "not-printed" });
    }
  });

  it("takes the attempt that printed it when a run was started again", () => {
    const tally = emptyTally();
    const attempts = [
      { logged: loggedSeals(lineFor(row)), completedAt: "2026-12-20T19:01:00Z" },
      { logged: [], completedAt: "2026-12-21T09:00:00Z" },
    ];
    expect(tallyRun(tally, [row], attempts)).toEqual([]);
    expect(tally).toMatchObject({ matched: 1, finishedBeforeTip: 1 });
  });
});

describe("which days are saved", () => {
  const rows = [
    seal("a", "1", "2026-12-01T11:00:00.000Z", "2026-12-02T00:00Z"),
    // One run across midnight belongs to the day it began on.
    seal("b", "2", "2026-12-01T23:59:58.000Z", "2026-12-02T00:30Z"),
    seal("c", "2", "2026-12-02T00:00:02.000Z", "2026-12-02T00:30Z"),
    { type: "result", gameId: "a", homeScore: 1, awayScore: 0, recordedAt: "2026-12-02T03:00:00.000Z" } as LedgerRow,
    seal("d", "3", "2026-12-03T11:00:00.000Z", "2026-12-04T00:00Z"),
  ];
  const at = (iso: string) => Date.parse(iso);
  const names = (days: Array<{ day: string; runs: Array<{ runId: string }> }>) => days.map((entry) => [entry.day, entry.runs.map((r) => r.runId)]);

  it("groups runs by the UTC day of their first seal", () => {
    expect(names(daysToSave(sealingRuns(rows), [], at("2026-12-10T00:00:00Z")))).toEqual([["2026-12-01", ["1", "2"]], ["2026-12-03", ["3"]]]);
  });

  it("waits until a day has been over for two hours, and never saves one twice", () => {
    expect(names(daysToSave(sealingRuns(rows), [], at("2026-12-04T01:59:00Z")))).toEqual([["2026-12-01", ["1", "2"]]]);
    expect(names(daysToSave(sealingRuns(rows), ["2026-12-01"], at("2026-12-04T02:00:00Z")))).toEqual([["2026-12-03", ["3"]]]);
  });

  it("stops at the limit, but always takes the first day", () => {
    const days = daysToSave(sealingRuns(rows), [], at("2026-12-10T00:00:00Z"));
    expect(names(withinLimit(days, 3))).toHaveLength(2);
    expect(names(withinLimit(days, 2))).toEqual([["2026-12-01", ["1", "2"]]]);
    expect(names(withinLimit(days, 1))).toEqual([["2026-12-01", ["1", "2"]]]);
  });

  it("knows its own files by name", () => {
    expect(dayOfBundle("548-run-logs-2026-12-01.tar.gz")).toBe("2026-12-01");
    expect(dayOfBundle("notes.txt")).toBeNull();
  });
});

// A fake `gh` for the runs' records and logs and the release. Answers come from $FAKE_DIR:
// runs/<id>.json (with "attempts": n), logs/<id>-<attempt>.zip, fail/<id> (the error to print
// for its log), assets.json (the release's files; no file, no release).
const FAKE_GH = `#!/usr/bin/env node
const fs = require("fs"); const { execFileSync } = require("child_process");
const args = process.argv.slice(2); const dir = process.env.FAKE_DIR;
fs.appendFileSync(dir + "/calls.log", JSON.stringify(args) + "\\n");
const die = (text) => { process.stderr.write(text + "\\n"); process.exit(1); };
const jq = args.indexOf("--jq") >= 0 ? args[args.indexOf("--jq") + 1] : null;
const emit = (json) => { process.stdout.write(jq ? execFileSync("jq", ["-r", jq], { input: JSON.stringify(json) }) : JSON.stringify(json)); process.exit(0); };
const assets = fs.existsSync(dir + "/assets.json") ? JSON.parse(fs.readFileSync(dir + "/assets.json", "utf8")) : null;
if (args[0] === "release") {
  if (args[1] === "view") { if (process.env.FAKE_RELEASE_ERROR) die(process.env.FAKE_RELEASE_ERROR); if (!assets) die("release not found"); emit({ tagName: args[2] }); }
  if (args[1] === "create") { fs.writeFileSync(dir + "/assets.json", "[]"); process.exit(0); }
  if (args[1] === "upload") process.exit(0);
  die("unhandled " + args.join(" "));
}
const route = args.filter((arg) => arg !== "--paginate")[1];
let match;
if (/\\/releases\\/tags\\//.test(route)) { if (process.env.FAKE_RELEASE_ERROR) die(process.env.FAKE_RELEASE_ERROR); if (!assets) die("gh: Not Found (HTTP 404)"); emit({ id: 77 }); }
if (/\\/releases\\/77\\/assets/.test(route)) emit(assets);
if ((match = /\\/actions\\/runs\\/(\\w+)\\/attempts\\/(\\d+)\\/logs$/.exec(route))) {
  if (fs.existsSync(dir + "/fail/" + match[1])) die(fs.readFileSync(dir + "/fail/" + match[1], "utf8"));
  process.stdout.write(fs.readFileSync(dir + "/logs/" + match[1] + "-" + match[2] + ".zip")); process.exit(0);
}
if ((match = /\\/actions\\/runs\\/(\\w+)(?:\\/attempts\\/(\\d+))?$/.exec(route))) {
  const file = dir + "/runs/" + match[1] + ".json"; if (!fs.existsSync(file)) die("gh: Not Found (HTTP 404)");
  emit(JSON.parse(fs.readFileSync(file, "utf8")));
}
die("unhandled " + args.join(" "));
`;

const record = (runId: string, completedAt: string, extra: object = {}) => ({
  id: Number(runId),
  run_attempt: 1,
  status: "completed",
  conclusion: "success",
  event: "workflow_dispatch",
  path: ".github/workflows/live-forecast.yml",
  head_sha: "a".repeat(40),
  created_at: completedAt,
  run_started_at: completedAt,
  updated_at: completedAt,
  // What GitHub's record also holds and the index must not copy.
  actor: { login: "someone" },
  head_commit: { author: { name: "Some One", email: "some.one@example.com" } },
  ...extra,
});

/** Three finished days (two runs, one, one) and one still going, in a repository and a fake GitHub. */
function world() {
  const dir = tempDir("pp-run-logs-");
  const fake = path.join(dir, "fake");
  for (const name of ["bin", "runs", "logs", "fail"]) fs.mkdirSync(path.join(fake, name), { recursive: true });
  fs.writeFileSync(path.join(fake, "bin", "gh"), FAKE_GH, { mode: 0o755 });
  fs.writeFileSync(path.join(fake, "calls.log"), "");
  const rows = [
    seal("901", "101", "2026-12-01T11:00:00.000Z", "2026-12-02T00:00Z", { sealKind: "morning" }),
    seal("901", "102", "2026-12-01T23:00:00.000Z", "2026-12-02T00:00Z", { homeWinProbability: 0.55 }),
    seal("902", "103", "2026-12-02T23:00:00.000Z", "2026-12-03T00:00Z"),
    seal("903", "104", "2026-12-03T23:00:00.000Z", "2026-12-04T00:00Z"),
    seal("904", "105", "2026-12-04T11:00:00.000Z", "2026-12-05T00:00Z"),
  ];
  for (const row of rows) {
    const done = row.issuedAt.replace("00:00.000Z", "02:00Z");
    fs.writeFileSync(path.join(fake, "runs", `${row.runId}.json`), JSON.stringify(record(row.runId, done)));
    fs.writeFileSync(path.join(fake, "logs", `${row.runId}-1.zip`), zipOf({ "0_forecast.txt": `${lineFor(row)}\n`, "forecast/system.txt": "x\n" }));
  }
  const repo = path.join(dir, "repo");
  fs.mkdirSync(repo);
  git(repo, ["init", "-q", "-b", "main"]);
  const ledger = rows.map((row) => JSON.stringify(row)).join("\n") + "\n";
  commitAll(repo, "data", { "data/live/ledger/2026-27.jsonl": ledger });
  const out = path.join(dir, "out");
  const env = { PATH: `${path.join(fake, "bin")}:${process.env.PATH ?? ""}`, FAKE_DIR: fake, GITHUB_REPOSITORY: "example/fixture" };
  return {
    fake,
    repo,
    out,
    ledger,
    save: (extra: Record<string, string> = {}) =>
      run("node", [liveScript("save-run-logs.mjs"), out], repo, {
        ...env,
        DATA_REF: "HEAD",
        NOW: "2026-12-04T13:41:00Z",
        GITHUB_OUTPUT: path.join(dir, "output"),
        ...extra,
      }),
    publish: (extra: Record<string, string> = {}) => run("bash", [liveScript("publish-run-logs.sh"), out], repo, { ...env, ...extra }),
    check: (ledgerFile = path.join(repo, "data/live/ledger/2026-27.jsonl"), folder = out) =>
      run("node", [liveScript("check-run-logs.mjs"), folder, "--ledger", ledgerFile], repo),
    packed: () => (fs.existsSync(path.join(out, "2026-27")) ? fs.readdirSync(path.join(out, "2026-27")).sort() : []),
    output: () => fs.readFileSync(path.join(dir, "output"), "utf8"),
    calls: () => fs.readFileSync(path.join(fake, "calls.log"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]),
    open: (day: string) => {
      const to = tempDir("pp-run-logs-open-");
      run("tar", ["-xzf", path.join(out, "2026-27", `548-run-logs-${day}.tar.gz`), "-C", to], to);
      const home = path.join(to, `548-run-logs-${day}`);
      return { home, files: fs.readdirSync(home).sort(), index: JSON.parse(fs.readFileSync(path.join(home, "index.json"), "utf8")) };
    },
  };
}

const bundles = (...days: string[]) => days.map((day) => `548-run-logs-${day}.tar.gz`);

describe("save-run-logs.mjs", () => {
  it("packs each finished day once, with GitHub's archives untouched and the times of its record", { timeout: TIMEOUT }, () => {
    const w = world();
    const result = w.save();
    expect(result.status, result.stderr).toBe(0);
    expect(w.packed()).toEqual(bundles("2026-12-01", "2026-12-02", "2026-12-03"));
    expect(w.output()).toBe("packed=3\n");
    const { home, files, index } = w.open("2026-12-01");
    expect(files).toEqual(["101.zip", "102.zip", "index.json"]);
    const original = fs.readFileSync(path.join(w.fake, "logs", "102-1.zip"));
    expect(fs.readFileSync(path.join(home, "102.zip")).equals(original)).toBe(true);
    expect(index).toMatchObject({ schema: 1, repository: "example/fixture", day: "2026-12-01", ledger: { file: "data/live/ledger/2026-27.jsonl" } });
    expect(index.runs[1]).toEqual({
      runId: "102",
      attempt: 1,
      workflow: ".github/workflows/live-forecast.yml",
      event: "workflow_dispatch",
      headSha: "a".repeat(40),
      createdAt: "2026-12-01T23:02:00Z",
      startedAt: "2026-12-01T23:02:00Z",
      completedAt: "2026-12-01T23:02:00Z",
      conclusion: "success",
      log: "102.zip",
      sha256: createHash("sha256").update(original).digest("hex"),
      forecastsPrinted: 1,
    });
    expect(JSON.stringify(index)).not.toMatch(/some\.?one/i);
  });

  it("makes two requests a run, so 350 runs stay inside GitHub's hourly limit", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    expect(w.calls().filter((call) => call.join(" ").includes("/actions/runs/"))).toHaveLength(8);
  });

  it("leaves out days the release has, but not one whose upload never finished", { timeout: TIMEOUT }, () => {
    const w = world();
    fs.writeFileSync(
      path.join(w.fake, "assets.json"),
      JSON.stringify([
        { name: "548-run-logs-2026-12-01.tar.gz", state: "uploaded" },
        { name: "548-run-logs-2026-12-02.tar.gz", state: "starter" },
        { name: "readme.txt", state: "uploaded" },
      ]),
    );
    expect(w.save().status).toBe(0);
    expect(w.packed()).toEqual(bundles("2026-12-02", "2026-12-03"));
  });

  it("stops when it cannot tell what is saved already", { timeout: TIMEOUT }, () => {
    const w = world();
    expect(w.save({ FAKE_RELEASE_ERROR: "gh: Server Error (HTTP 502)" }).status).not.toBe(0);
    expect(w.packed()).toEqual([]);
  });

  it("keeps going past a day it cannot get, and fails so that somebody looks", { timeout: TIMEOUT }, () => {
    const w = world();
    fs.writeFileSync(path.join(w.fake, "fail", "103"), "gh: Server Error (HTTP 502)");
    const result = w.save();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("2026-12-02: not saved, will be tried again: gh: Server Error (HTTP 502)");
    expect(w.packed()).toEqual(bundles("2026-12-01", "2026-12-03"));
    expect(w.output()).toBe("packed=2\n");
  });

  it("takes a missing log as deleted only when it is old enough to be", { timeout: TIMEOUT }, () => {
    const early = world();
    fs.writeFileSync(path.join(early.fake, "fail", "103"), "gh: Gone (HTTP 410)");
    expect(early.save().status).toBe(1);
    expect(early.packed()).toEqual(bundles("2026-12-01", "2026-12-03"));

    const late = world();
    fs.writeFileSync(path.join(late.fake, "fail", "103"), "gh: Gone (HTTP 410)");
    expect(late.save({ NOW: "2027-03-10T00:00:00Z" }).status).toBe(0);
    const { files, index } = late.open("2026-12-02");
    expect(files).toEqual(["index.json"]);
    expect(index.runs).toMatchObject([{ runId: "103", log: null, sha256: null, forecastsPrinted: null }]);
  });

  it("does not save an answer that is not a log, or a run that is still going", { timeout: TIMEOUT }, () => {
    const w = world();
    fs.writeFileSync(path.join(w.fake, "logs", "103-1.zip"), '{"message":"try again"}');
    fs.writeFileSync(path.join(w.fake, "runs", "104.json"), JSON.stringify(record("104", "2026-12-03T23:02:00Z", { status: "in_progress" })));
    const result = w.save();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("2026-12-02: not saved, will be tried again: not a zip file");
    expect(result.stderr).toContain("2026-12-03: not saved, will be tried again: run 104 has not finished (in_progress)");
    expect(w.packed()).toEqual(bundles("2026-12-01"));
  });

  it("keeps the log of every attempt of a run that was started again", { timeout: TIMEOUT }, () => {
    const w = world();
    fs.writeFileSync(path.join(w.fake, "runs", "103.json"), JSON.stringify(record("103", "2026-12-03T09:00:00Z", { run_attempt: 2 })));
    fs.writeFileSync(path.join(w.fake, "logs", "103-2.zip"), zipOf({ "0_forecast.txt": "2026-12-03T08:59:00.0000000Z [live] done\n" }));
    expect(w.save().status).toBe(0);
    const { files, index } = w.open("2026-12-02");
    expect(files).toEqual(["103-attempt-2.zip", "103.zip", "index.json"]);
    expect(index.runs.map((entry: { attempt: number; forecastsPrinted: number }) => [entry.attempt, entry.forecastsPrinted])).toEqual([[1, 1], [2, 0]]);
    expect(w.check().stdout).toContain("In their run's log with the same number, before tip: 4");
  });

  it("leaves the rest for the next run at the limit", { timeout: TIMEOUT }, () => {
    const w = world();
    const result = w.save({ MAX_RUNS: "2" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("2026-27: 0 days saved, 3 to save, 1 of them now");
    expect(w.packed()).toEqual(bundles("2026-12-01"));
  });

  it("tries the two newest finished days on a dry run, saved or not", { timeout: TIMEOUT }, () => {
    const w = world();
    fs.writeFileSync(path.join(w.fake, "assets.json"), JSON.stringify([{ name: "548-run-logs-2026-12-03.tar.gz", state: "uploaded" }]));
    expect(w.save({ DRY_RUN: "1" }).status).toBe(0);
    expect(w.packed()).toEqual(bundles("2026-12-02", "2026-12-03"));
  });
});

describe("check-run-logs.mjs", () => {
  it("says what the saved logs show, in words", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const result = w.check();
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout.trimEnd().split("\n")).toEqual([
      "Saved days: 3. Runs: 4. Sealed forecasts: 4.",
      "In their run's log with the same number, before tip: 4, the closest 60 minutes before",
      "  of those, whole run finished before tip by GitHub's record: 4",
      "Different from their log: 0",
      "Printed at or after tip: 0",
      "Not in their run's log: 0",
      "Sealed by runs that are not in this folder: 1",
    ]);
  });

  it("reads the ledger at a git ref and writes its report to the run's summary, as the daily job has it", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const summary = path.join(tempDir("pp-run-logs-summary-"), "summary.md");
    const result = run("node", [liveScript("check-run-logs.mjs"), w.out, "--ledger-ref", "HEAD"], w.repo, { GITHUB_STEP_SUMMARY: summary });
    expect(result.status, result.stderr).toBe(0);
    expect(fs.readFileSync(summary, "utf8")).toBe(`\`\`\`\n${result.stdout}\`\`\`\n`);
    expect(result.stdout).toContain("Sealed forecasts: 4.");
  });

  it("says how to call it, and that a folder has no saved logs", { timeout: TIMEOUT }, () => {
    const empty = tempDir("pp-run-logs-empty-");
    expect(run("node", [liveScript("check-run-logs.mjs")], empty)).toMatchObject({ status: 2 });
    expect(run("node", [liveScript("check-run-logs.mjs"), empty], empty).stderr).toContain("No 548-run-logs-*.tar.gz files");
  });

  it("fails on a forecast the log has differently, and names it", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const changed = path.join(tempDir("pp-run-logs-ledger-"), "ledger.jsonl");
    fs.writeFileSync(changed, w.ledger.replace('"homeWinProbability":0.55', '"homeWinProbability":0.65'));
    const result = w.check(changed);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("Different from their log: 1\n  2026-12-01 live-2026.27-v2 final seal, game 901, run 102");
  });

  it("fails when a run printed no line for a forecast, except opening day's first", { timeout: TIMEOUT }, () => {
    const w = world();
    fs.writeFileSync(path.join(w.fake, "logs", "104-1.zip"), zipOf({ "0_forecast.txt": "2026-12-03T23:00:01.0000000Z [live] ledger: 1 sealed\n" }));
    w.save();
    const result = w.check();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("Not in their run's log: 1\n  2026-12-03 live-2026.27-v2 final seal, game 903, run 104");
    expect([...PRINTED_ONLY_A_COUNT]).toEqual(["41303466616"]);
  });

  it("fails on a saved log that is not the one its index names", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const { home } = w.open("2026-12-02");
    fs.writeFileSync(path.join(home, "103.zip"), fs.readFileSync(path.join(w.fake, "logs", "104-1.zip")));
    run("tar", ["-czf", path.join(w.out, "2026-27", "548-run-logs-2026-12-02.tar.gz"), "548-run-logs-2026-12-02"], path.dirname(home));
    const result = w.check();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("DAMAGED: 548-run-logs-2026-12-02.tar.gz: the log of run 103 is not the one its index names");
  });
});

describe("publish-run-logs.sh", () => {
  const release = (calls: string[][], verb: string) => calls.filter((call) => call[0] === "release" && call[1] === verb);

  it("makes the season's release the first time, then only adds files", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const first = w.publish();
    expect(first.status, first.stderr).toBe(0);
    const [create] = release(w.calls(), "create");
    expect(create[2]).toBe("run-logs-2026-27");
    expect(create).toContain("--latest=false");
    expect(create[create.indexOf("--notes") + 1]).toContain("gh release download run-logs-2026-27");
    const [upload] = release(w.calls(), "upload");
    expect(upload.slice(3, 6).map((file) => path.basename(file))).toEqual(bundles("2026-12-01", "2026-12-02", "2026-12-03"));
    w.publish();
    expect(release(w.calls(), "create")).toHaveLength(1);
    // Never a replacement: gh refuses a name the release already has unless it is told to clobber.
    expect(w.calls().flat()).not.toContain("--clobber");
  });

  it("changes nothing on a dry run", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const result = w.publish({ DRY_RUN: "1" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Dry run: would add 3 file(s) to the release run-logs-2026-27:");
    expect(release(w.calls(), "create")).toEqual([]);
    expect(release(w.calls(), "upload")).toEqual([]);
  });

  it("does not make a release when it could not read one", { timeout: TIMEOUT }, () => {
    const w = world();
    w.save();
    const result = w.publish({ FAKE_RELEASE_ERROR: "HTTP 502: Server Error" });
    expect(result.status).toBe(1);
    expect(release(w.calls(), "create")).toEqual([]);
  });
});

describe("the workflow", () => {
  const workflow = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/save-run-logs.yml"), "utf8");

  it("signs before it publishes, and never publishes on a dry run", () => {
    const [pack, sign, publish, check] = ["save-run-logs.mjs \"$OUT\"", "uses: actions/attest@v4", "publish-run-logs.sh \"$OUT\"", "check-run-logs.mjs \"$OUT\""].map((text) => workflow.indexOf(text));
    expect(pack).toBeGreaterThan(0);
    expect(sign).toBeGreaterThan(pack);
    expect(publish).toBeGreaterThan(sign);
    expect(check).toBeGreaterThan(publish);
    expect(workflow).toContain("if: ${{ !cancelled() && env.DRY_RUN != '1' && steps.pack.outputs.packed > 0 }}");
    expect(workflow).toContain("(env.DRY_RUN == '1' || steps.sign.outcome == 'success')");
  });

  it("installs no packages while it can sign and write", () => {
    expect(workflow).not.toMatch(/\b(?:pnpm|npm|npx|corepack|yarn)\b/);
    for (const name of ["run-logs.mjs", "save-run-logs.mjs", "check-run-logs.mjs"]) {
      const imports = [...fs.readFileSync(liveScript(name), "utf8").matchAll(/from "([^"]+)"/g)].map((match) => match[1]);
      expect(imports.every((from) => from.startsWith("node:") || from === "./run-logs.mjs"), name).toBe(true);
    }
  });
});
