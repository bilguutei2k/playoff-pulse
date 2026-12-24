// A game's score and chance over time (`GameFlow`, game-flow-types.ts), from what the job
// stored for a finished game (`StoredFlowGame`) or from a live game's play-by-play. Pure: the
// pages get it from `loadFlows` (src/lib/live-data/flow-loader.ts).
//
// The chance line starts at the number the page shows for the game before tip (its final seal,
// else the seal it is scored on, else today's provisional number), then is the in-game estimate
// at each change of score and every half minute between, so that it bends as time runs out with
// no scoring. A final ends on the winner's side. Live scores reach only `inGameHomeProbability`.

import { inGameHomeProbability } from "@/lib/season/in-game";
import {
  addUpScoring,
  elapsedSeconds,
  gameClock,
  gameSeconds,
  type FlowChange,
  type FlowPeriod,
  type ScoringEvent,
  type StoredFlowGame,
} from "@/lib/season/game-flow-store";
import { IN_GAME_SIGMA } from "@/lib/season/params";
import type { ChancePoint, GameFlow } from "@/lib/view/game-flow-types";

/** The number the page shows for the game before tip. */
export type PregameNumber = { homeWinProbability: number; expectedMargin: number };

/** Seconds between two points of the line while nobody scores, and the least before the next change. */
export const QUIET_STEP_SECONDS = 30;
const QUIET_GAP_SECONDS = 10;

/**
 * The in-game estimate at one second of a game that reached `periods` periods, to a hundredth of a
 * point: a day of games is over a thousand of these, and the digits after that are most of their
 * weight in a page. The line's two ends keep the exact numbers the page shows.
 */
function chanceAt(second: number, homeMargin: number, expectedMargin: number, periods: number): number {
  const chance = inGameHomeProbability({ homeMargin, expectedMargin, ...gameClock(second, periods), sigma: IN_GAME_SIGMA });
  return Math.round(chance * 10_000) / 10_000;
}

/**
 * The home team's chance from tip to `end`: the pregame number at 0, the in-game estimate at each
 * change of score and every `QUIET_STEP_SECONDS` between, and `last` at `end` when given.
 */
function chanceLine(input: {
  changes: readonly FlowChange[];
  pregame: PregameNumber;
  periods: number;
  end: number;
  last: number | null;
}): ChancePoint[] {
  const { changes, pregame, periods, end, last } = input;
  const line: ChancePoint[] = [{ t: 0, home: pregame.homeWinProbability }];
  let from = 0;
  let margin = 0;
  const quietUntil = (until: number) => {
    for (let t = from + QUIET_STEP_SECONDS; t < until - QUIET_GAP_SECONDS; t += QUIET_STEP_SECONDS) {
      line.push({ t, home: chanceAt(t, margin, pregame.expectedMargin, periods) });
    }
  };
  for (const [second, away, home] of changes) {
    quietUntil(second);
    margin = home - away;
    from = second;
    line.push({ t: second, home: chanceAt(second, margin, pregame.expectedMargin, periods) });
  }
  quietUntil(end);
  const closing = { t: end, home: last ?? chanceAt(end, margin, pregame.expectedMargin, periods) };
  if (end > 0 && line.at(-1)!.t === end) line[line.length - 1] = closing;
  else if (end > 0) line.push(closing);
  return line;
}

function flow(input: {
  gameId: string;
  detail: GameFlow["detail"];
  final: boolean;
  now: number;
  changes: readonly FlowChange[];
  periods: readonly FlowPeriod[];
  pregame: PregameNumber | null;
  last: number | null;
}): GameFlow {
  const { gameId, detail, final, now, changes, periods, pregame, last } = input;
  return {
    gameId,
    detail,
    final,
    now,
    length: gameSeconds(periods.length),
    periods: periods.map(([away, home]) => ({ away, home })),
    scores: [{ t: 0, away: 0, home: 0 }, ...changes.map(([t, away, home]) => ({ t, away, home }))],
    chance: pregame ? chanceLine({ changes, pregame, periods: periods.length, end: now, last }) : [],
  };
}

/**
 * A finished game's flow from what the job stored, or null when it stored no line. Without a
 * pregame number (a missed game, or one from before the record began) there is no chance to
 * draw and none is made up: `chance` is empty and only the score is known.
 */
export function flowFromStored(stored: StoredFlowGame, pregame: PregameNumber | null): GameFlow | null {
  if (!stored.changes || !stored.periods || stored.seconds === null) return null;
  return flow({
    gameId: stored.gameId,
    detail: stored.source === "plays" ? "scores" : "lineups",
    final: true,
    now: stored.seconds,
    changes: stored.changes,
    periods: stored.periods,
    pregame,
    last: stored.homeScore > stored.awayScore ? 1 : 0,
  });
}

/** Where the page's scoreboard says a live game stands, with the estimate it shows for it. */
export type LiveStanding = {
  period: number;
  clockSeconds: number;
  awayScore: number;
  homeScore: number;
  homeChance: number | null;
};

/**
 * A live game's flow from its play-by-play, ending exactly where the page's scoreboard stands.
 * The two are read up to half a minute apart, so plays past the scoreboard's clock or score are
 * left for the next look, and points the plays do not have yet are added at its clock: the line's
 * end, the score and the number beside it are always the same moment.
 */
export function flowFromPlays(
  feed: { gameId: string; events: readonly ScoringEvent[] },
  standing: LiveStanding,
  pregame: PregameNumber | null,
): GameFlow {
  const now = elapsedSeconds(standing.period, standing.clockSeconds);
  const events = feed.events.filter(
    (event) => event.period <= standing.period && elapsedSeconds(event.period, event.clockSeconds) <= now,
  );
  const total = (side: ScoringEvent["side"]) => events.reduce((sum, event) => sum + (event.side === side ? event.points : 0), 0);
  while (events.length > 0 && (total("away") > standing.awayScore || total("home") > standing.homeScore)) events.pop();
  for (const [side, score] of [["away", standing.awayScore], ["home", standing.homeScore]] as const) {
    events.push({ period: standing.period, clockSeconds: standing.clockSeconds, side, points: score - total(side) });
  }
  const { changes, periods } = addUpScoring(events, standing.period);
  return flow({
    gameId: feed.gameId,
    detail: "scores",
    final: false,
    now,
    changes,
    periods,
    pregame,
    last: standing.homeChance,
  });
}
