// The game page's scoreboard as plain data: both teams, the tile and what its number is, the
// clock or the tip, and the lines under it that say what is unusual about this game. Words and
// bookkeeping only: every chance is a seal's, today's provisional number, a projection's or the
// in-game estimate, already computed. Pure; tests in tests/view-game-board.test.ts.

import { PROJECTION_WITH_INJURIES_LABEL } from "@/lib/season/projections";
import type { PlayoffRound, SeasonGame } from "@/lib/season/types";
import { formatClockPt, formatShortDay, formatTimePt, formatWeekday } from "@/lib/utils/dates";
import { favoriteIn, splitPercents } from "@/lib/view/card";
import type { DayGame } from "@/lib/view/day";
import { leadClock, overtimeOf } from "@/lib/view/day-copy";
import { versionShort } from "@/lib/view/game-page";
import type { ChartPair } from "@/lib/view/charts/team";
import type { GameMoment } from "@/lib/view/charts/moment";
import { PROJECTION_LABEL } from "@/lib/view/projection";
import { dayHref } from "@/lib/view/routes";
import { formatRecord, recordsThrough, teamDisplay } from "@/lib/view/teams";

/** A side and its chance: "POR" and 85, or "Even" and 50 at exactly one half. */
export type Favorite = { code: string; percent: number };

export function favoriteOf(homeProbability: number, homeId: string, awayId: string): Favorite {
  const favorite = favoriteIn(homeProbability);
  if (!favorite) return { code: "Even", percent: 50 };
  return { code: teamDisplay(favorite.side === "home" ? homeId : awayId).code, percent: favorite.percent };
}

/** "POR 85%", "Even". */
export const favoriteText = ({ code, percent }: Favorite): string => (code === "Even" ? code : `${code} ${percent}%`);

/** What the tile's number is. `none`: a game that never had one, or has none yet. */
export type BoardKind = "sealed" | "live" | "projected" | "none";

export type BoardSide = {
  teamId: string;
  record: string | null;
  score: number | null;
  /** The length of its line; 0 without a number. */
  chance: number;
  color: string;
  lost: boolean;
};

export type Board = {
  kind: BoardKind;
  percent: number | null;
  /** The side the tile names, or the first words where there is no number. */
  code: string;
  caption: string;
  /** "Final, OT", "3rd 5:57", "4:30 PM PST". */
  headline: string;
  /** The game's day, as a link. */
  day: { href: string; label: string } | null;
  /** After the day, or on its own. */
  sub: string;
  /** Beside a live estimate: the number sealed before tip. */
  before: Favorite | null;
  away: BoardSide;
  home: BoardSide;
};

/** Beyond a tip by this, a game still marked as not started is one whose score did not load. */
const LATE_START_MS = 20 * 60_000;

/** A game whose tip has passed without a score having loaded. */
export function scoreMissing(game: Pick<DayGame, "status" | "tipUtc">, nowIso: string): boolean {
  return game.status === "scheduled" && Date.parse(nowIso) - Date.parse(game.tipUtc) > LATE_START_MS;
}

/** The shown number is a morning seal of a version that also seals in the hour before tip. */
function onEarlierSeal(game: DayGame): boolean {
  const { forecast } = game;
  if (forecast?.source !== "sealed" || forecast.sealKind === "final") return false;
  return game.sealRows.some((row) => row.modelVersion === forecast.modelVersion && row.sealKind !== undefined);
}

/**
 * A game that tipped without the final seal its forecast's version makes, so it is scored on an
 * earlier one. `game.noFinalSeal` says this of today's published model only; an older game's
 * number is another version's.
 */
export function lacksFinalSeal(game: DayGame): boolean {
  return !game.finalSealUnknown && (game.status === "in-progress" || game.status === "final") && onEarlierSeal(game);
}

/**
 * A game that tipped without a seal in these data has no number, whatever provisional one it still
 * carries: nobody sealed it, so neither it nor an estimate built on it is shown. Whether it was
 * missed is for `knownSeals` (day-wall.ts) to say first: a copy from before the tip cannot know.
 */
export function withoutUnsealed(game: DayGame): DayGame {
  const tipped = game.status === "in-progress" || game.status === "final";
  if (!tipped || game.forecast?.source === "sealed") return game;
  return { ...game, forecast: null, projection: null, inGameHomeProbability: null, absences: null };
}

