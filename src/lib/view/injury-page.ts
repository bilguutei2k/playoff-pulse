// The injuries page: the points each side is missing in the next two days of games, a block a
// player, then the chance those absences cost, then every player listed. Wording, grouping and
// order only: statuses and reasons are the NBA report's, points and chances are the model's as
// published, and the "healthy" chance is priced in src/lib/season/healthy-chance.ts.
//
// Where a player comes from. A team's published list covers its next game only. For a second
// game inside the two days, the players are the ones the projection itself counts
// (`drivers`), with the reason from the team's list or the published current absences.

import type { StatusCode } from "@/lib/season/availability";
import { addDays, daysBetween } from "@/lib/season/dates";
import { healthyHomeChance } from "@/lib/season/healthy-chance";
import type { GameProjection, ProjectionsFile, TeamInjuriesFile, TeamInjuryList } from "@/lib/season/projections";
import type { LiveState, PublishedAbsence, SeasonGame } from "@/lib/season/types";
import {
  formatClockPt,
  formatDateTimePt,
  formatLongDay,
  formatTimePt,
  formatWeekday,
  reportInstant,
} from "@/lib/utils/dates";
import { displayName, STATUS_LABELS, surname } from "@/lib/utils/injuries";
import { splitPercents } from "@/lib/view/card";
import { textWidth } from "@/lib/view/charts/text";
import { listPoints } from "@/lib/view/injury-report";
import { reportReason, type StatusFilterKey } from "@/lib/view/players";
import { teamDisplay } from "@/lib/view/teams";

/** Fewest points that get a block: less prints as 0 or "<0.1" in the list. */
const LEAST_BLOCK = 0.05;
/** Days of games shown side by side. */
const DAYS = 2;
/** Rows in "Chance lost to injuries". */
const MOST_CHANCES = 10;

export type InjuryPerson = {
  key: string;
  athleteId: string | null;
  /** "Kyrie Irving". */
  name: string;
  /** "Out", "Out, last report", "Missed last 4". */
  label: string;
  /** Out on a report. Everyone else may still play, so his mark is hollow. */
  certain: boolean;
  /** The report's reason, or that no report lists him. */
  reason: string;
  points: number;
  /** "−2.3", "<0.1" or "0". */
  pointsText: string;
  /** "Stepped away (Nov 6) · not expected back"; null for everyone else. */
  back: string | null;
  filter: StatusFilterKey;
};

export type Filing =
  /** On the report covering this game. */
  | "filed"
  /** The report covering this game says his team has not submitted. */
  | "not-submitted"
  /** The team is not on the report, which means nobody is listed. */
  | "not-listed"
  /** No report covers this game yet. */
  | "no-report"
  /** The team's list for this game is not published. */
  | "unpublished";

export type InjurySide = {
  teamId: string;
  /** "Warriors". */
  name: string;
  points: number;
  /** "8.7". */
  total: string;
  people: InjuryPerson[];
  filing: Filing;
  /** What this list is, when that needs saying. */
  note: string | null;
};

export type InjuryGame = {
  gameId: string;
  etDate: string;
  tipUtc: string;
  /** "7:30 PM", under a head or in a sentence that says the zone. */
  time: string;
  /** "7:30 PM PST". */
  timeZoned: string;
  /** "Mavericks at Warriors". */
  title: string;
  /** "NBA report of Monday, 8:30 PM PST", "No report for this game yet". */
  source: string;
  away: InjurySide;
  home: InjurySide;
};

export type InjuryDay = {
  etDate: string;
  /** "Tuesday", or with its date when that is more than six days away. */
  title: string;
  /** Which report counts, and `narrow` where a phone needs fewer words. */
  note: { text: string; narrow?: string };
  /** Most points missing first. */
  games: InjuryGame[];
  /** The day's games that are not above, because they have started or are postponed. */
  rest: { text: string; games: boolean } | null;
};

/** A team that plays on neither day, with its list for its next game. */
export type InjuryOther = {
  gameId: string;
  /** "vs Pistons, Friday". */
  when: string;
  /** The same, shorter: "vs DET, Fri". */
  whenShort: string;
  timeZoned: string;
  source: string;
  title: string;
  side: InjurySide;
};

