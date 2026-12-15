// v2a in the live job (docs/live/registration-v2a.md, "Wiring as built"): the shadow model's seals
// beside v2, v1, v4, v5 and v2m, and its shadow file. The job calls `shadowV2a` last, after v2m,
// inside its own guard: whatever happens here, every other model's rows, the record, state.json,
// the projections and the other shadow files are already fixed. v2a is v2m with status weights
// banded by expected minutes, so it seals exactly as v2m does (v2's seal decisions, its seal rows
// and v1's number at the same instant, through `sealInjuryGames`), from its own replay with v2m's
// injury parameters and v2a's banded table. It writes nothing itself: the job writes its shadow
// file (`site/{season}/shadow-v2a.json` under data/live) and its ledger rows. Nothing here says
// v2a is better or worse than any other model.

import { sealInjuryGames, type AvailabilitySource, type InjurySealDecision, type ReportInUse } from "../../../src/lib/season/live-injury-v2a";
import { decideMissed, decideReissues, decideSeals, sealedGameIds, summarizeRecord } from "../../../src/lib/season/live-state";
import { REFERENCE_MODEL_VERSION } from "../../../src/lib/season/params";
import { V2A_FIRST_ET_DATE, V2A_MODEL_VERSION } from "../../../src/lib/season/params-v2a";
import { inV2aRange, V2A_MODEL, V2A_STOP_ET_DATE } from "../../../src/lib/season/params-v2a-live";
import type { LedgerRow, MarketReference, RecordSummary, SealKind, SealRow, SeasonGame } from "../../../src/lib/season/types";
import { stageBSummary, type StageBSummary } from "../../../src/lib/season/v2a-readout";

export const SHADOW_V2A_FILE = (seasonLabel: string) => `site/${seasonLabel}/shadow-v2a.json`;
export const SHADOW_V2A_LABEL =
  "In testing: model v2a (v2m with status weights banded by expected minutes). Not the published forecast.";

/** The models a v2a charge is compared with on the game page: whichever of them is published. By literal. */
export const V2A_COMPARED_VERSIONS = ["live-2026.27-v2", "live-2026.27-v2m"] as const;
/** The game page shows a player's v2a charge when it differs from the published one by at least this, in points. */
export const V2A_IN_TESTING_MIN_POINTS = 0.1;
/** Driver points are stored to three decimals; differences are compared with this much slack. */
const SLACK = 1e-9;

export const isV2aRow = (row: LedgerRow): boolean => row.type !== "result" && row.modelVersion === V2A_MODEL_VERSION;

export type ShadowV2aInput = {
  season: number;
  seasonLabel: string;
  slate: string;
  nowIso: string;
  runId: string;
  /** Every earlier season, chronological. */
  history: readonly SeasonGame[];
  seasonGames: readonly SeasonGame[];
  /** Every ledger row, every version's included. */
  ledger: readonly LedgerRow[];
  /** The report this run seals with (v2's). */
  report: ReportInUse;
  source: AvailabilitySource;
  nameOf: (athleteId: string) => string | undefined;
  marketFor: (gameId: string) => MarketReference | null;
  priorHomeWinRate: number;
  /** Tests only: v2a's first ET date and stop switch (default: the constants). */
  firstEtDate?: string | null;
  stopEtDate?: string | null;
};

/** One player's v2a charge on one v2a seal, kept because it differs from v2's or v2m's seal of the same run. */
export type V2aCharge = {
  athleteId: string;
  name: string;
  side: "home" | "away";
  status: string | null;
  /** v2a's charge, in points (the seal's driver points; 0 when v2a charges him nothing). */
  points: number;
};

/** A v2a seal's players whose charge differs, keyed to the run and kind of the seal it sits beside. */
export type V2aChargeSeal = { sealKind: SealKind; runId: string; players: V2aCharge[] };

export type ShadowV2aFile = {
  version: 1;
  modelVersion: string;
  label: string;
  /** First ET date with v2a seals. */
  firstEtDate: string;
  /** The stop switch's last ET date, or null while v2a keeps sealing. */
  stopEtDate: string | null;
  slate: string;
  /** v2a's own record from its first seal (final seals, as v2's). Running numbers, not Stage B's reading. */
  record: RecordSummary;
  /**
   * Stage B's standing on the whole ledger (src/lib/season/v2a-readout.ts), against v2m: how many
   * games are counted, and the one reading once its counted set is complete. No difference,
   * interval or word before then.
   */
  stageB: StageBSummary;
  /**
   * For the game page's "in testing" line: per game, each v2a seal with the players whose v2a
   * charge differs by at least 0.1 points from v2's or v2m's seal of the same kind in the same run.
   * Derived from the ledger alone (`inTestingCharges`); games with no such player are left out.
   */
  inTesting: Record<string, V2aChargeSeal[]>;
};

export type ShadowV2aOutput = { seals: SealRow[]; missed: LedgerRow[]; shadow: ShadowV2aFile | null };

const sides = ["home", "away"] as const;

