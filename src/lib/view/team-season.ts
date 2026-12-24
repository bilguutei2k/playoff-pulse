// A team's season as the team page draws it: every regular-season game as a bar (the margin
// won or lost by, and 548's expected margin for the games to come), the games around today,
// the schedule by month and the games each player took part in. Layout and wording only:
// every number is a result, a seal's or a projection's own, read through `teamSchedule`.

import type { TeamPlayer, TeamPlayersFile } from "@/lib/season/player-stats";
import type { TeamInjuryList, TeamInjuryRow } from "@/lib/season/projections";
import type { PlayInStage, PlayoffRound, SeasonGame, SeriesForecast } from "@/lib/season/types";
import { formatShortDay, formatTimePt, formatWeekday } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";
import { displayName } from "@/lib/utils/injuries";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { isV2mPublished } from "@/lib/season/params-v2m-publish";
import { favoriteIn, splitPercents } from "@/lib/view/card";
import type { DayGame } from "@/lib/view/day";
import { livePeriodAndClock } from "@/lib/view/live-clock";
import { formatRating } from "@/lib/view/odds";
import { statusView, type PlayerTableRow } from "@/lib/view/players";
import type { TeamGameRow } from "@/lib/view/team";
import { teamDisplay } from "@/lib/view/teams";

/** Tip order; the store is written in it, but a rescheduled game can sit out of place. */
export function byTip(rows: readonly TeamGameRow[]): TeamGameRow[] {
  return [...rows].sort((a, b) => a.game.tipUtc.localeCompare(b.game.tipUtc) || a.game.id.localeCompare(b.game.id));
}

const isLive = (row: TeamGameRow) => row.game.status === "in-progress";

/** The team's margin in a finished game. */
function marginOf(row: TeamGameRow): number | null {
  return row.result ? row.result.teamScore - row.result.opponentScore : null;
}

/** A near-black team's forecast is drawn in gray, so it cannot be read as games already played. */
export function forecastColor(color: string): string {
  const value = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!value) return color;
  return value.slice(1).every((part) => parseInt(part, 16) < 0x20) ? "#777d84" : color;
}

// ---------------------------------------------------------------------------
// 82 games
// ---------------------------------------------------------------------------

export type SeasonBar = {
  gameId: string;
  /** "open": no number to draw, such as a postponed game without a new date. */
  state: "won" | "lost" | "projected" | "open";
  /** Above the line: a win, or a game this team is expected to win. */
  up: boolean;
  /** Share of the room on its side of the line, 0 to 1. */
  size: number;
  /** "Wed, Nov 4 at Wizards, won 120–105, 548 gave them 59%". */
  text: string;
};

export type SeasonEnd = {
  /** "Won by 51" and "vs NOP". */
  text: string;
  against: string;
  /** Middle of its bar, 0 to 1 along the season. */
  at: number;
  /** Tallest bar the label could cross on its side, as a share of the room: on a phone, and on a wide window. */
  clear: { narrow: number; wide: number };
};

export type SeasonPicture = {
  bars: SeasonBar[];
  best: SeasonEnd | null;
  worst: SeasonEnd | null;
  /** Each month at its first game. `room`: where its name fits before the next one. */
  months: { name: string; at: number; room: "always" | "wide" | "never" }[];
  counts: { total: number; played: number; live: number; left: number };
};

/** The scale's least top: a close season does not stretch to look like a wild one. */
const LEAST_SCALE = 30;
/** Bars a label can cover on each side of its own: 66px of a wide plot's 1312, 60px of a phone's 354. */
const REACH = { wide: 5, narrow: 14 };
/** Plot widths the months are fitted for, and the room one needs. */
const PLOT = { wide: 576, narrow: 284 };
const MONTH_ROOM = 34;

const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const monthName = (etDate: string) => MONTH.format(new Date(`${etDate}T12:00:00Z`));