/** Which seal the shown number is, in the words under the tile. */
function sealWords(game: DayGame): string {
  if (!onEarlierSeal(game)) return "sealed";
  return game.forecast?.sealKind === "reissued" ? "reissued seal" : "morning seal";
}

function tile(game: DayGame): Pick<Board, "kind" | "percent" | "code" | "caption"> {
  if (game.missed) return { kind: "none", percent: null, code: "Missed,", caption: "no seal before tip" };
  if (game.beforeRecord) return { kind: "none", percent: null, code: "No number,", caption: "before the record" };
  const of = (chance: number, kind: BoardKind, caption: string) => ({ kind, ...favoriteOf(chance, game.homeId, game.awayId), caption });
  if (game.status === "in-progress" && game.inGameHomeProbability !== null) return of(game.inGameHomeProbability, "live", "live estimate");
  if (game.projection) return of(game.projection.homeWinProbability, "projected", "projection");
  const { forecast } = game;
  if (!forecast) {
    if (game.status === "scheduled") return { kind: "none", percent: null, code: "No number", caption: "yet" };
    const off = game.status === "postponed" || game.status === "canceled";
    return { kind: "none", percent: null, ...(off ? { code: "No number,", caption: "not sealed" } : { code: "Not in this copy", caption: "" }) };
  }
  if (forecast.source === "provisional") return of(forecast.homeWinProbability, "projected", "provisional");
  const words = sealWords(game);
  const shown = of(forecast.homeWinProbability, "sealed", words);
  if (game.status !== "final" || game.sealedFavoriteWon === null || game.finalSealUnknown || shown.code === "Even") return shown;
  return { ...shown, caption: `${words}, ${game.sealedFavoriteWon ? "won" : "lost"}` };
}

/** The gray line by the clock before a game tips: when it is sealed, or that it was. */
function sealTime(game: DayGame, today: boolean): string {
  const { forecast } = game;
  const tip = formatClockPt(game.tipUtc);
  if (!forecast || forecast.source === "provisional") return today ? `Seal due by ${tip}` : `seal due by ${tip}`;
  if (forecast.sealKind !== "final" || !forecast.issuedAt) return `Final seal due by ${tip}`;
  return `Sealed at ${formatClockPt(forecast.issuedAt)}`;
}

export function gameBoard(input: {
  game: DayGame;
  /** "17–12" by team ID. */
  records: Readonly<Record<string, string | null>>;
  /** The colors the two wear against each other. */
  pair: ChartPair;
  todayEtDate: string;
  nowIso: string;
  /** Overtimes, where the stored line knows them and the scoreboard's words do not. */
  overtimes?: number;
}): Board {
  const { game, records, pair, todayEtDate, nowIso } = input;
  const today = game.etDate === todayEtDate;
  const shown = tile(game);
  const scored = (game.status === "final" || game.status === "in-progress") && game.homeScore !== null && game.awayScore !== null;
  const chance =
    shown.kind === "none"
      ? null
      : splitPercents(
          shown.kind === "live" ? game.inGameHomeProbability! : (game.projection ?? game.forecast)!.homeWinProbability,
        );
  const side = (key: "away" | "home"): BoardSide => {
    const teamId = key === "home" ? game.homeId : game.awayId;
    const own = key === "home" ? game.homeScore : game.awayScore;
    const other = key === "home" ? game.awayScore : game.homeScore;
    return {
      teamId,
      record: records[teamId] ?? null,
      score: scored ? own : null,
      chance: chance ? chance[key] : 0,
      color: pair[key].color,
      lost: game.status === "final" && scored && own! < other!,
    };
  };
  const label = `${formatWeekday(game.etDate)}, ${formatShortDay(game.etDate)}`;
  const day = { href: dayHref(game.etDate, todayEtDate), label };
  const when = `, ${formatTimePt(game.tipUtc)}`;
  const base = { ...shown, before: null, away: side("away"), home: side("home") };
  switch (game.status) {
    case "final": {
      const count = input.overtimes ?? 0;
      const overtime = overtimeOf(game) ?? (count > 0 ? (count === 1 ? "OT" : `${count}OT`) : null);
      return { ...base, headline: overtime ? `Final, ${overtime}` : "Final", day, sub: when };
    }
    case "in-progress": {
      const headline = leadClock(game);
      const { forecast } = game;
      if (shown.kind !== "live" || !forecast) return { ...base, headline, day, sub: when };
      return {
        ...base,
        headline,
        day: null,
        sub: "Sealed before tip",
        before: favoriteOf(forecast.homeWinProbability, game.homeId, game.awayId),
      };
    }
    case "postponed":
    case "canceled":
      return { ...base, headline: game.status === "postponed" ? "Postponed" : "Canceled", day, sub: `, was ${formatClockPt(game.tipUtc)}` };
    default: {
      const headline = formatTimePt(game.tipUtc);
      if (scoreMissing(game, nowIso)) return { ...base, headline, day, sub: ", score not loaded" };
      return today ? { ...base, headline, day: null, sub: sealTime(game, true) } : { ...base, headline, day, sub: `, ${sealTime(game, false)}` };
    }
  }
}

