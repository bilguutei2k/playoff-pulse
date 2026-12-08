// The /record page's lines for the shadow model v2m (registration-v2m.md, "Wiring as built"). In
// testing, never the published forecast. Its own running numbers only: no comparison with any
// other version is drawn and no verdict word is used before v2m's one registered reading (Stage B,
// 500 games) is formed. Until then Stage B shows only how many games are counted; once formed, the
// reading is shown in its registered words with D, its interval and the registration's caveat
// (docs/claims-ledger.md, "Expected-minutes model v2m"). Pure.

import type { ShadowV2mView, StageBView } from "@/lib/live-data/published";
import { formatShortDay } from "@/lib/utils/dates";
import { SMALL_SAMPLE_GAMES, SMALL_SAMPLE_LABEL } from "@/lib/view/record";

export const SHADOW_V2M_HEADING = "In testing: model v2m (v2 with a new rule for expected minutes)";

/** Says what the numbers are not. Shown with every v2m number. */
export const SHADOW_V2M_NOT_A_READING =
  "Running numbers, not a reading. v2m's one registered reading is taken once, at 500 scored games; until then these numbers are not compared with any other version.";

/** Shown with v2m's own record once the reading is formed. */
export const SHADOW_V2M_OWN_RECORD =
  "v2m's own running record from its first seal. Its one registered reading, against v2, is below and is not recomputed.";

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
  /** Stage B: progress toward the one reading, then the reading. Null when the file carries no standing. */
  stageB: StageBLines | null;
};

/** The registration's sentence, shown with the reading every time (docs/claims-ledger.md). */
export const STAGE_B_CAVEAT =
  "The two models differ by too little for 500 games to separate them. The reading is a guard against a mistake, not a test of an improvement.";

export type StageBLines = {
  /** Before the reading: how many games are counted. */
  progress: string;
  /** Null before the reading: no word, difference or interval is shown until it is formed. */
  reading: {
    word: string;
    /** D and its interval, in words. */
    statistic: string;
    /** When counting closed at the season's end with fewer games. */
    shortSeason: string | null;
    caveat: string;
  } | null;
};

const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(4)}`;

/** Stage B's lines from the shadow file's standing (registration-v2m.md, "Stage B, the live reading"). Pure. */
export function stageBLines(stageB: StageBView): StageBLines {
  const progress = `Stage B: ${stageB.counted} of ${stageB.registeredGames} games counted toward v2m's one registered reading.`;
  if (!stageB.reading) return { progress, reading: null };
  const { reading } = stageB;
  return {
    progress,
    reading: {
      word: reading.word,
      statistic: `Over ${reading.games} games, D (v2m's mean Brier score minus v2's, on the same games, each on its own sealed forecast) is ${signed(reading.estimate)}, 95% interval ${signed(reading.lower)} to ${signed(reading.upper)}.`,
      shortSeason:
        stageB.completeBy === "season-end"
          ? `Counting closed at the end of the regular season with ${reading.games} games, fewer than ${stageB.registeredGames}.`
          : null,
      caveat: STAGE_B_CAVEAT,
    },
  };
}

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
    notAReading: view.stageB?.reading ? SHADOW_V2M_OWN_RECORD : SHADOW_V2M_NOT_A_READING,
    stageB: view.stageB ? stageBLines(view.stageB) : null,
  };
}