/** One game in words, for the bar pointed at and for a screen reader. */
export function seasonGameText(row: TeamGameRow): string {
  const { game, result, forecast } = row;
  const opponent = teamDisplay(row.opponentId).shortName;
  const where = `${formatWeekday(game.etDate)}, ${formatShortDay(game.etDate)} ${row.home ? "vs" : "at"} ${opponent}${game.neutral ? " on a neutral court" : ""}`;
  const percent = forecast ? splitPercents(forecast.probability).home : null;
  if (result) {
    const score = `${result.won ? "won" : "lost"} ${result.teamScore}–${result.opponentScore}`;
    const number = forecast?.source === "sealed" ? `, 548 gave them ${percent}%` : row.missed ? ", no forecast was sealed" : "";
    return `${where}, ${score}${number}`;
  }
  if (game.status === "postponed") return `${where}, postponed`;
  if (isLive(row)) return `${where}, on now${percent === null ? "" : `, 548 gave them ${percent}%`}`;
  if (!forecast) return `${where}, no forecast yet`;
  if (forecast.source === "sealed") return `${where}, 548 gives them ${percent}%, sealed`;
  return `${where}, projected ${percent}%, margin ${formatRating(forecast.expectedMargin)}`;
}

/** The regular season in tip order. The NBA Cup final, the play-in and the playoffs are not among its games. */
export function seasonPicture(schedule: readonly TeamGameRow[]): SeasonPicture {
  const rows = byTip(schedule).filter((row) => row.game.kind === "regular");
  const margins = rows.map((row) => marginOf(row) ?? row.forecast?.expectedMargin ?? null);
  const most = Math.max(LEAST_SCALE, ...margins.map((margin) => Math.abs(margin ?? 0)));
  const bars = rows.map((row, index): SeasonBar => {
    const margin = margins[index];
    return {
      gameId: row.game.id,
      state: row.result ? (row.result.won ? "won" : "lost") : margin === null ? "open" : "projected",
      up: margin === null || margin > 0,
      size: margin === null ? 0 : Math.round((Math.abs(margin) / most) * 1000) / 1000,
      text: seasonGameText(row),
    };
  });

  const end = (won: boolean): SeasonEnd | null => {
    let index = -1;
    bars.forEach((bar, i) => {
      if (bar.state === (won ? "won" : "lost") && (index < 0 || bar.size > bars[index].size)) index = i;
    });
    if (index < 0) return null;
    const crossed = (reach: number) =>
      Math.max(...bars.slice(Math.max(0, index - reach), index + reach + 1).filter((bar) => bar.up === won).map((bar) => bar.size));
    const row = rows[index];
    return {
      text: `${won ? "Won" : "Lost"} by ${Math.abs(margins[index]!)}`,
      against: `${row.home ? "vs" : "at"} ${teamDisplay(row.opponentId).code}`,
      at: (index + 0.5) / rows.length,
      clear: { narrow: crossed(REACH.narrow), wide: crossed(REACH.wide) },
    };
  };

  const starts = rows.flatMap((row, index) =>
    index === 0 || monthName(row.game.etDate) !== monthName(rows[index - 1].game.etDate) ? [index] : [],
  );
  const months = starts.map((start, i): SeasonPicture["months"][number] => {
    const share = ((starts[i + 1] ?? rows.length) - start) / rows.length;
    const next = i + 1 < starts.length;
    return {
      name: monthName(rows[start].game.etDate),
      at: start / rows.length,
      room: !next || share * PLOT.narrow >= MONTH_ROOM ? "always" : share * PLOT.wide >= MONTH_ROOM ? "wide" : "never",
    };
  });

  const played = rows.filter((row) => row.result !== null).length;
  const live = rows.filter((row) => row.result === null && isLive(row)).length;
  return {
    bars,
    best: end(true),
    worst: end(false),
    months,
    counts: { total: rows.length, played, live, left: rows.length - played - live },
  };
}

/** A regular season; two of a team's games are set only when the NBA Cup's groups are done, in December. */
const FULL_SEASON = 82;

/**
 * "28 played, 54 to play", with "1 on now" between them during a game, "2 not scheduled yet"
 * early in a season, and no part that is nothing.
 */
