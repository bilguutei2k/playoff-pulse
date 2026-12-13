// What the site shows of the shadow model v2a (registration-v2a.md, "Wiring as built"). In testing,
// never the published forecast.
//
// /record: v2a's own running numbers, and Stage B's progress against v2m. No comparison is drawn
// and no verdict word is used before v2a's one registered reading (500 games). Once it is formed,
// the reading is shown in its registered words, with D, its interval and the registration's caveat
// (docs/claims-ledger.md, "Banded status weights v2a").
//
// Game page: one small "in testing" line naming the players whose v2a charge differs from the
// charge on the published seal shown by at least 0.1 points. Pure.

import type { ShadowV2aView, StageBView, V2aChargeSealView } from "@/lib/live-data/published";
import type { SealRow } from "@/lib/season/types";
import { formatShortDay } from "@/lib/utils/dates";
import { SMALL_SAMPLE_GAMES, SMALL_SAMPLE_LABEL } from "@/lib/view/record";
import type { ShadowV2mLines, StageBLines } from "@/lib/view/shadow-v2m";

export const SHADOW_V2A_HEADING = "In testing: model v2a (v2m with status weights banded by expected minutes)";

/** Says what the numbers are not. Shown with every v2a number. */
export const SHADOW_V2A_NOT_A_READING =
  "Running numbers, not a reading. v2a's one registered reading is taken once, at 500 scored games; until then these numbers are not compared with any other version.";

/** Shown with v2a's own record once the reading is formed. */
export const SHADOW_V2A_OWN_RECORD =
  "v2a's own running record from its first seal. Its one registered reading, against v2m, is below and is not recomputed.";

/** The registration's sentence, shown with the reading every time (docs/claims-ledger.md). */
export const V2A_STAGE_B_CAVEAT =
  "The two models differ by too little for 500 games to separate them. The reading is a guard against a mistake, not a test of an improvement.";

/** The game page's charges differ from the published seal's by at least this, in points. */
export const V2A_GAME_LINE_MIN_POINTS = 0.1;

/** The same shape as v2m's lines: the /record section renders either. */
export type ShadowV2aLines = ShadowV2mLines;

const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(4)}`;

/** Stage B's lines from v2a's standing (registration-v2a.md, "Stage B, the live reading"). Pure. */
export function v2aStageBLines(stageB: StageBView): StageBLines {
  const progress = `Stage B: ${stageB.counted} of ${stageB.registeredGames} games counted toward v2a's one registered reading, against v2m.`;
  if (!stageB.reading) return { progress, reading: null };
  const { reading } = stageB;
  return {
    progress,
    reading: {
      word: reading.word,
      statistic: `Over ${reading.games} games, D (v2a's mean Brier score minus v2m's, on the same games, each on its own sealed forecast) is ${signed(reading.estimate)}, 95% interval ${signed(reading.lower)} to ${signed(reading.upper)}.`,
      shortSeason:
        stageB.completeBy === "season-end"
          ? `Counting closed at the end of the regular season with ${reading.games} games, fewer than ${stageB.registeredGames}.`
          : null,
      caveat: V2A_STAGE_B_CAVEAT,
    },
  };
}

const metric = (value: number | null) => (value === null ? "–" : value.toFixed(3));

/** The /record section's text, or null when nothing should render: no shadow file. */
export function shadowV2aLines(view: ShadowV2aView | null): ShadowV2aLines | null {
  if (!view) return null;
  const since = formatShortDay(view.firstEtDate);
  const sealing =
    view.stopEtDate === null ? `Sealing since ${since}` : `Sealed from ${since} to ${formatShortDay(view.stopEtDate)}, then stopped`;
  const { record } = view;
  return {
    heading: SHADOW_V2A_HEADING,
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
    notAReading: view.stageB?.reading ? SHADOW_V2A_OWN_RECORD : SHADOW_V2A_NOT_A_READING,
    stageB: view.stageB ? v2aStageBLines(view.stageB) : null,
  };
}

/** One player on the game page's in-testing line. */
export type V2aGamePlayer = { athleteId: string; name: string; status: string | null; published: number; v2a: number };

export type V2aGameLine = {
  /** "In testing (v2a)". */
  label: string;
  /** e.g. "v2a would charge Jalen Brunson (Q) 1.2 points, not 2.0." */
  text: string;
  players: V2aGamePlayer[];
};

const points = (value: number) => value.toFixed(1);

/**
 * The game page's in-testing line for the published seal shown, or null: no seal shown, no v2a
 * seal from the same run and of the same kind, or no player whose v2a charge differs from the
 * published one by at least 0.1 points. A player the published seal does not list is charged 0
 * there. Whichever model is published, the comparison is with its seal.
 */
export function v2aGameLine(view: ShadowV2aView | null, gameId: string, shown: SealRow | null | undefined): V2aGameLine | null {
  if (!view || !shown || !shown.drivers || !shown.sealKind) return null;
  const seal: V2aChargeSealView | undefined = view.inTesting[gameId]?.find(
    (entry) => entry.sealKind === shown.sealKind && entry.runId === shown.runId,
  );
  if (!seal) return null;
  const players: V2aGamePlayer[] = [];
  for (const player of seal.players) {
    const published = shown.drivers[player.side].find((driver) => driver.athleteId === player.athleteId)?.points ?? 0;
    if (Math.abs(player.points - published) < V2A_GAME_LINE_MIN_POINTS - 1e-9) continue;
    players.push({ athleteId: player.athleteId, name: player.name, status: player.status, published, v2a: player.points });
  }
  if (players.length === 0) return null;
  const phrase = (player: V2aGamePlayer) =>
    `${player.name}${player.status ? ` (${player.status})` : ""} ${points(player.v2a)} points, not ${points(player.published)}`;
  return {
    label: "In testing (v2a)",
    text: `model v2a would charge ${players.map(phrase).join("; ")}. Not the published forecast.`,
    players,
  };
}
