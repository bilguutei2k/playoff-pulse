// The two teams under a game's charts, as plain data: who was missing and what 548 charged for
// each, the playoff odds around the game, whether the stored box score adds up, and the season
// series. Every number is a stored seal's, the published odds' or a box score's; the only sums
// here are counts and differences of those. Pure; tests in tests/view-game-teams.test.ts.

import type { OddsHistoryFile } from "@/lib/season/odds-history";
import type { SeasonGame } from "@/lib/season/types";
import { formatChance } from "@/lib/utils/format";
import { STATUS_LABELS } from "@/lib/utils/injuries";
import { formatShortDay, formatTimePt, formatWeekday } from "@/lib/utils/dates";
import { playerPoints, type AbsenceGroup, type AbsencePlayer, type AbsenceSide } from "@/lib/view/injuries";
import type { PlayedRow } from "@/lib/view/squads";
import { teamDisplay } from "@/lib/view/teams";

/** Points that fill an injury bar, and the least a bar shows. */
const FULL_BAR_POINTS = 5;
const LEAST_BAR = 2.5;
/** Below this a player's points print as nothing. */
const SHOWN_POINTS = 0.05;
/** Injuries listed before the rest go behind a click. */
export const INJURIES_SHOWN = 10;

export type MissingRow = {
  key: string;
  athleteId: string | null;
  name: string;
  /** "Out", "Questionable", "Missed last game". */
  status: string;
  /** "−4.2". */
  points: string;
  /** The bar's length in percent. */
  width: number;
  /** Listed out: a solid bar. Anybody who might have played is an outline. */
  out: boolean;
};

export type MissingRest = {
  /** "3 more", "4 players" when nobody is above. */
  label: string;
  points: string;
  groups: AbsenceGroup[];
};

export type Missing = {
  rows: MissingRow[];
  /** Everybody not in `rows`: past the first ten, or worth less than a tenth of a point. */
  rest: MissingRest | null;
  /** "−12.4": what the side gives up in the number. "0.0" for nobody. */
  total: string;
  count: number;
};

const word = (player: AbsencePlayer) => (player.status === null ? "Missed last game" : STATUS_LABELS[player.status]);

export function missingOf(side: AbsenceSide): Missing {
  const ranked = side.players.filter((player) => (player.points ?? 0) >= SHOWN_POINTS).sort((a, b) => b.points! - a.points!);
  const shown = ranked.slice(0, INJURIES_SHOWN);
  const others = side.players.filter((player) => !shown.includes(player));
  const restPoints = Math.max(0, side.points - shown.reduce((sum, player) => sum + player.points!, 0));
  const unit = others.length === 1 ? "player" : "players";
  return {
    rows: shown.map((player, index) => ({
      key: player.athleteId ?? `${player.name}-${index}`,
      athleteId: player.athleteId,
      name: player.name,
      status: word(player),
      points: playerPoints(player.points!),
      width: Math.round(10 * Math.max(LEAST_BAR, 100 * Math.min(1, player.points! / FULL_BAR_POINTS))) / 10,
      out: player.status === "O",
    })),
    rest:
      others.length === 0
        ? null
        : {
            label: shown.length > 0 ? `${others.length} more` : `${others.length} ${unit} listed`,
            points: restPoints >= SHOWN_POINTS ? `−${restPoints.toFixed(1)}` : "0.0",
            groups: side.groups
              .map((group) => ({ ...group, players: group.players.filter((player) => others.includes(player)) }))
              .filter((group) => group.players.length > 0),
          },
    total: side.points >= SHOWN_POINTS ? `−${side.points.toFixed(1)}` : "0.0",
    count: side.players.length,
  };
}

/**
 * A team's playoff odds before and after a game's day, from the published history: the last date
 * before it, and the day itself. Null when either is missing. The day's other games are in the
 * change too, so say so beside it.
 */
export function oddsAround(history: OddsHistoryFile | null, teamId: string, etDate: string): { before: number; after: number } | null {
  if (!history) return null;
  const column = history.teamIds.indexOf(teamId);
  const at = history.dates.indexOf(etDate);
  if (column < 0 || at < 1) return null;
  const before = history.makePlayoffs[at - 1]?.[column];
  const after = history.makePlayoffs[at]?.[column];
  return before === undefined || after === undefined ? null : { before, after };
}