export type ChanceLost = {
  gameId: string;
  teamId: string;
  /** "at Pelicans, Wednesday". */
  game: string;
  /** "at NOP, Wed". */
  gameShort: string;
  /** Whole percents, as the site prints a game's two sides. */
  now: number;
  healthy: number;
};

export type InjuryListPlayer = Pick<InjuryPerson, "athleteId" | "name" | "label" | "certain" | "reason" | "back" | "filter" | "pointsText"> & {
  key: string;
  teamId: string;
  /** How long the season odds count him out: "7 more games", "the rest of the season"; null when they do not. */
  out: string | null;
};

export type InjuryListTeam = {
  teamId: string;
  /** "Next game vs Pistons, Friday, 4:00 PM PST"; null without one. */
  next: string | null;
  gameId: string | null;
  /** The list's source and filing, as a sentence. */
  source: string;
  total: string;
};

export type InjuryScale = { span: number; ticks: number[] };

export type InjuryPage = {
  days: InjuryDay[];
  others: InjuryOther[];
  /** One scale for every bar on the page, so all of them compare. */
  scale: InjuryScale;
  /** Null when projections are not published; empty when injuries cost nobody a whole percent. */
  chances: ChanceLost[] | null;
  /** Everyone on every team's list for its next game, most points first. */
  players: InjuryListPlayer[];
  teams: InjuryListTeam[];
};

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const weekday = (etDate: string) => formatLongDay(etDate).split(",")[0];

/** "Tuesday"; "Thursday, February 25" when more than six days away or past, where a weekday alone could be another week's. */
export function dayTitle(etDate: string, today: string): string {
  const away = daysBetween(today, etDate);
  return away >= 0 && away <= 6 ? weekday(etDate) : formatLongDay(etDate);
}

/**
 * When a report was issued: "Monday, 8:30 PM PST". The NBA stamps it in Eastern time, so one
 * from just after midnight belongs to the evening before. A week or more from the day it is
 * read for, it prints with its date.
 */