/** The board as it stood at a moment the reader points at. The number is the live estimate, whatever the tile was. */
export function boardAt(board: Board, moment: GameMoment): Board {
  const { homePercent, awayPercent } = moment;
  const favorite: Favorite =
    homePercent === awayPercent
      ? { code: "Even", percent: 50 }
      : homePercent > awayPercent
        ? { code: teamDisplay(board.home.teamId).code, percent: homePercent }
        : { code: teamDisplay(board.away.teamId).code, percent: awayPercent };
  return {
    ...board,
    kind: "live",
    ...favorite,
    caption: "live estimate",
    headline: moment.clock,
    away: { ...board.away, score: moment.away, chance: awayPercent, lost: false },
    home: { ...board.home, score: moment.home, chance: homePercent, lost: false },
  };
}

/** A game the records count: the NBA Cup final and the postseason are in no team's record. */
const counts = (game: Pick<SeasonGame, "kind">) => game.kind === "regular";

/**
 * Both teams' regular-season records with every result through the game's date, the game itself
 * included once it is final: the store's, and the scoreboard's for a final the store does not
 * have yet.
 */
export function recordsAt(
  storeGames: readonly SeasonGame[],
  dayGames: ReadonlyArray<Pick<DayGame, "id" | "status" | "homeScore" | "awayScore">>,
  game: Pick<DayGame, "etDate" | "homeId" | "awayId">,
): Record<string, string> {
  const finals = new Map(dayGames.filter((row) => row.status === "final" && row.homeScore !== null).map((row) => [row.id, row]));
  const games = storeGames.filter(counts).map((row) => {
    const fresh = row.status === "final" ? undefined : finals.get(row.id);
    return fresh ? { ...row, status: "final" as const, homeScore: fresh.homeScore, awayScore: fresh.awayScore } : row;
  });
  const lines = recordsThrough(games, game.etDate);
  return Object.fromEntries([game.awayId, game.homeId].map((id) => [id, formatRecord(lines[id].wins, lines[id].losses)]));
}

const ROUNDS: Record<PlayoffRound, string> = {
  "first-round": "Playoffs, first round.",
  "conference-semifinal": "Playoffs, conference semifinals.",
  "conference-final": "Playoffs, conference finals.",
  finals: "NBA Finals.",
};

/** Where a playoff series stands, and 548's chance for it when the season forecast has the series. */
function seriesFact(game: DayGame): string | null {
  const { series } = game;
  if (!series) return game.seriesSummary;
  const { homeWins, awayWins } = series;
  const name = (home: boolean) => teamDisplay(home ? game.homeId : game.awayId).shortName;
  const standing =
    homeWins === awayWins
      ? homeWins === 0
        ? "The series starts here"
        : `The series is tied ${homeWins}–${awayWins}`
      : `The ${name(homeWins > awayWins)} lead ${Math.max(homeWins, awayWins)}–${Math.min(homeWins, awayWins)}`;
  if (homeWins === 4 || awayWins === 4) return `The ${name(homeWins > awayWins)} won the series ${Math.max(homeWins, awayWins)}–${Math.min(homeWins, awayWins)}`;
  const favorite = favoriteOf(series.homeWinsSeries, game.homeId, game.awayId);
  return `${standing}. 548's chance to win it: ${favorite.code === "Even" ? "even" : favoriteText(favorite)}`;
}