export function seasonCounts({ total, played, live, left }: SeasonPicture["counts"]): string {
  const missing = left > 0 ? FULL_SEASON - total : 0;
  const parts = [
    played > 0 ? `${played} played` : null,
    live > 0 ? `${live} on now` : null,
    left > 0 ? `${left} to play` : null,
    missing > 0 ? `${missing} not scheduled yet` : null,
  ].filter(Boolean);
  return parts.join(", ") || "No games yet";
}

// ---------------------------------------------------------------------------
// Rows of games: around today, and the whole schedule
// ---------------------------------------------------------------------------

/**
 * The last games played and the ones that follow, `each` of both; where one side runs out, at
 * the season's start or end, the other fills in. A postponed game waits for its new date.
 */
export function gamesAround(schedule: readonly TeamGameRow[], each = 3): TeamGameRow[] {
  const rows = byTip(schedule);
  const past = rows.filter((row) => row.result !== null);
  const ahead = rows.filter((row) => row.result === null && (row.game.status === "scheduled" || isLive(row)));
  const behind = Math.max(each, 2 * each - ahead.length);
  const shown = past.slice(-behind);
  return [...shown, ...ahead.slice(0, 2 * each - shown.length)];
}

const WINS_NEEDED = 4;
const ROUND_NAMES: Record<PlayoffRound, string> = {
  "first-round": "First round",
  "conference-semifinal": "Conference semifinals",
  "conference-final": "Conference finals",
  finals: "NBA Finals",
};
const PLAY_IN_NAMES: Record<PlayInStage, string> = {
  "7v8": "Play-in, 7th against 8th",
  "9v10": "Play-in, 9th against 10th",
  "8-seed": "Play-in, for the 8th seed",
};

/** What a reader has to know about a game besides its opponent, or null. */
export function gameNote(game: Pick<SeasonGame, "kind" | "neutral" | "round" | "playIn">): string | null {
  if (game.kind === "cup-final") return "NBA Cup final, not in the standings";
  if (game.kind === "play-in") return game.playIn ? PLAY_IN_NAMES[game.playIn] : "Play-in";
  if (game.kind === "playoff") return game.round ? ROUND_NAMES[game.round] : "Playoffs";
  return game.neutral ? "Neutral court" : null;
}

export type SeriesLine = {
  id: string;
  /** "First round against the Nuggets, lead 3–2"; "…, 4–2" once it is over. */
  text: string;
  /** "Won", "Lost", or 548's chance to win it: "61% to win it". */
  result: string;
};

/** A team's playoff series, the first round first, from the published forecast. */
export function teamSeries(series: readonly SeriesForecast[], teamId: string): SeriesLine[] {
  const rounds = Object.keys(ROUND_NAMES);
  return series
    .filter((item) => item.homeCourtId === teamId || item.otherId === teamId)
    .sort((a, b) => rounds.indexOf(a.round) - rounds.indexOf(b.round))
    .map((item) => {
      const favored = item.homeCourtId === teamId;
      const [mine, theirs] = favored ? [item.homeCourtWins, item.otherWins] : [item.otherWins, item.homeCourtWins];
      const chance = favored ? item.homeCourtSeriesProbability : 1 - item.homeCourtSeriesProbability;
      const over = mine >= WINS_NEEDED || theirs >= WINS_NEEDED;
      const high = `${Math.max(mine, theirs)}–${Math.min(mine, theirs)}`;
      const standing = mine + theirs === 0 ? "not started" : mine === theirs ? `tied ${high}` : `${mine > theirs ? "lead" : "trail"} ${high}`;
      return {
        id: item.id,
        text: `${ROUND_NAMES[item.round]} against the ${teamDisplay(favored ? item.otherId : item.homeCourtId).shortName}, ${over ? high : standing}`,
        result: over ? (mine > theirs ? "Won" : "Lost") : `${formatChance(chance)} to win it`,
      };
    });
}

export type GameNumber = {
  kind: "sealed" | "live" | "projected";
  /** The favorite's code; "Even" when both sides have half. */
  code: string;
  percent: number;
};

