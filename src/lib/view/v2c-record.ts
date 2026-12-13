// The /record page's lines for candidate v2c (docs/live/registration-v2c.md), computed from v2's
// sealed ledger rows: v2c writes no seal. In testing, never the published forecast, and never
// compared as better or worse (docs/claims-ledger.md, "Calibrated v2, v2c"). Before the one reading
// the numbers are running numbers and say so; the page never shows the reading's word. Pure.

import { V2C_FIRST_ET_DATE, V2C_READING_GAMES } from "@/lib/season/params-v2c";
import type { LedgerRow } from "@/lib/season/types";
import { v2cRunning, v2cStanding } from "@/lib/season/v2c-readout";
import { formatShortDay } from "@/lib/utils/dates";
import { SMALL_SAMPLE_GAMES, SMALL_SAMPLE_LABEL } from "@/lib/view/record";

export const V2C_HEADING = "In testing: v2c (v2's forecast, moved toward 50%)";

export const V2C_WHAT =
  "v2c is v2's own forecast for each game, moved part of the way toward 50%, because v2's game forecasts have been mildly overconfident. It writes no seal of its own: it is computed from v2's sealed forecasts and changes no published number.";

export type V2cLines = {
  heading: string;
  lead: string;
  what: string;
  /** Null before the first counted game is final: the lead says so. */
  scored: {
    games: number;
    progress: string;
    /** Below 500 counted games, the site's small-sample label; else null. */
    smallSample: string | null;
    /** Always shown with the numbers. */
    status: string;
    /** v2c and v2 on the same counted games, in that fixed order. */
    rows: Array<{ label: string; brier: string; logLoss: string }>;
  } | null;
};

const metric = (value: number) => value.toFixed(3);

export function v2cRecordLines(ledger: readonly LedgerRow[], firstEtDate: string = V2C_FIRST_ET_DATE): V2cLines {
  const since = formatShortDay(firstEtDate);
  // Frozen at the reading's prefix of the ledger once the counted set is complete, running before.
  const { count } = v2cStanding(ledger, { firstEtDate });
  const running = v2cRunning(count.games);
  if (!running) {
    return {
      heading: V2C_HEADING,
      lead: `Counting games from ${since}; none is final yet. Not the published forecast.`,
      what: V2C_WHAT,
      scored: null,
    };
  }
  return {
    heading: V2C_HEADING,
    lead: `Counting games from ${since}. Not the published forecast.`,
    what: V2C_WHAT,
    scored: {
      games: running.games,
      progress: `${running.games} of ${V2C_READING_GAMES} games toward its one registered reading`,
      smallSample: running.games < SMALL_SAMPLE_GAMES ? SMALL_SAMPLE_LABEL(running.games) : null,
      status: count.complete
        ? count.completeBy === "games"
          ? `All ${V2C_READING_GAMES} counted games are final. The registered reading is reported with the registration, not on this page.`
          : `Counting has closed with ${running.games} games. The registered reading is reported with the registration, not on this page.`
        : "Running numbers, not a reading.",
      rows: [
        { label: "v2c", brier: metric(running.v2c.brier), logLoss: metric(running.v2c.logLoss) },
        { label: "v2", brier: metric(running.v2.brier), logLoss: metric(running.v2.logLoss) },
      ],
    },
  };
}
