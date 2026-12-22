// README.md is public copy, so docs/claims-ledger.md gates it as it gates the site. These checks
// keep its numbers equal to the frozen results, its wording to the approved forms and its links
// alive, and run the script it offers beside the function that scores the record page.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import games from "../docs/live/evaluation-games.json";
import injury from "../docs/live/evaluation-injury.json";
import { summarizeRecord } from "@/lib/season/live-state";
import { LIVE_MODEL_VERSION, LIVE_SIMULATION_ITERATIONS, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_PUBLISH_ET_DATE } from "@/lib/season/params-v2m-publish";
import type { LedgerRow } from "@/lib/season/types";
import { SEALS_SENTENCE } from "@/lib/view/how-to-read";

const README = readFileSync("README.md", "utf8");
const LEDGER = readFileSync("docs/claims-ledger.md", "utf8").replace(/\s+/g, " ");
const SITE = "https://548-sable.vercel.app";

/** The table row of "How it tested" whose first cell starts with `test`, as its cells. */
function testRow(test: string): string[] {
  const line = README.split("\n").find((row) => row.startsWith(`| ${test}`));
  if (!line) throw new Error(`No row "${test}" in README.md`);
  return line.split("|").slice(1, -1).map((cell) => cell.replace(/\*\*/g, "").trim());
}

describe("README links", () => {
  const targets = [...README.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]);

  it("point at files that exist in this repository", () => {
    const files = targets.filter((target) => !/^https?:/.test(target)).map((target) => target.split("#")[0]);
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter((file) => !existsSync(file))).toEqual([]);
  });

  it("point at pages the site has", () => {
    const pages = targets.filter((target) => target.startsWith(SITE)).map((target) => target.slice(SITE.length).split("#")[0]);
    expect(pages).toContain("/record");
    expect(pages.filter((page) => !existsSync(path.join("src/app", page, "page.tsx")))).toEqual([]);
  });
});

describe("README numbers", () => {
  const four = (value: number) => value.toFixed(4);
  const count = (value: number) => value.toLocaleString("en-US");

  it("are the frozen test results", () => {
    const { kalman, elo, homeRate, seasons } = games.gameLevel.gateSeasons;
    expect([seasons[0], seasons.at(-1)]).toEqual([2016, 2022]);
    expect(testRow("Ratings alone, 2016 to 2022").slice(1)).toEqual([
      count(kalman.n),
      four(kalman.brier),
      `Elo with margin ${four(elo.brier)}, the usual home-win rate ${four(homeRate.brier)}`,
    ]);
    const { overall, market } = injury.reportedOnly;
    expect(testRow("With injuries, 2024-25 and 2025-26").slice(1)).toEqual([
      count(injury.games),
      four(overall.injury.brier),
      `the same ratings without injuries ${four(overall.plain.brier)}`,
    ]);
    expect(testRow("Those games with a stored market line").slice(1)).toEqual([
      count(market.games),
      four(market.injuryBrier),
      `the market ${four(market.marketBrier)}`,
    ]);
    expect(README).toContain(`${count(LIVE_SIMULATION_ITERATIONS)} simulations`);
  });
});

describe("README wording", () => {
  it("uses the approved sentence about sealing word for word", () => {
    expect(README).toContain(SEALS_SENTENCE);
  });

  it("puts v2m's check only in its registered words", () => {
    const words =
      "not worse than v2 on the development seasons within the registered margins; v2's half-life was fitted on these games and v2m has no fitted parameter";
    expect(LEDGER).toContain(words);
    expect(README).toContain(words);
  });
});

// The script is the first thing a doubtful reader will paste, so it has to give the record's own numbers.
describe("README script", () => {
  const code = README.match(/python3 -c '\n([\s\S]*?)'\n```/)?.[1];
  const hasPython = spawnSync("python3", ["--version"]).status === 0;

  it("scores the published model", () => {
    expect(V2M_PUBLISH_ET_DATE).not.toBeNull();
    expect(code).toContain(`r["modelVersion"] == "${V2M_MODEL_VERSION}"`);
  });

  it.skipIf(!hasPython).each([LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION])("prints the record page's numbers for %s", (version) => {
    const file = readFileSync("data/live/ledger/2026-27.jsonl", "utf8");
    const rows = file.trim().split("\n").map((line) => JSON.parse(line) as LedgerRow);
    const record = summarizeRecord(rows, version, 0.55);
    expect(record.scored).toBeGreaterThan(10);
    const run = spawnSync("python3", ["-I", "-c", code!.replace(V2M_MODEL_VERSION, version)], { input: file, encoding: "utf8" });
    expect(run.stderr).toBe("");
    expect(run.stdout.trim()).toBe(`${record.scored} games, Brier score ${Number(record.brier!.toFixed(3))}`);
  });
});
