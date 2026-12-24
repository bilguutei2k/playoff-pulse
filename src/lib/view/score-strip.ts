// The night's scores under the masthead, as plain data. Pure; tests in
// tests/score-strip.test.ts. Loaded by src/components/live/Ticker.tsx, drawn by
// src/components/ui/ScoreStrip.tsx.

import type { SeasonGame } from "@/lib/season/types";
import { formatClockPt, formatLongDay, formatShortDay, formatTimePt, formatWeekday, pacificZone } from "@/lib/utils/dates";
import { livePeriod, livePeriodAndClock } from "@/lib/view/live-clock";
import { gameHref } from "@/lib/view/routes";
import { teamDisplay } from "@/lib/view/teams";

export type StripSide = {
  teamId: string;
  code: string;
  score: number | null;
  /** Gray: the loser of a final. */
  lost: boolean;
};

export type StripGame = {
  id: string;
  href: string;
  away: StripSide;
  home: StripSide;
  /** Bold, across both rows: "3rd", "Half", "Ppd." Null for a final and before tip. */
  clock: string | null;
  /** Before tip: "7:30 PM" over its zone. */
  tip: { time: string; zone: string } | null;
  current: boolean;
  /** "Pacers 66, Lakers 70, 3rd 5:57". */
  say: string;
};

export type StripView = {
  /** Names the strip: "Tonight's games", "Games on Friday, December 25". */
  label: string;
  /** Which day it is, when that is not today: "Fri", "Dec 25". */
  day: { weekday: string; date: string } | null;
  games: StripGame[];
  live: boolean;
};

export type StripInput = Pick<SeasonGame, "id" | "awayId" | "homeId" | "tipUtc" | "status" | "awayScore" | "homeScore"> & {
  /** ESPN's words for where the game is. */
  statusDetail?: string;
};

function stripGame(game: StripInput, current: string | null): StripGame {
  const scored =
    (game.status === "final" || game.status === "in-progress") && game.awayScore !== null && game.homeScore !== null;
  const final = game.status === "final" && scored;
  const side = (teamId: string, own: number | null, other: number | null): StripSide => ({
    teamId,
    code: teamDisplay(teamId).code,
    score: scored ? own : null,
    lost: final && own! < other!,
  });
  const off = game.status === "postponed" ? "Postponed" : game.status === "canceled" ? "Canceled" : null;
  const live = game.status === "in-progress";
  const names = [game.awayId, game.homeId].map((id) => teamDisplay(id).shortName);
  const words = off
    ? off.toLowerCase()
    : live
      ? livePeriodAndClock(game.statusDetail ?? "") || "live"
      : game.status === "final"
        ? "final"
        : formatTimePt(game.tipUtc);
  return {
    id: game.id,
    href: gameHref(game.id),
    away: side(game.awayId, game.awayScore, game.homeScore),
    home: side(game.homeId, game.homeScore, game.awayScore),
    clock: off ? (off === "Postponed" ? "Ppd." : "Canc.") : live ? livePeriod(game.statusDetail ?? "") : null,
    tip: game.status === "scheduled" ? { time: formatClockPt(game.tipUtc), zone: pacificZone(game.tipUtc) } : null,
    current: game.id === current,
    say: scored ? `${names[0]} ${game.awayScore}, ${names[1]} ${game.homeScore}, ${words}` : `${names[0]} at ${names[1]}, ${words}`,
  };
}

/**
 * A day's games in tip order, whatever their state, so a game keeps its place all night.
 * `word` is what today is called (todayWord). Null when the day has no game.
 */
export function scoreStrip(input: {
  etDate: string;
  today: string;
  word: "Tonight" | "Today";
  games: readonly StripInput[];
  /** The game this page is about. */
  current?: string | null;
}): StripView | null {
  const { etDate, today, word, current = null } = input;
  const games = [...input.games].sort((a, b) => a.tipUtc.localeCompare(b.tipUtc) || a.id.localeCompare(b.id));
  if (games.length === 0) return null;
  return {
    label: etDate === today ? `${word}'s games` : `Games on ${formatLongDay(etDate)}`,
    day: etDate === today ? null : { weekday: formatWeekday(etDate), date: formatShortDay(etDate) },
    games: games.map((game) => stripGame(game, current)),
    live: games.some((game) => game.status === "in-progress"),
  };
}
