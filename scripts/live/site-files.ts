// The files the job publishes for the site under data/live/site/ (see
// src/lib/season/site-files.ts), computed from what is on disk. pipeline.ts writes them
// after every run; `verify:live` checks the committed copies against them.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { flowDayProblems } from "../../src/lib/season/game-flow-store";
import {
  flowDayPath,
  isModelViewPath,
  SITE_MANIFEST_PATH,
  siteFileContent,
  siteFileContents,
  type SiteManifest,
} from "../../src/lib/season/site-files";
import { V4_MODEL_VERSION } from "../../src/lib/season/params-v4";
import { V5_MODEL_VERSION } from "../../src/lib/season/params-v5";
import { V2M_MODEL_VERSION } from "../../src/lib/season/params-v2m";
import { V2A_MODEL_VERSION } from "./v2a-shadow/range-v2a";
import type { LedgerRow } from "../../src/lib/season/types";

/** v4's shadow file (registration-v4.md, W2), under data/live. */
export const shadowPath = (seasonLabel: string) => `site/${seasonLabel}/shadow-v4.json`;
/** v5's shadow file (registration-v5.md, "Wiring as built"), under data/live. */
export const shadowV5Path = (seasonLabel: string) => `site/${seasonLabel}/shadow-v5.json`;
/** v2m's shadow file (registration-v2m.md, "Wiring as built"), under data/live. */
export const shadowV2mPath = (seasonLabel: string) => `site/${seasonLabel}/shadow-v2m.json`;
/** v2a's shadow file (registration-v2a.md, "Wiring as built"), under data/live. */
export const shadowV2aPath = (seasonLabel: string) => `site/${seasonLabel}/shadow-v2a.json`;
/** Whether a path under data/live is one of the shadow models' files. */
export const isShadowPath = (relative: string, seasonLabel: string) =>
  relative === shadowPath(seasonLabel) ||
  relative === shadowV5Path(seasonLabel) ||
  relative === shadowV2mPath(seasonLabel) ||
  relative === shadowV2aPath(seasonLabel);
/** The shadow models' versions: their rows never reach the files the site reads. */
const SHADOW_VERSIONS = new Set([V4_MODEL_VERSION, V5_MODEL_VERSION, V2M_MODEL_VERSION, V2A_MODEL_VERSION]);
/** Once v2m is published, only v4, v5 and v2a are shadows. */
const SHADOW_VERSIONS_ONCE_V2M_PUBLISHED = new Set([V4_MODEL_VERSION, V5_MODEL_VERSION, V2A_MODEL_VERSION]);

/** The model version the state on disk publishes, or null without a readable state. */
function publishedVersion(liveDirectory: string): string | null {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(liveDirectory, "state.json"), "utf-8")) as { modelVersion?: unknown };
    return typeof state.modelVersion === "string" ? state.modelVersion : null;
  } catch {
    return null;
  }
}

export const SITE_DIRECTORY_NAME = "site";

export function sha256(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function readLedgerRows(file: string): LedgerRow[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf-8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as LedgerRow);
}

/**
 * Every site file's path under data/live and its exact content: the day and month files
 * derived from the season's ledger, and the manifest hashing them together with the
 * state and games files the site also reads, the model views on disk (projections,
 * team injury lists, player files) and the stored flows that pass their check
 * (`listedFlowFiles`), which the job writes before calling this.
 */
export function expectedSiteFiles(liveDirectory: string, season: number, seasonLabel: string): Map<string, string> {
  // v4's, v5's, v2m's and v2a's shadow rows stay out of the files the site reads (registration-v4.md,
  // W2); the site sees each only through its shadow file. Once the published state names v2m
  // (from V2M_PUBLISH_ET_DATE, src/lib/season/published-model.ts), v2m is no longer a shadow:
  // its rows, all of them from its first seal, are in the day and month files like v2's and v1's.
  const hidden = publishedVersion(liveDirectory) === V2M_MODEL_VERSION ? SHADOW_VERSIONS_ONCE_V2M_PUBLISHED : SHADOW_VERSIONS;
  const ledger = readLedgerRows(path.join(liveDirectory, "ledger", `${seasonLabel}.jsonl`)).filter(
    (row) => row.type === "result" || !hidden.has(row.modelVersion ?? ""),
  );
  const files = siteFileContents(ledger, seasonLabel);
  const hashes: Record<string, string> = {};
  for (const relative of ["state.json", `games/${season}.json`]) {
    const file = path.join(liveDirectory, relative);
    if (fs.existsSync(file)) hashes[relative] = sha256(fs.readFileSync(file));
  }
  for (const [relative, content] of files) hashes[relative] = sha256(content);
  for (const [relative, content] of publishedSiteFiles(liveDirectory)) {
    if (isModelViewPath(relative, seasonLabel) || isShadowPath(relative, seasonLabel)) hashes[relative] = sha256(content);
  }
  for (const [relative, content] of listedFlowFiles(liveDirectory, seasonLabel).files) hashes[relative] = sha256(content);
  const manifest: SiteManifest = {
    version: 1,
    season,
    seasonLabel,
    ledgerRows: ledger.length,
    files: Object.fromEntries(Object.entries(hashes).sort(([a], [b]) => a.localeCompare(b))),
  };
  files.set(SITE_MANIFEST_PATH, siteFileContent(manifest));
  return files;
}

/**
 * The stored flows the manifest lists (data/live/flow/{seasonLabel}/{etDate}.json, how each
 * finished game's score moved), and those on disk it leaves out, with the reason. Only a file
 * that passes `flowDayProblems` is listed, and nothing here throws: a display-only file can
 * leave the site without a line, never a run without its push. The job and `verify:live` both
 * come through here, so they list the same files.
 */
export function listedFlowFiles(
  liveDirectory: string,
  seasonLabel: string,
): { files: Map<string, string>; left: Array<{ file: string; problem: string }> } {
  const files = new Map<string, string>();
  const left: Array<{ file: string; problem: string }> = [];
  const directory = path.dirname(path.join(liveDirectory, flowDayPath(seasonLabel, "day")));
  let names: string[] = [];
  try {
    names = fs.existsSync(directory) ? fs.readdirSync(directory).sort() : [];
  } catch (error) {
    left.push({ file: directory, problem: error instanceof Error ? error.message : String(error) });
  }
  for (const name of names) {
    const etDate = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(name)?.[1];
    try {
      if (!etDate) throw new Error("not an ET date's file");
      const content = fs.readFileSync(path.join(directory, name), "utf-8");
      const problems = flowDayProblems(JSON.parse(content), etDate);
      if (problems.length > 0) throw new Error(problems.slice(0, 3).join("; "));
      files.set(flowDayPath(seasonLabel, etDate), content);
    } catch (error) {
      left.push({ file: name, problem: error instanceof Error ? error.message : String(error) });
    }
  }
  return { files, left };
}

/** Site files on disk under data/live/site, by path under data/live. */
export function publishedSiteFiles(liveDirectory: string): Map<string, string> {
  const root = path.join(liveDirectory, SITE_DIRECTORY_NAME);
  const files = new Map<string, string>();
  if (!fs.existsSync(root)) return files;
  const walk = (directory: string) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.set(path.relative(liveDirectory, full).split(path.sep).join("/"), fs.readFileSync(full, "utf-8"));
    }
  };
  walk(root);
  return files;
}
