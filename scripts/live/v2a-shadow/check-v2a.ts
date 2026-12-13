// The one check of v2a's shadow file (docs/live/registration-v2a.md, "Wiring as built").
// `verify:live` runs it on what is committed, and the job runs it inside v2a's guard on exactly
// the file and ledger it is about to write, so the verify step can never reject what the job
// just wrote (the lesson of PR #38): if it finds a problem, v2a writes nothing that run.

import * as fs from "node:fs";
import { V2A_FIRST_ET_DATE, V2A_LAST_ET_DATE, V2A_MODEL_VERSION, V2A_STAGE_B_GAMES } from "../../../src/lib/season/params-v2a";
import { V2A_STOP_ET_DATE } from "../../../src/lib/season/params-v2a-live";
import type { LedgerRow } from "../../../src/lib/season/types";
import { stageBSummary, V2A_WORDS } from "../../../src/lib/season/v2a-readout";
import { inTestingCharges } from "./live-v2a";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

/**
 * Problems with a v2a shadow file against the ledger it sits beside (every row, v2a's included):
 * its version and dates, and a record that counts no more games than v2a sealed, scored no more
 * than it sealed, and has a Brier score in [0, 1] exactly when it scored a game; and in-testing
 * charges that are each exactly the ones the ledger gives for that seal.
 */
export function shadowV2aFileProblems(shadow: unknown, ledgerRows: readonly LedgerRow[]): string[] {
  if (!isRecord(shadow)) return ["shadow-v2a.json is not an object"];
  const problems: string[] = [];
  if (shadow.version !== 1) problems.push("shadow-v2a.json is not version 1");
  if (shadow.modelVersion !== V2A_MODEL_VERSION) problems.push("shadow-v2a.json is not v2a's");
  if (shadow.firstEtDate !== V2A_FIRST_ET_DATE) {
    problems.push(`shadow-v2a.json's first ET date (${String(shadow.firstEtDate)}) is not V2A_FIRST_ET_DATE (${V2A_FIRST_ET_DATE})`);
  }
  if (shadow.stopEtDate !== V2A_STOP_ET_DATE) {
    problems.push(`shadow-v2a.json's stop date (${String(shadow.stopEtDate)}) is not V2A_STOP_ET_DATE (${String(V2A_STOP_ET_DATE)})`);
  }
  if (typeof shadow.slate !== "string" || shadow.slate < V2A_FIRST_ET_DATE) problems.push("shadow-v2a.json's slate is before v2a's first ET date");
  const sealed = new Set(ledgerRows.filter((row) => row.type === "seal" && row.modelVersion === V2A_MODEL_VERSION).map((row) => row.gameId));
  const record = shadow.record;
  if (!isRecord(record) || !["sealed", "scored", "pending", "missed"].every((key) => isCount(record[key]))) {
    problems.push("shadow-v2a.json has no record");
    return problems;
  }
  if (record.modelVersion !== V2A_MODEL_VERSION) problems.push("the v2a shadow record is not v2a's");
  if ((record.sealed as number) > sealed.size) problems.push(`the v2a shadow record counts ${String(record.sealed)} sealed games, more than v2a sealed (${sealed.size})`);
  if ((record.scored as number) > (record.sealed as number)) problems.push("the v2a shadow record scores more games than it sealed");
  const brier = record.brier;
  if ((record.scored as number) === 0 ? brier !== null : !(typeof brier === "number" && brier >= 0 && brier <= 1)) {
    problems.push("the v2a shadow record's Brier score must be in [0, 1] once a game is scored, and null before");
  }
  problems.push(...stageBProblems(shadow.stageB, ledgerRows));
  problems.push(...inTestingProblems(shadow.inTesting, ledgerRows));
  return problems;
}

/**
 * The game page's in-testing charges against the ledger. Rows are only appended, and a charge
 * compares seals of one run, so every stored entry must equal the one recomputed from the ledger
 * now (`inTestingCharges`) for the same game, kind and run. A later run's entries may be missing
 * from a file kept from an earlier run; nothing may be stored that the ledger does not give.
 */
