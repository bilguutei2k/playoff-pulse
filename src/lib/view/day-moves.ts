// "Moved since Sunday": every team whose published chance to make the playoffs moved three
// points or more across one slate, with what the team did. The odds page's shorter list, three
// each way from one point up, is odds-moves.ts; both read the same history the same way, and its
// header says which two of the history's dates a day compares. Pure; the one computed number is
// the difference of two published values. Tests: tests/view-day-page.test.ts.

import { daysBetween } from "@/lib/season/dates";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import { V2M_PUBLISH_ET_DATE } from "@/lib/season/params-v2m-publish";
import type { SeasonGame } from "@/lib/season/types";
import { formatLongDay, formatShortDay } from "@/lib/utils/dates";
import type { MoveGame, OddsMove } from "@/lib/view/odds-moves";
import { teamDisplay } from "@/lib/view/teams";

/** Smaller moves are left out: nights without a game of its own often move a team a point. */
export const DAY_MOVE_POINTS = 3;

export type DayMove = OddsMove & {
  /** It has no final in the slate but a game there that is still to be played out. */
  unfinished: boolean;
};

export type DayMoves = {
  /** The history's dates compared: the odds at the end of `to` against those at the end of `from`. */
  from: string;
  to: string;
  /** The slate is still being played, so the later odds are the odds now. */
  open: boolean;
  /** Largest rise first, largest fall last. */
  moves: DayMove[];
};

/**
 * The slates whose last published odds are the first from another model: v2 replaced v1 late on
 * November 1 (the job's 08:00 UTC run of November 2, still that slate), and v2m replaced v2.
 */
const MODEL_CHANGE_SLATES: ReadonlyArray<string | null> = ["2026-11-01", V2M_PUBLISH_ET_DATE];

/** Said under moves that span a change of the published model; null otherwise. */
export function modelMoveNote({ from, to }: Pick<DayMoves, "from" | "to">): string | null {
  return MODEL_CHANGE_SLATES.some((date) => date !== null && date > from && date <= to)
    ? "The published model changed that day, so part of a move can be that change."
    : null;
}

const isFinal = (game: SeasonGame) => game.status === "final" && game.homeScore !== null && game.awayScore !== null;
const between = (game: SeasonGame, from: string, to: string) => game.etDate > from && game.etDate <= to;

/** The team's last final dated after `from` and up to `to`, or null when it did not play. */
function lastGame(games: readonly SeasonGame[], teamId: string): MoveGame | null {
  const own = games.filter((game) => game.homeId === teamId || game.awayId === teamId);
  const game = own.sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc)).at(-1);
  if (!game) return null;
  const home = game.homeId === teamId;
  const teamScore = (home ? game.homeScore : game.awayScore) as number;
  const opponentScore = (home ? game.awayScore : game.homeScore) as number;
  return { opponentId: home ? game.awayId : game.homeId, won: teamScore > opponentScore, teamScore, opponentScore };
}

/**
 * The moves of one slate, or null when the history does not hold it. `day` is a past day's own;
 * without it, the latest slate once it has a final and the one before until then.
 */
export function dayMoves(history: OddsHistoryFile | null, games: readonly SeasonGame[], day: string | null = null): DayMoves | null {
  if (!history || history.dates.length < 2) return null;
  const { dates } = history;
  const latest = dates.length - 1;
  let last = latest;
  if (day !== null) last = dates.indexOf(day);
  else if (latest >= 2 && !games.some((game) => isFinal(game) && between(game, dates[latest - 1], dates[latest]))) last = latest - 1;
  if (last < 1) return null;
  const [from, to] = [dates[last - 1], dates[last]];
  const slate = games.filter((game) => between(game, from, to));
  const played = slate.filter(isFinal);
  const waiting = slate.filter((game) => game.status === "scheduled" || game.status === "in-progress");
  const moves = history.teamIds
    .map((teamId, index): OddsMove => {
      const before = history.makePlayoffs[last - 1][index];
      const now = history.makePlayoffs[last][index];
      // Both carry four places; rounding removes floating-point dust, so 3.0 points is not 2.9999.
      return { teamId, before, now, change: Math.round((now - before) * 1e4) / 1e4, game: null };
    })
    .filter((move) => Math.abs(move.change) * 100 >= DAY_MOVE_POINTS - 1e-9)
    .sort((a, b) => b.change - a.change || b.now - a.now || a.teamId.localeCompare(b.teamId))
    .map((move) => {
      const game = lastGame(played, move.teamId);
      return { ...move, game, unfinished: !game && waiting.some(({ homeId, awayId }) => homeId === move.teamId || awayId === move.teamId) };
    });
  return { from, to, open: day === null && last === latest, moves };
}

/** "Sunday" within the last six days of `today`, "Dec 9" before. */
export function dayName(etDate: string, today: string): string {
  const age = daysBetween(etDate, today);
  return age >= 0 && age < 7 ? formatLongDay(etDate).split(",")[0] : formatShortDay(etDate);
}

/** "Moved since Sunday" while the slate counts up to now, "Moved on Sunday" for one that is over. */
export function movesTitle({ from, to, open }: Pick<DayMoves, "from" | "to" | "open">, today: string): string {
  return open ? `Moved since ${dayName(from, today)}` : `Moved on ${dayName(to, today)}`;
}

/** "beat the Timberwolves 119–113", "lost to the Heat 128–122": the winner's points first. */
export function moveGameText({ game, unfinished }: Pick<DayMove, "game" | "unfinished">): string {
  if (!game) return unfinished ? "game not over yet" : "did not play";
  const [high, low] = [Math.max(game.teamScore, game.opponentScore), Math.min(game.teamScore, game.opponentScore)];
  return `${game.won ? "beat" : "lost to"} the ${teamDisplay(game.opponentId).shortName} ${high}–${low}`;
}
