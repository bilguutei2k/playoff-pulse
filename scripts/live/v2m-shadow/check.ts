// The one check of v2m's shadow file (docs/live/registration-v2m.md, "Wiring as built").
// `verify:live` runs it on what is committed, and the job runs it inside v2m's guard on exactly
// the file and ledger it is about to write, so the verify step can never reject what the job
// just wrote (the lesson of PR #38): if it finds a problem, v2m writes nothing that run.

import * as fs from "node:fs";
import { V2M_FIRST_ET_DATE, V2M_LAST_ET_DATE, V2M_MODEL_VERSION, V2M_STAGE_B_GAMES } from "../../../src/lib/season/params-v2m";
import { V2M_STOP_ET_DATE } from "../../../src/lib/season/params-v2m-live";
import type { LedgerRow } from "../../../src/lib/season/types";
import { stageBSummary, V2M_WORDS } from "../../../src/lib/season/v2m-readout";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

/**
 * Problems with a v2m shadow file against the ledger it sits beside (every row, v2m's included):
 * its version and dates, and a record that counts no more games than v2m sealed, scored no more
 * than it sealed, and has a Brier score in [0, 1] exactly when it scored a game.
 */
export function shadowV2mFileProblems(shadow: unknown, ledgerRows: readonly LedgerRow[]): string[] {
  if (!isRecord(shadow)) return ["shadow-v2m.json is not an object"];
  const problems: string[] = [];
  if (shadow.version !== 1) problems.push("shadow-v2m.json is not version 1");
  if (shadow.modelVersion !== V2M_MODEL_VERSION) problems.push("shadow-v2m.json is not v2m's");
  if (shadow.firstEtDate !== V2M_FIRST_ET_DATE) {
    problems.push(`shadow-v2m.json's first ET date (${String(shadow.firstEtDate)}) is not V2M_FIRST_ET_DATE (${V2M_FIRST_ET_DATE})`);
  }
  if (shadow.stopEtDate !== V2M_STOP_ET_DATE) {
    problems.push(`shadow-v2m.json's stop date (${String(shadow.stopEtDate)}) is not V2M_STOP_ET_DATE (${String(V2M_STOP_ET_DATE)})`);
  }
  if (typeof shadow.slate !== "string" || shadow.slate < V2M_FIRST_ET_DATE) problems.push("shadow-v2m.json's slate is before v2m's first ET date");
  const sealed = new Set(ledgerRows.filter((row) => row.type === "seal" && row.modelVersion === V2M_MODEL_VERSION).map((row) => row.gameId));
  const record = shadow.record;
  if (!isRecord(record) || !["sealed", "scored", "pending", "missed"].every((key) => isCount(record[key]))) {
    problems.push("shadow-v2m.json has no record");
    return problems;
  }
  if (record.modelVersion !== V2M_MODEL_VERSION) problems.push("the v2m shadow record is not v2m's");
  if ((record.sealed as number) > sealed.size) problems.push(`the v2m shadow record counts ${String(record.sealed)} sealed games, more than v2m sealed (${sealed.size})`);
  if ((record.scored as number) > (record.sealed as number)) problems.push("the v2m shadow record scores more games than it sealed");
  const brier = record.brier;
  if ((record.scored as number) === 0 ? brier !== null : !(typeof brier === "number" && brier >= 0 && brier <= 1)) {
    problems.push("the v2m shadow record's Brier score must be in [0, 1] once a game is scored, and null before");
  }
  problems.push(...stageBProblems(shadow.stageB, ledgerRows));
  return problems;
}

/**
 * Stage B's part of the shadow file against the ledger it sits beside. Its counted games can only
 * have grown since it was written (rows are only appended), so a stored file counts no more than
 * the ledger does now; a reading, once formed, is frozen at its ledger prefix, so it must equal the
 * one recomputed from the ledger exactly, and there is none while the ledger has none.
 */
function stageBProblems(stageB: unknown, ledgerRows: readonly LedgerRow[]): string[] {
  if (!isRecord(stageB)) return ["shadow-v2m.json has no Stage B standing"];
  const problems: string[] = [];
  if (stageB.firstEtDate !== V2M_FIRST_ET_DATE || stageB.lastEtDate !== V2M_LAST_ET_DATE || stageB.registeredGames !== V2M_STAGE_B_GAMES) {
    problems.push("shadow-v2m.json's Stage B window or game count is not the registered one");
  }
  if (!["counted", "blocking", "abandoned"].every((key) => isCount(stageB[key]))) {
    problems.push("shadow-v2m.json's Stage B counts are malformed");
    return problems;
  }
  const now = stageBSummary(ledgerRows);
  if ((stageB.counted as number) > now.counted) {
    problems.push(`shadow-v2m.json's Stage B counts ${String(stageB.counted)} games, more than the ledger gives (${now.counted})`);
  }
  if ((stageB.reading === null) !== (stageB.completeBy === null)) {
    problems.push("shadow-v2m.json's Stage B has a reading exactly when its counted set is complete");
  }
  if (stageB.reading !== null) {
    if (!isRecord(stageB.reading) || !V2M_WORDS.includes(stageB.reading.word as (typeof V2M_WORDS)[number])) {
      problems.push("shadow-v2m.json's Stage B reading is malformed");
    } else if (JSON.stringify(stageB.reading) !== JSON.stringify(now.reading) || stageB.completeBy !== now.completeBy) {
      problems.push("shadow-v2m.json's Stage B reading is not the one the ledger gives");
    }
  }
  return problems;
}

/**
 * The same check on the v2m shadow file already on disk, for a run that writes no new one (v2m
 * failed, a dry run, or the write failed). That file goes to the push as it is, and
 * `verify:live` checks it against the run's ledger and today's constants, which may have
 * changed since it was written (the first date moved, the stop switch). Null when there is no
 * file. Never throws: a file that cannot be read or parsed is a problem.
 */
export function shadowV2mFileOnDiskProblems(file: string, ledgerRows: readonly LedgerRow[]): string[] | null {
  try {
    if (!fs.existsSync(file)) return null;
    return shadowV2mFileProblems(JSON.parse(fs.readFileSync(file, "utf-8")), ledgerRows);
  } catch (error) {
    return [`shadow-v2m.json could not be checked: ${error instanceof Error ? error.message : String(error)}`];
  }
}