function inTestingProblems(inTesting: unknown, ledgerRows: readonly LedgerRow[]): string[] {
  if (!isRecord(inTesting)) return ["shadow-v2a.json has no in-testing charges"];
  const now = inTestingCharges(ledgerRows);
  const problems: string[] = [];
  for (const [gameId, seals] of Object.entries(inTesting)) {
    if (!Array.isArray(seals)) {
      problems.push(`shadow-v2a.json's in-testing charges for ${gameId} are malformed`);
      continue;
    }
    for (const stored of seals as unknown[]) {
      const match = isRecord(stored) ? now[gameId]?.find((seal) => seal.sealKind === stored.sealKind && seal.runId === stored.runId) : undefined;
      if (!match || JSON.stringify(match) !== JSON.stringify(stored)) {
        if (problems.length < 20) problems.push(`shadow-v2a.json's in-testing charges for ${gameId} are not the ones the ledger gives`);
      }
    }
  }
  return problems;
}

/**
 * Stage B's part of the shadow file against the ledger it sits beside. Its counted games can only
 * have grown since it was written (rows are only appended), so a stored file counts no more than
 * the ledger does now; a reading, once formed, is frozen at its ledger prefix, so it must equal the
 * one recomputed from the ledger exactly, and there is none while the ledger has none.
 */
function stageBProblems(stageB: unknown, ledgerRows: readonly LedgerRow[]): string[] {
  if (!isRecord(stageB)) return ["shadow-v2a.json has no Stage B standing"];
  const problems: string[] = [];
  if (stageB.firstEtDate !== V2A_FIRST_ET_DATE || stageB.lastEtDate !== V2A_LAST_ET_DATE || stageB.registeredGames !== V2A_STAGE_B_GAMES) {
    problems.push("shadow-v2a.json's Stage B window or game count is not the registered one");
  }
  if (!["counted", "blocking", "abandoned"].every((key) => isCount(stageB[key]))) {
    problems.push("shadow-v2a.json's Stage B counts are malformed");
    return problems;
  }
  const now = stageBSummary(ledgerRows);
  if ((stageB.counted as number) > now.counted) {
    problems.push(`shadow-v2a.json's Stage B counts ${String(stageB.counted)} games, more than the ledger gives (${now.counted})`);
  }
  if ((stageB.reading === null) !== (stageB.completeBy === null)) {
    problems.push("shadow-v2a.json's Stage B has a reading exactly when its counted set is complete");
  }
  if (stageB.reading !== null) {
    if (!isRecord(stageB.reading) || !V2A_WORDS.includes(stageB.reading.word as (typeof V2A_WORDS)[number])) {
      problems.push("shadow-v2a.json's Stage B reading is malformed");
    } else if (JSON.stringify(stageB.reading) !== JSON.stringify(now.reading) || stageB.completeBy !== now.completeBy) {
      problems.push("shadow-v2a.json's Stage B reading is not the one the ledger gives");
    }
  }
  return problems;
}

/**
 * The same check on the v2a shadow file already on disk, for a run that writes no new one (v2a
 * failed, a dry run, or the write failed). That file goes to the push as it is, and
 * `verify:live` checks it against the run's ledger and today's constants, which may have
 * changed since it was written (the first date moved, the stop switch). Null when there is no
 * file. Never throws: a file that cannot be read or parsed is a problem.
 */
export function shadowV2aFileOnDiskProblems(file: string, ledgerRows: readonly LedgerRow[]): string[] | null {
  try {
    if (!fs.existsSync(file)) return null;
    return shadowV2aFileProblems(JSON.parse(fs.readFileSync(file, "utf-8")), ledgerRows);
  } catch (error) {
    return [`shadow-v2a.json could not be checked: ${error instanceof Error ? error.message : String(error)}`];
  }
}