/** The favorite's side of a number given for one team, as every tile prints it. */
export function favoriteOf(teamId: string, opponentId: string, probability: number, kind: GameNumber["kind"]): GameNumber {
  // "home" stands for this team here: the chance is given for it.
  const favorite = favoriteIn(probability);
  if (!favorite) return { kind, code: "Even", percent: 50 };
  return { kind, code: teamDisplay(favorite.side === "home" ? teamId : opponentId).code, percent: favorite.percent };
}

/** What a day's scoreboard adds to a game of this team while it is on. */
export type LiveGame = {
  gameId: string;
  teamScore: number;
  opponentScore: number;
  /** "3rd 5:57", "Half". */
  clock: string;
  /** This team's in-game estimate; null when there is none yet. */
  probability: number | null;
};

export type GameLineView = {
  gameId: string;
  opponentId: string;
  home: boolean;
  /** "Dec 20", or "Today" for a game on now. */
  day: string;
  note: string | null;
  state: "won" | "lost" | "live" | "ahead" | "postponed";
  /** "Won 116–101", "3rd 5:57, 70–66", "7:30 PM PST", "Postponed". */
  text: string;
  number: GameNumber | null;
  /** Why there is no number, where that needs saying. */
  none: "Missed" | "Not in record" | null;
  /** What has to be known about the seal: "sealed by v2", "no final seal", "incomplete inputs". */
  seal: string[];
};

/** "v1" from "live-2026.27-v1". */
const shortVersion = (modelVersion: string) => modelVersion.split("-").at(-1)!;

/** One game as a row prints it. `modelVersion` is the published model; `live` the scoreboard's part. */
export function gameLine(row: TeamGameRow, teamId: string, modelVersion: string, live: LiveGame | null = null): GameLineView {
  const { game, result, forecast } = row;
  const on = result === null && isLive(row);
  const score = on && live?.gameId === game.id ? live : null;
  const sealed = forecast?.source === "sealed";
  let number: GameNumber | null = null;
  if (score?.probability != null) number = favoriteOf(teamId, row.opponentId, score.probability, "live");
  else if (forecast) number = favoriteOf(teamId, row.opponentId, forecast.probability, sealed ? "sealed" : "projected");
  return {
    gameId: game.id,
    opponentId: row.opponentId,
    home: row.home,
    day: on ? "Today" : formatShortDay(game.etDate),
    note: gameNote(game),
    state: result ? (result.won ? "won" : "lost") : on ? "live" : game.status === "postponed" ? "postponed" : "ahead",
    text: result
      ? `${result.won ? "Won" : "Lost"} ${result.teamScore}–${result.opponentScore}`
      : score
        ? `${score.clock}, ${score.teamScore}–${score.opponentScore}`
        : on
          ? "On now"
          : game.status === "postponed"
            ? "Postponed"
            : formatTimePt(game.tipUtc),
    number,
    none: number ? null : row.missed ? "Missed" : result ? "Not in record" : null,
    seal: sealed
      ? [
          forecast.modelVersion !== null && forecast.modelVersion !== modelVersion ? `sealed by ${shortVersion(forecast.modelVersion)}` : null,
          forecast.modelVersion === V2M_MODEL_VERSION && !isV2mPublished(game.etDate) ? "sealed in testing" : null,
          forecast.noFinalSeal ? "no final seal" : null,
          forecast.inputsIncomplete ? "incomplete inputs" : null,
        ].filter((note) => note !== null)
      : [],
  };
}

export type ScheduleMonth = {
  /** "2026-12". */
  key: string;
  /** "December 2026". */
  name: string;
  /** Results of games that count in the standings. */
  wins: number;
  losses: number;
  games: TeamGameRow[];
  /** The month in which the next game is, or the last month once none is left. */
  current: boolean;
};