/**
 * The game page's in-testing charges from the ledger: for every v2a seal, the v2 and v2m seals of
 * the same game, kind and run (the same report, the same instant), and the players on either side
 * whose v2a charge differs from either of theirs by at least `V2A_IN_TESTING_MIN_POINTS`. A
 * player missing from a seal's drivers is charged 0 there. Deterministic: ledger order.
 */
export function inTestingCharges(ledger: readonly LedgerRow[]): Record<string, V2aChargeSeal[]> {
  const compared = new Map<string, SealRow[]>();
  const key = (row: SealRow) => `${row.gameId}|${row.sealKind ?? ""}|${row.runId}`;
  for (const row of ledger) {
    if (row.type !== "seal" || !(V2A_COMPARED_VERSIONS as readonly string[]).includes(row.modelVersion)) continue;
    compared.set(key(row), [...(compared.get(key(row)) ?? []), row]);
  }
  const out: Record<string, V2aChargeSeal[]> = {};
  for (const row of ledger) {
    if (row.type !== "seal" || row.modelVersion !== V2A_MODEL_VERSION || !row.sealKind || !row.drivers) continue;
    const others = (compared.get(key(row)) ?? []).filter((other) => other.drivers);
    if (others.length === 0) continue;
    const players: V2aCharge[] = [];
    for (const side of sides) {
      const mine = new Map(row.drivers[side].map((driver) => [driver.athleteId, driver]));
      const ids = new Set(mine.keys());
      for (const other of others) for (const driver of other.drivers?.[side] ?? []) ids.add(driver.athleteId);
      for (const athleteId of ids) {
        const own = mine.get(athleteId);
        const points = own?.points ?? 0;
        const differs = others.some((other) => {
          const theirs = other.drivers?.[side].find((driver) => driver.athleteId === athleteId)?.points ?? 0;
          return Math.abs(points - theirs) >= V2A_IN_TESTING_MIN_POINTS - SLACK;
        });
        if (!differs) continue;
        const named = own ?? others.map((other) => other.drivers?.[side].find((driver) => driver.athleteId === athleteId)).find(Boolean);
        players.push({ athleteId, name: named?.name ?? athleteId, side, status: named?.status ?? null, points });
      }
    }
    if (players.length === 0) continue;
    (out[row.gameId] = out[row.gameId] ?? []).push({ sealKind: row.sealKind, runId: row.runId, players });
  }
  return out;
}

/**
 * v2a's seals and misses for this run, and its shadow file; nothing (no rows, no file) before
 * its first ET date, and no row for a game after the stop switch. The decisions are v2's own rules
 * (morning, reissued when the morning seal had no report and a report is in use, final), on
 * v2a's rows, limited to its range.
 */
export function shadowV2a(input: ShadowV2aInput): ShadowV2aOutput {
  const first = input.firstEtDate === undefined ? V2A_FIRST_ET_DATE : input.firstEtDate;
  const stop = input.stopEtDate === undefined ? V2A_STOP_ET_DATE : input.stopEtDate;
  if (!first || input.slate < first) return { seals: [], missed: [], shadow: null };
  const eligible = (decision: InjurySealDecision) => inV2aRange(decision.game.etDate, first, stop);
  const decisions: InjurySealDecision[] = [
    ...decideSeals(input.seasonGames, sealedGameIds(input.ledger, V2A_MODEL_VERSION, "morning"), input.nowIso, "morning").map(
      (decision) => ({ ...decision, kind: "morning" as const }),
    ),
    ...(input.report.point
      ? decideReissues(input.seasonGames, input.ledger, input.nowIso, V2A_MODEL_VERSION, input.slate).map((decision) => ({
          ...decision,
          kind: "reissued" as const,
        }))
      : []),
    ...decideSeals(input.seasonGames, sealedGameIds(input.ledger, V2A_MODEL_VERSION, "final"), input.nowIso, "final").map(
      (decision) => ({ ...decision, kind: "final" as const }),
    ),
  ].filter(eligible);
  const seals = sealInjuryGames(decisions, {
    history: input.history,
    seasonGames: input.seasonGames,
    model: V2A_MODEL,
    modelVersion: V2A_MODEL_VERSION,
    referenceModelVersion: REFERENCE_MODEL_VERSION,
    runId: input.runId,
    nowIso: input.nowIso,
    source: input.source,
    report: input.report,
    nameOf: input.nameOf,
    marketFor: input.marketFor,
  });
  const afterSeals = [...input.ledger, ...seals];
  // A game outside the range is never v2a's to seal, so never v2a's to miss.
  const missed = decideMissed(input.seasonGames, afterSeals, input.nowIso, V2A_MODEL_VERSION).filter((row) =>
    inV2aRange(row.etDate, first, stop),
  );
  // After the stop switch the file is still written, with its stop date, as v2m's is.
  const all = [...afterSeals, ...missed];
  return {
    seals,
    missed,
    shadow: {
      version: 1,
      modelVersion: V2A_MODEL_VERSION,
      label: SHADOW_V2A_LABEL,
      firstEtDate: first,
      stopEtDate: stop,
      slate: input.slate,
      record: summarizeRecord(all, V2A_MODEL_VERSION, input.priorHomeWinRate, { finalSeals: true }),
      stageB: stageBSummary(all),
      inTesting: inTestingCharges(all),
    },
  };
}
