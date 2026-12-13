// The live constants of `live-2026.27-v2a` as a shadow model (docs/live/registration-v2a.md). The
// registered params-v2a.ts stays byte for byte as registered: it holds the version, the frozen
// banded table and `V2A_FIRST_ET_DATE` (moved forward only by a commit of the lead's). v2a's
// whole model, as the live job uses it, lives here.

import type { InjuryModel } from "@/lib/season/live-injury-v2a";
import { INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "@/lib/season/params";
import { V2A_STATUS_TABLE } from "@/lib/season/params-v2a";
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
