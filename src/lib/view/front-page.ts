// The front page's blocks as plain data: which games it lists, the game that shows how a
// rating becomes a forecast, and the biggest moves in the ratings. No new numbers: ratings
// come from ratings.ts, games from the day view, and the example's parts are the game page's
// own breakdown. Words are in front-copy.ts. Tests: tests/view-front-page.test.ts.

import { V2M_PUBLISH_ET_DATE, isV2mPublished } from "@/lib/season/params-v2m-publish";
import type { LiveState, SeasonGame } from "@/lib/season/types";
import { liveFirst, type DayGame } from "@/lib/view/day";
import { buildGameDetail } from "@/lib/view/game";
import { waterfall, type Waterfall } from "@/lib/view/game-page";
import type { RatingsRow } from "@/lib/view/ratings";

/** Rows of the next game day under a finished one, and when they are all the games there are. */
const NEXT_ROWS_UNDER_FINALS = 5;
const NEXT_ROWS_ALONE = 10;

/** Nothing live and nothing left to tip: the front page then lists the next game day too. */
export function daySettled(games: readonly DayGame[]): boolean {
  return games.every((game) => game.status !== "in-progress" && game.status !== "scheduled");
}

/** The next game day's first games to tip: fewer under a day of finals than on an empty day. */
export function nextDayRows(today: readonly DayGame[], next: readonly DayGame[]): DayGame[] {
  return liveFirst(next)
    .filter((game) => game.status === "scheduled")
    .slice(0, today.length > 0 ? NEXT_ROWS_UNDER_FINALS : NEXT_ROWS_ALONE);
}

/** A game and its expected margin in parts, in points toward the side it favors. */
export type ForecastExample = { game: DayGame; fall: Waterfall };

/**
 * The first game to tip whose margin still splits into ratings, home court, rest and
 * absences. A seal keeps the ratings it was made with, and the published ratings move with a
 * night's first final; from then on only the next day's projections split. An even game is
 * passed over: it has no side to explain. Null when no game qualifies.
 */
export function forecastExample({
  state,
  games,
  storeGames,
}: {
  state: LiveState;
  games: readonly DayGame[];
  storeGames: readonly SeasonGame[];
}): ForecastExample | null {
  for (const game of liveFirst(games)) {
    if (game.status !== "scheduled") continue;
    const detail = buildGameDetail({ state, game, storeGames });
    if (!detail.breakdown?.separated) continue;
    const fall = waterfall(game, detail.breakdown, detail);
    if (fall.total !== 0) return { game, fall };
  }
  return null;
}

export type RatingMove = Pick<RatingsRow, "teamId" | "elo"> & { change: number };

/** The largest 7-day changes in the full-strength rating, up or down. Unmoved teams are left out. */
export function biggestMoves(rows: readonly RatingsRow[], count = 5): RatingMove[] {
  return [...rows]
    .sort((a, b) => Math.abs(b.change7 ?? 0) - Math.abs(a.change7 ?? 0) || b.points - a.points)
    .flatMap(({ teamId, elo, change7 }) => (change7 ? [{ teamId, elo, change: change7 }] : []))
    .slice(0, count);
}

/**
 * The ET date after `since`, up to `until`, on which another model became the published one, so
 * a move between the two dates mixes two models; null when none did. Each day's rating in the
 * history is the one published that day.
 */
export function modelChangeWithin(since: string, until: string): string | null {
  return isV2mPublished(until) && !isV2mPublished(since) ? V2M_PUBLISH_ET_DATE : null;
}
