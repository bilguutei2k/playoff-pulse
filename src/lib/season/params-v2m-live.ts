// The live constants of `live-2026.27-v2m` as a shadow model (docs/live/registration-v2m.md,
// "Wiring as built"). The registered params-v2m.ts stays byte for byte as registered: it holds
// the version, the rule and `V2M_FIRST_ET_DATE` (moved forward by a commit of the lead's if the
// merge slips). The stop switch and v2m's whole model, as the live job uses it, live here.

import type { InjuryModel } from "@/lib/season/live-injury-v2m";
import { INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "@/lib/season/params";
import { V2M_FIRST_ET_DATE, V2M_INJURY_PARAMS } from "@/lib/season/params-v2m";

/**
 * The stop switch: the last ET date with v2m seals, inclusive, or null while v2m keeps sealing.
 * Not Stage B's last date (`V2M_LAST_ET_DATE`, which only bounds the reading). Once v2m has
 * sealed, its rows sit in an append-only ledger, so reverting the code would make the checks
 * reject rows already written: setting this date is how v2m is stopped after its first seal.
 * No v2m seal, missed row, shadow file or player-page line after it; `verify-ledger` rejects a
 * v2m seal after it; the watchdog expects none after it. Never set it earlier than an ET date
 * v2m has already sealed. Change `V2M.stopEtDate` in scripts/live/watchdog-decision.mjs in the
 * same commit.
 */
export const V2M_STOP_ET_DATE: string | null = null;

/** Whether a game on `etDate` is inside v2m's sealing range. */
export function inV2mRange(
  etDate: string,
  first: string | null = V2M_FIRST_ET_DATE,
  stop: string | null = V2M_STOP_ET_DATE,
): boolean {
  return first !== null && etDate >= first && (stop === null || etDate <= stop);
}

/** v2m as the live job runs it: v2's model with v2m's injury parameters, nothing else changed. */
export const V2M_MODEL: InjuryModel = Object.freeze({
  params: LIVE_PARAMS,
  injury: V2M_INJURY_PARAMS,
  statusTable: INJURY_STATUS_TABLE,
  survival: INJURY_SURVIVAL,
});