/** "Playoffs 82% to 71%", or "Playoffs 82%" where the printed number did not move. */
export function oddsText(odds: { before: number; after: number } | number | null): string | null {
  if (odds === null) return null;
  if (typeof odds === "number") return `Playoffs ${formatChance(odds)}`;
  const [before, after] = [formatChance(odds.before), formatChance(odds.after)];
  return before === after ? `Playoffs ${after}` : `Playoffs ${before} to ${after}`;
}

/** When the stored lines do not add up to the team's score: "These lines add up to 106 of the 108 points." */
export function boxGap(played: readonly Pick<PlayedRow, "points">[], score: number | null): string | null {
  if (score === null || played.length === 0) return null;
  const sum = played.reduce((total, row) => total + row.points, 0);
  if (sum === score) return null;
  return sum < score
    ? `The stored lines add up to ${sum} of the ${score} points.`
    : `The stored lines add up to ${sum} points, ${sum - score} more than the score.`;
}

export type Meeting = {
  id: string;
  /** "Mon, Dec 21". */
  day: string;
  /** Where: "at POR". */
  at: string;
  /** "BKN 112–95"; null before it is played. */
  result: { teamId: string; score: string } | null;
  /** "7:30 PM PST", "Postponed", "Live"; the empty string for a final. */
  state: string;
  /** "NBA Cup", "Playoffs"; null in the regular season. */
  kind: string | null;
  current: boolean;
};

const MEETING_KINDS: Record<SeasonGame["kind"], string | null> = {
  regular: null,
  "cup-final": "NBA Cup final",
  "play-in": "Play-in",
  playoff: "Playoffs",
};

export type SeasonSeries = {
  /** "The Nets lead 1–0", "Tied 1–1", "First of 3 meetings". Regular-season games only. */
  summary: string | null;
  meetings: Meeting[];
};

/** Every game the two teams play each other this season, in order, the page's own with its fresh score. */
export function seasonSeries(
  storeGames: readonly SeasonGame[],
  game: Pick<SeasonGame, "id" | "homeId" | "awayId" | "status" | "homeScore" | "awayScore">,
): SeasonSeries {
  const pair = new Set([game.homeId, game.awayId]);
  const games = storeGames
    .filter((row) => pair.has(row.homeId) && pair.has(row.awayId) && row.status !== "canceled")
    .map((row) => (row.id === game.id ? { ...row, status: game.status, homeScore: game.homeScore, awayScore: game.awayScore } : row))
    .sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc));
  const wins: Record<string, number> = { [game.homeId]: 0, [game.awayId]: 0 };
  let left = 0;
  const meetings = games.map((row): Meeting => {
    const final = row.status === "final" && row.homeScore !== null && row.awayScore !== null;
    const winner = final ? (row.homeScore! > row.awayScore! ? row.homeId : row.awayId) : null;
    if (row.kind === "regular") {
      if (winner) wins[winner] += 1;
      else left += 1;
    }
    return {
      id: row.id,
      day: `${formatWeekday(row.etDate)}, ${formatShortDay(row.etDate)}`,
      at: `at ${teamDisplay(row.homeId).code}`,
      result: winner ? { teamId: winner, score: `${Math.max(row.homeScore!, row.awayScore!)}–${Math.min(row.homeScore!, row.awayScore!)}` } : null,
      state: final ? "" : row.status === "in-progress" ? "Live" : row.status === "postponed" ? "Postponed" : formatTimePt(row.tipUtc),
      kind: MEETING_KINDS[row.kind],
      current: row.id === game.id,
    };
  });
  const [home, away] = [wins[game.homeId], wins[game.awayId]];
  const regular = games.filter((row) => row.kind === "regular").length;
  const leader = teamDisplay(home > away ? game.homeId : game.awayId).shortName;
  const score = `${Math.max(home, away)}–${Math.min(home, away)}`;
  let summary: string | null = null;
  if (regular > 0) {
    if (home + away === 0) summary = regular === 1 ? "The only meeting" : `${regular} meetings, none played`;
    else if (home === away) summary = left > 0 ? `Tied ${score}` : `Split ${score}`;
    else summary = left > 0 ? `The ${leader} lead ${score}` : `The ${leader} won ${score}`;
  }
  return { summary, meetings };
}