export function reportWhen(at: string, etDate: string): string {
  const instant = reportInstant(at);
  const day = at.slice(11, 13) < "03" ? addDays(at.slice(0, 10), -1) : at.slice(0, 10);
  return Math.abs(daysBetween(day, etDate)) <= 6 ? `${weekday(day)}, ${formatTimePt(instant)}` : formatDateTimePt(instant);
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

const missedLabel = (games: number) => (games > 1 ? `Missed last ${games}` : games === 1 ? "Missed last game" : "Not listed");

const FILTER_RANK: Record<StatusFilterKey, number> = { O: 0, D: 1, Q: 2, missed: 3, P: 4 };

type PersonInput = {
  key: string;
  athleteId: string | null;
  name: string;
  status: StatusCode | null;
  /** The status is on the report covering this game, not an earlier one. */
  covering: boolean;
  /** His team has filed for this game, so not being on the report means something. */
  filed: boolean;
  gamesMissed: number;
  reason: string | null;
  points: number;
  back: string | null;
};

function person(input: PersonInput): InjuryPerson {
  const { status, points } = input;
  const word = status === null ? null : STATUS_LABELS[status];
  return {
    key: input.key,
    athleteId: input.athleteId,
    name: displayName(input.name),
    label: word === null ? missedLabel(input.gamesMissed) : input.covering ? word : `${word}, last report`,
    certain: status === "O",
    reason:
      status === null
        ? input.filed
          ? "Not on the report"
          : "Not on a report"
        : (reportReason(input.reason) ?? "No reason given"),
    points,
    pointsText: listPoints(points),
    back: input.back,
    filter: status === null ? "missed" : status === "A" ? "P" : status,
  };
}

/** Most points first; among equals the likeliest to sit first, then by name. */
const inOrder = (people: InjuryPerson[]): InjuryPerson[] =>
  people.sort((a, b) => b.points - a.points || FILTER_RANK[a.filter] - FILTER_RANK[b.filter] || a.name.localeCompare(b.name));

// ---------------------------------------------------------------------------
// One side of one game
// ---------------------------------------------------------------------------

type Absences = ReadonlyMap<string, PublishedAbsence>;
const absenceKey = (teamId: string, athleteId: string | null) => `${teamId}:${athleteId}`;

const FILING: Record<NonNullable<TeamInjuryList["filing"]>, Filing> = {
  filed: "filed",
  "not-yet-submitted": "not-submitted",
  "not-listed": "not-listed",
};

function filingNote(filing: Filing, name: string): string | null {
  if (filing === "not-submitted") return `Until the ${name} submit a list, 548 counts who is out now, mostly players who missed their last game.`;
  if (filing === "not-listed") return `The ${name} are not on this report, which means they list nobody.`;
  return null;
}

/** A team's published list, which covers its next game. */
function sideFromList(list: TeamInjuryList, absences: Absences): InjurySide {
  const name = teamDisplay(list.teamId).shortName;
  const filing: Filing = list.filing ? FILING[list.filing] : "no-report";
  const filed = filing === "filed" || filing === "not-listed";
  const people = list.rows.map((row, index) => {
    // Without a report for this game the last one still names him; the file carries that only when no report covers the day.
    const last = filed ? undefined : absences.get(absenceKey(list.teamId, row.athleteId));
    return person({
      key: `${list.teamId}-${row.athleteId ?? row.name}-${index}`,
      athleteId: row.athleteId,
      name: row.name,
      status: row.status ?? last?.status ?? null,
      covering: row.source === "report",
      filed,
      gamesMissed: row.gamesMissed,
      reason: row.reason ?? last?.reason ?? null,
      points: row.points,
      back: row.notExpectedBack?.label ?? null,
    });
  });
  return {
    teamId: list.teamId,
    name,
    points: list.absencePoints,
    total: list.absencePoints.toFixed(1),
    people: inOrder(people),
    filing,
    note: filingNote(filing, name),
  };
}

/** A side of a game that is not the team's next one: the players the projection counts. */
function sideFromProjection(
  projection: GameProjection,
  which: "home" | "away",
  list: TeamInjuryList | undefined,
  absences: Absences,
): InjurySide {
  const teamId = which === "home" ? projection.homeId : projection.awayId;
  const name = teamDisplay(teamId).shortName;
  const report = projection.basis.kind === "report";
  const filing: Filing = !report ? "no-report" : projection.unfiled[which] ? "not-submitted" : "filed";
  const filed = filing === "filed";
  const people = projection.drivers[which].map((driver, index) => {
    const listed = list?.rows.find((row) => row.athleteId === driver.athleteId);
    const last = absences.get(absenceKey(teamId, driver.athleteId));
    return person({
      key: `${teamId}-${driver.athleteId}-${index}`,
      athleteId: driver.athleteId,
      name: driver.name,
      status: driver.status ?? (filed ? null : (last?.status ?? null)),
      covering: filed,
      filed,
      gamesMissed: last?.gamesMissed ?? listed?.gamesMissed ?? 0,
      reason: (filed ? listed?.reason : last?.reason) ?? listed?.reason ?? last?.reason ?? null,
      points: driver.points,
      back: last?.notExpectedBack?.label ?? listed?.notExpectedBack?.label ?? null,
    });
  });
  const first = list?.nextGame?.etDate;
  const later = first && first < projection.etDate ? `The ${name} play on ${weekday(first)} first. Their full list for this game follows that one.` : null;
  return {
    teamId,
    name,
    points: projection.absencePoints[which],
    total: projection.absencePoints[which].toFixed(1),
    people: inOrder(people),
    filing,
    note: [filingNote(filing, name), later].filter(Boolean).join(" ") || null,
  };
}

/** Projections are not published and the team's list covers another game: nothing to show yet. */
function sideUnpublished(teamId: string): InjurySide {
  const name = teamDisplay(teamId).shortName;
  return { teamId, name, points: 0, total: "–", people: [], filing: "unpublished", note: `No list is published for the ${name} in this game yet.` };
}

function sourceText(basis: GameProjection["basis"] | null, etDate: string): string {
  if (basis?.kind !== "report") return "No report for this game yet";
  const when = reportWhen(basis.reportAt, etDate);
  return basis.stale ? `NBA report of ${when}, the last one that could be read` : `NBA report of ${when}`;
}

// ---------------------------------------------------------------------------
// A day
// ---------------------------------------------------------------------------

type NextGame = Pick<GameProjection, "gameId" | "etDate" | "tipUtc" | "homeId" | "awayId" | "neutral">;

/** Which report a day's bars count, and who has not filed. */
export function dayNote(games: ReadonlyArray<{ basis: GameProjection["basis"] | null; filings: readonly Filing[] }>, etDate: string): InjuryDay["note"] {
  const report = games.map((game) => game.basis).find((basis) => basis?.kind === "report");
  const sides = games.flatMap((game) => game.filings);
  const waiting = sides.filter((filing) => filing === "not-submitted").length;
  if (report?.kind !== "report") {
    return { text: "No report yet, so the last one and the box scores count", narrow: "No report yet, so the last one counts" };
  }
  if (waiting === sides.length) {
    return { text: "No team has filed yet, so the last report and the box scores count", narrow: "No team has filed yet" };
  }
  const on = `On the NBA report of ${reportWhen(report.reportAt, etDate)}${report.stale ? ", the last one that could be read" : ""}`;
  return waiting === 0 ? { text: on } : { text: `${on}. ${waiting} of ${sides.length} teams ${plural(waiting, "has", "have")} not filed yet` };
}

/** The day's games that have no bars: already started, or postponed. */
export function restOfDay(
  dayGames: readonly Pick<SeasonGame, "status" | "tipUtc" | "homeId" | "awayId">[],
  now: number,
  title: string,
): InjuryDay["rest"] {
  const postponed = dayGames.filter((game) => game.status === "postponed");
  const played = dayGames.filter((game) => game.status !== "postponed" && game.status !== "canceled");
  const started = played.filter((game) => game.status !== "scheduled" || Date.parse(game.tipUtc) <= now).length;
  const parts: string[] = [];
  if (started > 0) {
    parts.push(`${started} of ${title}'s ${played.length} games ${plural(started, "has", "have")} started. The players each forecast counted are on its game page.`);
  }
  if (postponed.length > 3) parts.push(`${postponed.length} games are postponed.`);
  else {
    for (const game of postponed) parts.push(`${teamDisplay(game.awayId).shortName} at ${teamDisplay(game.homeId).shortName} is postponed.`);
  }
  return parts.length > 0 ? { text: parts.join(" "), games: started > 0 } : null;
}

// ---------------------------------------------------------------------------
// The bars
// ---------------------------------------------------------------------------

/**
 * The scale every bar shares: 9 points across, more when a team is missing more, always to a
 * whole point, with its ticks on whole points too.
 */
export function injuryScale(most: number): InjuryScale {
  const span = Math.max(9, Math.ceil(most - 1e-9));
  const step = span <= 11 ? 2 : span <= 16 ? 3 : span <= 21 ? 4 : span <= 28 ? 5 : 10;
  return { span, ticks: Array.from({ length: Math.floor(span / step) }, (_, i) => (i + 1) * step) };
}

export type InjuryMark = {
  key: string;
  points: number;
  certain: boolean;
  /** The next block outward is hollow too: the two share one line between them. */
  joined: boolean;
  /** The surname, printed only where the block is wide enough; null when it is too narrow at every width. */
  name: string | null;
  /** What the surname needs, in em of its own size. */
  em: number;
  /** "Kyrie Irving, out, −2.3". */
  tip: string;
  /** The tip opens toward the middle, so that it stays on the page. */
  outer: boolean;
};

/** The most pixels a point ever takes: the bars of a tablet, which run the width of the page. */
const WIDEST_POINT = 95;
/** Free pixels beside a name inside its block; the same number is in v-injuries.css. */
const NAME_ROOM = 8;

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** A side's blocks from the middle outward, most points first. */
export function injuryMarks(side: Pick<InjurySide, "people">, span: number): InjuryMark[] {
  const counted = side.people.filter((row) => row.points >= LEAST_BLOCK);
  let from = 0;
  return counted.map((row, index) => {
    const middle = from + row.points / 2;
    from += row.points;
    const short = surname(row.name);
    const em = Math.ceil(textWidth(short, 100, 700)) / 100;
    return {
      key: row.key,
      points: row.points,
      certain: row.certain,
      joined: !row.certain && index + 1 < counted.length && !counted[index + 1].certain,
      name: row.points * WIDEST_POINT > em * 12 + NAME_ROOM ? short : null,
      em,
      tip: `${row.name}, ${lowerFirst(row.label)}, ${row.pointsText}`,
      outer: middle > span / 2,
    };
  });
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

/** In each game the side its absences hurt more, when that is a whole percent or more; the largest first. */
export function chancesLost(
  projections: readonly GameProjection[],
  state: Pick<LiveState, "ratings" | "params">,
): ChanceLost[] {
  return projections
    .flatMap((projection): Array<{ row: ChanceLost; exact: number }> => {
      const healthyHome = healthyHomeChance(projection, state);
      if (healthyHome === null) return [];
      const atHome = projection.homeWinProbability < healthyHome;
      const side = atHome ? "home" : "away";
      const [teamId, otherId] = atHome ? [projection.homeId, projection.awayId] : [projection.awayId, projection.homeId];
      const word = atHome || projection.neutral ? "vs" : "at";
      const other = teamDisplay(otherId);
      return [
        {
          row: {
            gameId: projection.gameId,
            teamId,
            game: `${word} ${other.shortName}, ${weekday(projection.etDate)}`,
            gameShort: `${word} ${other.code}, ${formatWeekday(projection.etDate)}`,
            now: splitPercents(projection.homeWinProbability)[side],
            healthy: splitPercents(healthyHome)[side],
          },
          exact: Math.abs(healthyHome - projection.homeWinProbability),
        },
      ];
    })
    .filter(({ row }) => row.healthy > row.now)
    .sort((a, b) => b.row.healthy - b.row.now - (a.row.healthy - a.row.now) || b.exact - a.exact)
    .slice(0, MOST_CHANCES)
    .map(({ row }) => row);
}

function outText(absence: PublishedAbsence | undefined): string | null {
  if (!absence) return null;
  if (absence.notExpectedBack) return "Rest of the season";
  const games = Math.max(1, Math.round(absence.expectedGames));
  return `${games} more ${plural(games, "game", "games")}`;
}

export function buildInjuryPage(input: {
  lists: TeamInjuriesFile;
  projections: ProjectionsFile | null;
  state: Pick<LiveState, "absences" | "ratings" | "params">;
  /** The season's schedule, for a day's games that are not among the projections. */
  seasonGames: readonly SeasonGame[];
  /** The time of this response: a game past its tip is no longer a next game. */
  nowIso: string;
  today: string;
}): InjuryPage {
  const { lists, projections, state, seasonGames, today } = input;
  const now = Date.parse(input.nowIso);
  // The schedule can call a game off before the projections and the lists hear of it.
  const off = new Map(seasonGames.flatMap(({ id, status }) => (status === "postponed" || status === "canceled" ? [[id, status] as const] : [])));
  const ahead = (game: Pick<NextGame, "gameId" | "tipUtc">) => Date.parse(game.tipUtc) > now && !off.has(game.gameId);
  const listByTeam = new Map(lists.teams.map((team) => [team.teamId, team]));
  const projectionById = new Map((projections?.games ?? []).map((game) => [game.gameId, game]));
  const absences: Absences = new Map(state.absences.map((row) => [absenceKey(row.teamId, row.athleteId), row]));

  const nextGames = (projections ? projections.games : gamesOfLists(lists)).filter(ahead);
  const dates = [...new Set(nextGames.map((game) => game.etDate))].sort().slice(0, DAYS);

  const sideOf = (game: NextGame, which: "home" | "away"): InjurySide => {
    const teamId = which === "home" ? game.homeId : game.awayId;
    const list = listByTeam.get(teamId);
    if (list?.nextGame?.gameId === game.gameId) return sideFromList(list, absences);
    const projection = projectionById.get(game.gameId);
    return projection ? sideFromProjection(projection, which, list, absences) : sideUnpublished(teamId);
  };
  const basisOf = (game: NextGame) =>
    projectionById.get(game.gameId)?.basis ??
    [game.homeId, game.awayId].map((id) => listByTeam.get(id)).find((list) => list?.nextGame?.gameId === game.gameId)?.basis ??
    null;

  const days = dates.map((etDate): InjuryDay => {
    const title = dayTitle(etDate, today);
    const games = nextGames
      .filter((game) => game.etDate === etDate)
      .map((game) => {
        const away = sideOf(game, "away");
        const home = sideOf(game, "home");
        return {
          basis: basisOf(game),
          game: {
            gameId: game.gameId,
            etDate,
            tipUtc: game.tipUtc,
            time: formatClockPt(game.tipUtc),
            timeZoned: formatTimePt(game.tipUtc),
            title: `${away.name} ${game.neutral ? "vs" : "at"} ${home.name}`,
            source: sourceText(basisOf(game), etDate),
            away,
            home,
          } satisfies InjuryGame,
        };
      });
    return {
      etDate,
      title,
      note: dayNote(games.map(({ basis, game }) => ({ basis, filings: [game.away.filing, game.home.filing] })), etDate),
      games: games
        .map(({ game }) => game)
        .sort((a, b) => b.away.points + b.home.points - (a.away.points + a.home.points) || Date.parse(a.tipUtc) - Date.parse(b.tipUtc)),
      rest: restOfDay(seasonGames.filter((game) => game.etDate === etDate), now, weekday(etDate)),
    };
  });

  const playing = new Set(days.flatMap((day) => day.games.flatMap((game) => [game.away.teamId, game.home.teamId])));
  const others = lists.teams
    .filter((list) => list.nextGame && ahead(list.nextGame) && !playing.has(list.teamId))
    .sort(
      (a, b) =>
        Date.parse(a.nextGame!.tipUtc) - Date.parse(b.nextGame!.tipUtc) ||
        teamDisplay(a.teamId).shortName.localeCompare(teamDisplay(b.teamId).shortName),
    )
    .map((list): InjuryOther => {
      const next = list.nextGame!;
      const opponent = teamDisplay(next.opponentId);
      const side = sideFromList(list, absences);
      const word = next.home ? "vs" : "at";
      return {
        gameId: next.gameId,
        when: `${word} ${opponent.shortName}, ${dayTitle(next.etDate, today)}`,
        whenShort: `${word} ${opponent.code}, ${formatWeekday(next.etDate)}`,
        timeZoned: formatTimePt(next.tipUtc),
        source: sourceText(list.basis, next.etDate),
        title: next.home ? `${opponent.shortName} at ${side.name}` : `${side.name} at ${opponent.shortName}`,
        side,
      };
    });

  const sides = [...days.flatMap((day) => day.games.flatMap((game) => [game.away, game.home])), ...others.map((other) => other.side)];
  const shownIds = new Set(days.flatMap((day) => day.games.map((game) => game.gameId)));

  const everyList = lists.teams.map((list) => ({ list, side: sideFromList(list, absences) }));
  return {
    days,
    others,
    scale: injuryScale(Math.max(0, ...sides.map((side) => side.points))),
    chances: projections ? chancesLost(projections.games.filter((game) => shownIds.has(game.gameId)), state) : null,
    players: everyList
      .flatMap(({ list, side }) =>
        side.people.map(({ points, ...row }) => ({
          points,
          player: { ...row, teamId: list.teamId, out: outText(absences.get(absenceKey(list.teamId, row.athleteId))) } satisfies InjuryListPlayer,
        })),
      )
      .sort((a, b) => b.points - a.points)
      .map(({ player }) => player),
    teams: everyList.map(({ list, side }): InjuryListTeam => {
      const next = list.nextGame;
      return {
        teamId: list.teamId,
        next: next
          ? `${next.home ? "vs" : "at"} ${teamDisplay(next.opponentId).shortName}, ${dayTitle(next.etDate, today)}, ${off.get(next.gameId) ?? formatTimePt(next.tipUtc)}`
          : null,
        gameId: next?.gameId ?? null,
        source: next
          ? [`${sourceText(list.basis, next.etDate)}${side.filing === "not-submitted" ? ", not yet submitted" : ""}.`, side.note].filter(Boolean).join(" ")
          : "No game is scheduled.",
        total: side.total,
      };
    }),
  };
}

/** Each team's next game once, in tip order: what there is when projections are not published. */
function gamesOfLists(lists: TeamInjuriesFile): NextGame[] {
  const seen = new Map<string, NextGame>();
  for (const { teamId, nextGame: next } of lists.teams) {
    if (!next || seen.has(next.gameId)) continue;
    const [homeId, awayId] = next.home ? [teamId, next.opponentId] : [next.opponentId, teamId];
    seen.set(next.gameId, { gameId: next.gameId, etDate: next.etDate, tipUtc: next.tipUtc, homeId, awayId, neutral: false });
  }
  return [...seen.values()].sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.gameId.localeCompare(b.gameId));
}