const MONTH_LONG = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** Every game by calendar month (ET dates), postseason included. */
export function scheduleMonths(schedule: readonly TeamGameRow[]): ScheduleMonth[] {
  const months: ScheduleMonth[] = [];
  for (const row of byTip(schedule)) {
    const key = row.game.etDate.slice(0, 7);
    let month = months.at(-1);
    if (month?.key !== key) {
      month = { key, name: MONTH_LONG.format(new Date(`${key}-15T12:00:00Z`)), wins: 0, losses: 0, games: [], current: false };
      months.push(month);
    }
    month.games.push(row);
    if (row.result && row.game.kind === "regular") month[row.result.won ? "wins" : "losses"] += 1;
  }
  const next = months.find((month) => month.games.some((row) => row.result === null && row.game.status !== "postponed"));
  const current = next ?? months.at(-1);
  if (current) current.current = true;
  return months;
}

/** "9–6, 1 to play", "13 games". */
export function monthText(month: ScheduleMonth): string {
  const left = month.games.filter((row) => row.result === null).length;
  const played = month.games.length - left;
  if (played === 0) return `${month.games.length} ${month.games.length === 1 ? "game" : "games"}`;
  const record = month.wins + month.losses > 0 ? `${month.wins}–${month.losses}` : `${played} played`;
  return left > 0 ? `${record}, ${left} to play` : record;
}

// ---------------------------------------------------------------------------
// Who has played
// ---------------------------------------------------------------------------

/**
 * A player and a game of his team: "played"; "out", he is in ESPN's box score without playing
 * or on the NBA injury report for it; or "unlisted", neither has him, as before a trade, between
 * two-way call-ups, or before the reports were stored.
 */
export type Attendance = "played" | "out" | "unlisted";

export function attendance(player: Pick<TeamPlayer, "log" | "injuries">, games: TeamPlayersFile["games"]): Attendance[] {
  const played = new Map(player.log.map((entry) => [entry.gameId, entry.played]));
  const listed = new Set(player.injuries.map((entry) => entry.gameId));
  return games.map((game) => (played.get(game.gameId) ? "played" : played.has(game.gameId) || listed.has(game.gameId) ? "out" : "unlisted"));
}

/** "Played 20 of 28 games", with the games he was not listed for named apart. */
export function attendanceText(marks: readonly Attendance[]): string {
  const count = (kind: Attendance) => marks.filter((mark) => mark === kind).length;
  const unlisted = count("unlisted");
  return `Played ${count("played")} of ${marks.length} ${marks.length === 1 ? "game" : "games"}${unlisted > 0 ? `, not listed for ${unlisted}` : ""}`;
}

/** Over the marks: "28 games", with what is in them beyond the standings' games: "33 games, playoffs included". */
export function attendanceHead(games: TeamPlayersFile["games"], schedule: readonly TeamGameRow[]): string {
  const kinds = new Map(schedule.map((row) => [row.game.id, row.game.kind]));
  const has = (kind: SeasonGame["kind"]) => games.some((game) => kinds.get(game.gameId) === kind);
  const extra = [has("cup-final") ? "Cup final" : null, has("play-in") ? "play-in" : null, has("playoff") ? "playoffs" : null].filter(Boolean);
  const included = extra.length > 1 ? `${extra.slice(0, -1).join(", ")} and ${extra.at(-1)}` : extra[0];
  return `${games.length} ${games.length === 1 ? "game" : "games"}${included ? `, ${included} included` : ""}`;
}

export type RosterMark = {
  key: string;
  athleteId: string | null;
  name: string;
  position: string | null;
  /** "Out", "Questionable", "Missed last 2", "Not expected back", "Now with CHI"; null for nothing to say. */
  status: string | null;
  /** The status is from the team's latest earlier report: none covers the next game yet. */
  earlier: boolean;
  /** Out or doubtful, which print in ink. */
  strong: boolean;
  marks: Attendance[];
  /** Per game played; null before his first. */
  averages: { minutes: number; points: number; rebounds: number; assists: number } | null;
  /** What the model takes off the next game's margin for that status. */
  points: number;
};

/**
 * Everyone who played for the team this season or is on its injury list, most minutes a game
 * first, then those who have not played by the points the model counts for them, then players
 * who have since left.
 */
