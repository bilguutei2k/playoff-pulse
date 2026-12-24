// ESPN adapter for a game's changes of score: strictly reads the scoring plays of a game
// summary, finished or still going, into the compact form the job stores and the charts take
// (src/lib/season/game-flow-store.ts). Anything that does not match the expected shape throws;
// the caller then has no line for that game, never a wrong one.
//
// The score is added up from each scoring play's own points, as the 548 score's lineup rebuild
// does, not read from the plays' running score, which ESPN does not rewrite when a basket is
// corrected later. Over the season's first 438 finals (through 2026-12-22) the running score
// fell back, missed the final or broke a quarter's total in 55, while the points gave the final
// and every quarter of the line score in 437; in the last a basket is missing from the plays.

import { parseStatus } from "@/lib/live-data/espn-season";
import { parseClock } from "@/lib/live-data/espn-plays";
import {
  addUpScoring,
  elapsedSeconds,
  flowProblem,
  gameSeconds,
  MAX_PERIODS,
  REGULATION_PERIODS,
  type FlowPeriod,
  type ScoringEvent,
  type StoredFlowGame,
} from "@/lib/season/game-flow-store";
import type { GameStatus } from "@/lib/season/types";

type Json = Record<string, unknown>;

const asRecord = (value: unknown): Json | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A game's scoring as its play-by-play stands. */
export type ScoringFeed = {
  gameId: string;
  status: GameStatus;
  /** Every basket and free throw so far, in order. Empty before the first. */
  events: ScoringEvent[];
  /** Periods reached, at least one. */
  periods: number;
  /** The second the last play stands at. */
  second: number;
};

/** The header's points by period, or null when ESPN gives none or something else. */
function lineScore(competitor: Json | null): number[] | null {
  const cells = asArray(competitor?.linescores).map((cell) => Number(asRecord(cell)?.displayValue ?? NaN));
  return cells.length > 0 && cells.every((value) => Number.isInteger(value) && value >= 0) ? cells : null;
}

/**
 * The scoring plays of one summary, in ESPN's order. Throws when the header names other teams,
 * when time runs backwards, or when a scoring play has no clock, no points or no team of the two.
 */
export function parseScoringFeed(payload: unknown, game: { id: string; homeId: string; awayId: string }): ScoringFeed {
  const root = asRecord(payload);
  const competition = asRecord(asArray(asRecord(root?.header)?.competitions)[0]);
  const competitors = asArray(competition?.competitors).map(asRecord);
  const idOf = (side: "home" | "away") => String(asRecord(competitors.find((row) => row?.homeAway === side)?.team)?.id ?? "");
  if (idOf("home") !== game.homeId || idOf("away") !== game.awayId) {
    throw new Error(`ESPN summary ${game.id}: the header names other teams than the schedule.`);
  }
  const status = parseStatus(asRecord(asRecord(competition?.status)?.type), game.id);

  const events: ScoringEvent[] = [];
  let lastPeriod = 1;
  let second = 0;
  for (const [position, rawPlay] of asArray(root?.plays).entries()) {
    const play = asRecord(rawPlay);
    const label = `ESPN plays ${game.id}: play ${position}`;
    const scoring = play?.scoringPlay === true;
    const period = Number(asRecord(play?.period)?.number);
    const clockText = asRecord(play?.clock)?.displayValue;
    if (!Number.isInteger(period) || period < 1 || typeof clockText !== "string") {
      // A stoppage without a clock says nothing here; a basket without one has no place.
      if (scoring) throw new Error(`${label} scores without a period and a clock.`);
      continue;
    }
    if (period > MAX_PERIODS) throw new Error(`${label} is in period ${period}.`);
    if (period < lastPeriod) throw new Error(`${label} is in period ${period} after ${lastPeriod}.`);
    const clockSeconds = parseClock(clockText, period, game.id);
    const at = elapsedSeconds(period, clockSeconds);
    if (at < second) throw new Error(`${label}: the clock runs backwards (${clockText}).`);
    lastPeriod = period;
    second = at;
    if (!scoring) continue;
    const typeText = String(asRecord(play?.type)?.text ?? "");
    // ESPN has stored made free throws with a scoreValue of 0, so one always counts one point.
    const points = /^free throw\b/i.test(typeText) ? 1 : Number(play?.scoreValue);
    if (!Number.isInteger(points) || points < 1 || points > 3) throw new Error(`${label} scores ${String(play?.scoreValue)}.`);
    const teamId = String(asRecord(play?.team)?.id ?? "");
    if (teamId !== game.homeId && teamId !== game.awayId) throw new Error(`${label} scores for no team of the game.`);
    events.push({ period, clockSeconds, side: teamId === game.homeId ? "home" : "away", points });
  }
  return { gameId: game.id, status, events, periods: lastPeriod, second };
}

/** The header's line score as points by period, or null when it is missing or uneven. */
export function headerPeriods(payload: unknown): FlowPeriod[] | null {
  const competition = asRecord(asArray(asRecord(asRecord(payload)?.header)?.competitions)[0]);
  const competitors = asArray(competition?.competitors).map(asRecord);
  const home = lineScore(competitors.find((row) => row?.homeAway === "home") ?? null);
  const away = lineScore(competitors.find((row) => row?.homeAway === "away") ?? null);
  if (!home || !away || home.length !== away.length) return null;
  return away.map((points, index): FlowPeriod => [points, home[index]]);
}

/** A finished game as the schedule has it. */
export type FinalGame = { id: string; homeId: string; awayId: string; homeScore: number; awayScore: number };

/**
 * One finished game's changes of score from its summary, audited: time and scores only go
 * forward, the last score is the final, the periods add up to it and match ESPN's own line
 * score. Never throws: a game that fails is returned without changes and with the reason.
 */
export function storedFlowFromSummary(payload: unknown, game: FinalGame): StoredFlowGame {
  const base = { gameId: game.id, homeId: game.homeId, awayId: game.awayId, homeScore: game.homeScore, awayScore: game.awayScore, tries: 1 };
  const rejected = (reason: string): StoredFlowGame => ({ ...base, source: null, seconds: null, periods: null, changes: null, rejected: reason });
  try {
    const feed = parseScoringFeed(payload, game);
    if (feed.status !== "final") return rejected(`status: the play-by-play says ${feed.status}`);
    const seconds = gameSeconds(feed.periods);
    const { changes, periods } = addUpScoring(feed.events, feed.periods);
    const problem = flowProblem({ changes, periods, seconds, awayScore: game.awayScore, homeScore: game.homeScore });
    if (problem !== null) return rejected(problem);
    const line = headerPeriods(payload);
    if (line !== null && line.length >= REGULATION_PERIODS && JSON.stringify(line) !== JSON.stringify(periods)) {
      const shown = (points: FlowPeriod[]) => points.map((period) => period.join("-")).join(" ");
      return rejected(`line score: plays give ${shown(periods)}, ESPN ${shown(line)}`);
    }
    return { ...base, source: "plays", seconds, periods, changes, rejected: null };
  } catch (error) {
    return rejected(`plays: ${error instanceof Error ? error.message : String(error)}`);
  }
}
