// v2m in the live job (docs/live/registration-v2m.md, "Wiring as built"): the shadow model's
// seals beside v2, v1, v4 and v5, and its shadow file. The job calls `shadowV2m` last, after v5,
// inside its own guard: whatever happens here, v1's, v2's, v4's and v5's rows, the record,
// state.json, the projections and the other shadow files are already fixed. v2m is v2 with
// another rule for expected minutes, so it seals exactly as v2 does (v2's decisions, its seal
// rows and v1's number at the same instant, through `sealInjuryGames`), from its own replay with
// v2m's injury parameters and its own player book. It writes nothing itself: the job writes its
// shadow file (`site/{season}/shadow-v2m.json` under data/live) and its ledger rows. Nothing
// here says v2m is better or worse than any other model.

import { sealInjuryGames, type AvailabilitySource, type InjurySealDecision, type ReportInUse } from "../../../src/lib/season/live-injury-v2m";
import { decideMissed, decideReissues, decideSeals, sealedGameIds, summarizeRecord } from "../../../src/lib/season/live-state";
import { REFERENCE_MODEL_VERSION } from "../../../src/lib/season/params";
import { V2M_FIRST_ET_DATE, V2M_MODEL_VERSION } from "../../../src/lib/season/params-v2m";
import { inV2mRange, V2M_MODEL, V2M_STOP_ET_DATE } from "../../../src/lib/season/params-v2m-live";
import type { LedgerRow, MarketReference, RecordSummary, SealRow, SeasonGame } from "../../../src/lib/season/types";
import { stageBSummary, type StageBSummary } from "../../../src/lib/season/v2m-readout";

export const SHADOW_V2M_FILE = (seasonLabel: string) => `site/${seasonLabel}/shadow-v2m.json`;
export const SHADOW_V2M_LABEL = "In testing: model v2m (v2 with a new rule for expected minutes). Not the published forecast.";
/** The file's label once v2m is the published model (src/lib/season/published-model.ts). */
export const PUBLISHED_V2M_LABEL = "Model v2m (v2 with a new rule for expected minutes), the published forecast: its record and its Stage B standing.";

export const isV2mRow = (row: LedgerRow): boolean => row.type !== "result" && row.modelVersion === V2M_MODEL_VERSION;

export type ShadowV2mInput = {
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
  /** Whether v2m is the published model this run: only the file's label changes. */
  published?: boolean;
  /** Tests only: v2m's first ET date and stop switch (default: the constants). */
  firstEtDate?: string | null;
  stopEtDate?: string | null;
};

export type ShadowV2mFile = {
  version: 1;
  modelVersion: string;
  label: string;
  /** First ET date with v2m seals. */
  firstEtDate: string;
  /** The stop switch's last ET date, or null while v2m keeps sealing. */
  stopEtDate: string | null;
  slate: string;
  /** v2m's own record from its first seal (final seals, as v2's). Running numbers, not Stage B's reading. */
  record: RecordSummary;
  /**
   * Stage B's standing on the whole ledger (src/lib/season/v2m-readout.ts): how many games are
   * counted, and the one reading once its counted set is complete, frozen at the ledger prefix it
   * was formed on. No difference, interval or word before then.
   */
  stageB: StageBSummary;
};

export type ShadowV2mOutput = { seals: SealRow[]; missed: LedgerRow[]; shadow: ShadowV2mFile | null };

/**
 * v2m's seals and misses for this run, and its shadow file; nothing (no rows, no file) before
 * its first ET date, and no row for a game after the stop switch. The decisions are v2's own rules
 * (morning, reissued when the morning seal had no report and a report is in use, final), on
 * v2m's rows, limited to its range.
 */
export function shadowV2m(input: ShadowV2mInput): ShadowV2mOutput {
  const first = input.firstEtDate === undefined ? V2M_FIRST_ET_DATE : input.firstEtDate;
  const stop = input.stopEtDate === undefined ? V2M_STOP_ET_DATE : input.stopEtDate;
  if (!first || input.slate < first) return { seals: [], missed: [], shadow: null };
  const eligible = (decision: InjurySealDecision) => inV2mRange(decision.game.etDate, first, stop);
  const decisions: InjurySealDecision[] = [
    ...decideSeals(input.seasonGames, sealedGameIds(input.ledger, V2M_MODEL_VERSION, "morning"), input.nowIso, "morning").map(
      (decision) => ({ ...decision, kind: "morning" as const }),
    ),
    ...(input.report.point
      ? decideReissues(input.seasonGames, input.ledger, input.nowIso, V2M_MODEL_VERSION, input.slate).map((decision) => ({
          ...decision,
          kind: "reissued" as const,
        }))
      : []),
    ...decideSeals(input.seasonGames, sealedGameIds(input.ledger, V2M_MODEL_VERSION, "final"), input.nowIso, "final").map(
      (decision) => ({ ...decision, kind: "final" as const }),
    ),
  ].filter(eligible);
  const seals = sealInjuryGames(decisions, {
    history: input.history,
    seasonGames: input.seasonGames,
    model: V2M_MODEL,
    modelVersion: V2M_MODEL_VERSION,
    referenceModelVersion: REFERENCE_MODEL_VERSION,
    runId: input.runId,
    nowIso: input.nowIso,
    source: input.source,
    report: input.report,
    nameOf: input.nameOf,
    marketFor: input.marketFor,
  });
  const afterSeals = [...input.ledger, ...seals];
  // A game outside the range is never v2m's to seal, so never v2m's to miss.
  const missed = decideMissed(input.seasonGames, afterSeals, input.nowIso, V2M_MODEL_VERSION).filter((row) =>
    inV2mRange(row.etDate, first, stop),
  );
  // After the stop switch the file is still written, with its stop date, as v5's is: the record
  // stays on /record and says when v2m stopped.
  const all = [...afterSeals, ...missed];
  return {
    seals,
    missed,
    shadow: {
      version: 1,
      modelVersion: V2M_MODEL_VERSION,
      label: input.published ? PUBLISHED_V2M_LABEL : SHADOW_V2M_LABEL,
      firstEtDate: first,
      stopEtDate: stop,
      slate: input.slate,
      record: summarizeRecord(all, V2M_MODEL_VERSION, input.priorHomeWinRate, { finalSeals: true }),
      stageB: stageBSummary(all),
    },
  };
}