/** Why a game has no number, in place of the sections that explain one. */
export function noForecastText(game: Pick<DayGame, "missed" | "beforeRecord" | "status">): string {
  if (game.missed) {
    return "This game tipped before a forecast was sealed, so there is no number for it. It counts as missed in the record and is never filled in afterwards.";
  }
  if (game.beforeRecord) return "This game tipped before the first forecast was sealed, so it has no number and is not in the record.";
  if (game.status === "postponed") return "This game was postponed before it was sealed. No game is sealed before the day it is played.";
  if (game.status === "canceled") return "This game was canceled before it was sealed, so it has no number.";
  if (game.status !== "scheduled") return "This copy of 548's data is from before the game tipped, so its seals are not in it.";
  return "No forecast is available for this game yet.";
}

/** A line under the board. `lead` prints in ink. */
export type Fact = { lead: string | null; text: string };

const place = (game: Pick<DayGame, "extras">): string | null =>
  [game.extras?.venue, game.extras?.city].filter(Boolean).join(", ") || null;

/** "Played at Fiserv Forum, Milwaukee, WI." for the quiet part of a final's page. */
export function placeLine(game: Pick<DayGame, "extras" | "neutral" | "status">): string | null {
  const where = place(game);
  if (!where) return game.neutral ? "On a neutral court." : null;
  return `${game.status === "final" ? "Played at" : "At"} ${where}${game.neutral ? ", a neutral court" : ""}.`;
}

/** What a reader should know about this game before reading its number, most important first. */
export function gameFacts(game: DayGame): Fact[] {
  const facts: Fact[] = [];
  const { forecast, projection } = game;
  if (game.kind === "cup-final") facts.push({ lead: "NBA Cup final.", text: "It counts in no team's record." });
  if (game.kind === "play-in") facts.push({ lead: "Play-in game.", text: "" });
  if (game.kind === "playoff") {
    const standing = seriesFact(game);
    facts.push({ lead: game.round ? ROUNDS[game.round] : "Playoffs.", text: standing ? `${standing.replace(/\.$/, "")}.` : "" });
  }
  const ahead = game.status === "scheduled";
  const where = place(game);
  if (ahead && (where || game.extras?.broadcast)) {
    const parts = [where ? `${where}${game.neutral ? ", a neutral court" : ""}` : game.neutral ? "Neutral court" : null, game.extras?.broadcast ? `On ${game.extras.broadcast}` : null];
    facts.push({ lead: null, text: `${parts.filter(Boolean).join(". ")}.` });
  } else if (game.neutral) facts.push({ lead: "Neutral court.", text: where ? `${where}.` : "" });

  if (game.missed) return facts;
  if (game.status === "postponed" || game.status === "canceled") {
    if (forecast) facts.push({ lead: null, text: "The seal stays as it was written." });
  }
  if (projection) {
    const [lead, ...rest] = (projection.withInjuries ? PROJECTION_WITH_INJURIES_LABEL : PROJECTION_LABEL).split(" ");
    facts.push({ lead, text: rest.join(" ") });
  }
  if (!forecast) return facts;
  if (forecast.source === "provisional") {
    facts.push({ lead: "Provisional, not sealed yet.", text: "From the latest ratings and published absences. The seal replaces it, and it is never scored." });
  }
  if (lacksFinalSeal(game)) {
    const seal = forecast.sealKind === "reissued" ? "its reissued morning seal" : "its morning seal";
    facts.push({ lead: "No final seal.", text: `None was made in the hour before tip, so the game is scored on ${seal}${forecast.issuedAt ? ` of ${formatTimePt(forecast.issuedAt)}` : ""}.` });
  } else if (game.finalSealUnknown) {
    facts.push({ lead: "From before tip.", text: "548's data here were written before the game tipped, so its final seal may be missing." });
  } else if (forecast.source === "sealed" && forecast.sealKind === "reissued" && ahead) {
    facts.push({ lead: "Reissued.", text: "The morning seal was made before a usable injury report arrived, so it was issued again. Both stay in the ledger." });
  }
  if (forecast.inputsIncomplete) facts.push({ lead: "Incomplete inputs.", text: "An earlier result was missing from the seal's ratings. It still counts." });
  if (forecast.absencePoints === null) {
    facts.push({ lead: "Before injuries.", text: `This number is ${versionShort(forecast.modelVersion)}'s, which does not account for injuries.` });
  } else if (forecast.availabilityMissing) {
    facts.push({ lead: "No injury report.", text: "None under 24 hours old was available, so nobody is counted out." });
  }
  return facts;
}
