// The /record page's lines for the shadow model v2m (registration-v2m.md, "Wiring as built"). In
// testing, never the published forecast. Its own running numbers only: no comparison with any
// other version is drawn and no verdict word is used, because v2m's one registered reading
// (Stage B, 500 games) is formed once, later (docs/claims-ledger.md, "Expected-minutes model
// v2m"). Pure.

import type { ShadowV2mView } from "@/lib/live-data/published";
import { formatShortDay } from "@/lib/utils/dates";
import { SMALL_SAMPLE_GAMES, SMALL_SAMPLE_LABEL } from "@/lib/view/record";

export const SHADOW_V2M_HEADING = "In testing: model v2m (v2 with a new rule for expected minutes)";

/** Says what the numbers are not. Shown with every v2m number. */
export const SHADOW_V2M_NOT_A_READING =
  "Running numbers, not a reading. v2m's one registered reading is taken once, at 500 scored games; until then these numbers are not compared with any other version.";

export type ShadowV2mLines = {
  heading: string;
  lead: string;
  /** Null until a game is scored: the lead says so. */
  scored: {
    games: number;
    brier: string;
    logLoss: string;
    /** Below 500 scored games, the site's small-sample label; else null. */
    smallSample: string | null;
  } | null;
  notAReading: string;
};

const metric = (value: number | null) => (value === null ? "–" : value.toFixed(3));

/**
 * The section's text, or null when nothing should render: no shadow file. After the stop switch
 * is set, the lead names both dates.
 */
export function shadowV2mLines(view: ShadowV2mView | null): ShadowV2mLines | null {
  if (!view) return null;
  const since = formatShortDay(view.firstEtDate);
  const sealing =
    view.stopEtDate === null ? `Sealing since ${since}` : `Sealed from ${since} to ${formatShortDay(view.stopEtDate)}, then stopped`;
  const { record } = view;
  return {
    heading: SHADOW_V2M_HEADING,
    lead: record.scored === 0 ? `${sealing}; no scored games yet. Not the published forecast.` : `${sealing}. Not the published forecast.`,
    scored:
      record.scored === 0
        ? null
        : {
            games: record.scored,
            brier: metric(record.brier),
            logLoss: metric(record.logLoss),
            smallSample: record.scored < SMALL_SAMPLE_GAMES ? SMALL_SAMPLE_LABEL(record.scored) : null,
          },
    notAReading: SHADOW_V2M_NOT_A_READING,
  };
}
