// The live constants of `live-2026.27-v2a` as a shadow model (docs/live/registration-v2a.md). The
// registered params-v2a.ts stays byte for byte as registered: it holds the version, the frozen
// banded table and `V2A_FIRST_ET_DATE` (moved forward only by a commit of the lead's). The stop
// switch and v2a's whole model, as the live job uses it, live here.

import type { InjuryModel } from "@/lib/season/live-injury-v2a";
import { INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "@/lib/season/params";
import { V2A_FIRST_ET_DATE, V2A_STATUS_TABLE } from "@/lib/season/params-v2a";
import { V2M_INJURY_PARAMS } from "@/lib/season/params-v2m";

/**
 * v2a as the live job runs it: v2m's model (v2's ratings parameters, v2m's injury parameters, the
 * survival table) with v2a's banded status table. `statusTable` stays v2m's: it is the weight an
 * unexpected listing falls back to, and nothing else reads it while `statusBands` is set.
 */
export const V2A_MODEL: InjuryModel = Object.freeze({
  params: LIVE_PARAMS,
  injury: V2M_INJURY_PARAMS,
  statusTable: INJURY_STATUS_TABLE,
  survival: INJURY_SURVIVAL,
  statusBands: V2A_STATUS_TABLE,
});

/**
 * The stop switch: the last ET date with v2a seals, inclusive, or null while v2a keeps sealing.
 * Not Stage B's last date (`V2A_LAST_ET_DATE`, which only bounds the reading). Once v2a has
 * sealed, its rows sit in an append-only ledger, so reverting the code would make the checks
 * reject rows already written: setting this date is how v2a is stopped after its first seal.
 * No v2a seal, missed row, shadow-file entry or game-page line after it; `verify-ledger` rejects
 * a v2a seal after it; the watchdog expects none after it. Never set it earlier than an ET date
 * v2a has already sealed. Change `V2A.stopEtDate` in scripts/live/watchdog-decision.mjs in the
 * same commit.
 */
export const V2A_STOP_ET_DATE: string | null = null;

/** Whether a game on `etDate` is inside v2a's sealing range. */
export function inV2aRange(
  etDate: string,
  first: string | null = V2A_FIRST_ET_DATE,
  stop: string | null = V2A_STOP_ET_DATE,
): boolean {
  return first !== null && etDate >= first && (stop === null || etDate <= stop);
}