export function rosterMarks(input: {
  file: TeamPlayersFile;
  /** `teamRoster`'s rows for the same file. */
  roster: readonly PlayerTableRow[];
  list: TeamInjuryList | null;
}): RosterMark[] {
  const { file, roster, list } = input;
  const onList = new Map((list?.rows ?? []).map((row) => [row.athleteId ?? row.name, row]));
  const status = (row: TeamInjuryRow | undefined): Pick<RosterMark, "status" | "earlier" | "strong" | "points"> => {
    if (!row) return { status: null, earlier: false, strong: false, points: 0 };
    const view = statusView(row);
    return {
      status: row.notExpectedBack ? "Not expected back" : row.status === null ? view.label.replace(/ games$/, "") : view.short,
      earlier: !row.notExpectedBack && row.status !== null && row.source !== "report",
      strong: row.status === "O" || row.status === "D" || row.notExpectedBack !== undefined,
      points: row.points,
    };
  };
  const logs = new Map(file.players.map((player) => [player.athleteId, player]));
  const rows = roster.map((player): RosterMark => {
    const listed = status(onList.get(player.athleteId));
    return {
      key: player.athleteId,
      athleteId: player.athleteId,
      name: player.name,
      position: player.position,
      marks: attendance(logs.get(player.athleteId)!, file.games),
      averages: player.perGame,
      ...(player.nowWith ? { status: `Now with ${player.nowWith}`, earlier: false, strong: false, points: 0 } : listed),
    };
  });
  for (const [key, row] of onList) {
    if (logs.has(key)) continue;
    rows.push({
      key,
      athleteId: row.athleteId,
      name: displayName(row.name),
      position: null,
      marks: attendance({ log: [], injuries: [] }, file.games),
      averages: null,
      ...status(row),
    });
  }
  const left = new Set(roster.filter((player) => player.nowWith).map((player) => player.athleteId));
  const gone = (row: RosterMark) => (left.has(row.key) ? 1 : 0);
  return rows.sort(
    (a, b) =>
      gone(a) - gone(b) ||
      (b.averages?.minutes ?? -1) - (a.averages?.minutes ?? -1) ||
      b.points - a.points ||
      a.name.localeCompare(b.name),
  );
}

// ---------------------------------------------------------------------------
// The scoreboard laid over the schedule
// ---------------------------------------------------------------------------

type BoardGame = Pick<DayGame, "id" | "status" | "statusDetail" | "homeScore" | "awayScore" | "inGameHomeProbability">;

/**
 * The schedule with today's scoreboard over it, which is up to ten minutes ahead of the stored
 * games: a game that has started is on, one that has ended has its result. `live` is the game
 * on now with its score, clock and in-game estimate; null when none is.
 */
export function withScoreboard(
  schedule: readonly TeamGameRow[],
  board: readonly BoardGame[],
): { schedule: TeamGameRow[]; live: LiveGame | null } {
  const byId = new Map(board.map((game) => [game.id, game]));
  let live: LiveGame | null = null;
  const rows = schedule.map((row): TeamGameRow => {
    const game = byId.get(row.game.id);
    if (!game || row.result || game.homeScore === null || game.awayScore === null) return row;
    const [teamScore, opponentScore] = row.home ? [game.homeScore, game.awayScore] : [game.awayScore, game.homeScore];
    if (game.status === "final" && teamScore !== opponentScore) {
      return { ...row, game: { ...row.game, status: "final" }, result: { won: teamScore > opponentScore, teamScore, opponentScore } };
    }
    if (game.status !== "in-progress") return row;
    const clock = livePeriodAndClock(game.statusDetail);
    live = {
      gameId: row.game.id,
      teamScore,
      opponentScore,
      clock: clock ? clock[0].toUpperCase() + clock.slice(1) : "On now",
      probability: game.inGameHomeProbability === null ? null : row.home ? game.inGameHomeProbability : 1 - game.inGameHomeProbability,
    };
    return { ...row, game: { ...row.game, status: "in-progress" } };
  });
  return { schedule: rows, live };
}
