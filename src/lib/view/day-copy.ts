// The sentences and labels of a day page, computed from the day so that they stay true in every
// state: none, one or fifteen games, nothing sealed yet, some live, all final, postponed, before
// the record began. No new numbers: counts of games and the numbers shown beside them. Pure;
// tests in tests/view-day-page.test.ts. Claims follow docs/claims-ledger.md: no sentence here
// says that every game is sealed, and only scored finals are counted for or against 548.

import { formatClockPt, formatLongDay, formatShortDay, formatTimePt, formatWeekday, pacificZoneOfDay } from "@/lib/utils/dates";
import { surname } from "@/lib/utils/injuries";
import type { DayGame, DayKind, DayView } from "@/lib/view/day";
import { DAY_MOVE_POINTS, dayName } from "@/lib/view/day-moves";
import { daySummary, teamPlace, type DaySummary } from "@/lib/view/day-summary";
import { OUT_DEFINITION, OUT_STATUS_WORDS, TILE_DEFINITION } from "@/lib/view/how-to-read";
import type { AbsenceSide, AbsenceSides } from "@/lib/view/injuries";
import { livePeriod, livePeriodAndClock } from "@/lib/view/live-clock";
import { teamDisplay } from "@/lib/view/teams";

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen"];

/** "Ten" at the head of a sentence; a figure past fifteen, more than an NBA day holds. */
export const countWord = (count: number): string => WORDS[count] ?? String(count);
const plural = (count: number, one: string) => (count === 1 ? one : `${one}s`);
/** "Ten games", "One game". */
export const gamesTitle = (count: number): string => `${countWord(count)} ${plural(count, "game")}`;

/** "Monday, December 21" at a desk; "Monday, Dec 21" on a phone. */
export const dayTitleShort = (etDate: string): string => `${formatLongDay(etDate).split(",")[0]}, ${formatShortDay(etDate)}`;
const weekdayName = (etDate: string) => formatLongDay(etDate).split(",")[0];
/** "Mon, Dec 21, 4:30 PM PST". */
export const dayAndTime = (game: Pick<DayGame, "etDate" | "tipUtc">): string =>
  `${formatWeekday(game.etDate)}, ${formatShortDay(game.etDate)}, ${formatTimePt(game.tipUtc)}`;

/** A team by its place, "Brooklyn"; the two in Los Angeles by name, or a sentence could mean either. */
function placeName(teamId: string): string {
  const place = teamPlace(teamId);
  return place === "Los Angeles" || place === "LA" ? `the ${teamDisplay(teamId).shortName}` : place;
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export type DayNote = { lead: string; rest: string };

/** How the finals went for 548's favorites: "Favorites won 5 of 8." and the biggest miss. Null without a favorite to judge. */
export function resultsNote(summary: Pick<DaySummary, "scored" | "decided" | "favoritesWon">, over = true): DayNote | null {
  const { scored, decided, favoritesWon: won } = summary;
  if (decided === 0) return null;
  const have = over ? "won" : "have won";
  const miss = scored.filter((row) => row.upset).sort((a, b) => (b.brier ?? 0) - (a.brier ?? 0))[0];
  const lead =
    decided === 1
      ? won === 1
        ? over
          ? "The favorite won."
          : "The first favorite won."
        : over
          ? "The favorite lost."
          : "The first favorite lost."
      : won === 0
        ? decided === 2
          ? "Both favorites lost."
          : `All ${countWord(decided).toLowerCase()} favorites lost.`
        : won < decided
          ? `Favorites ${have} ${won} of ${decided}.`
          : decided === 2
            ? `Both favorites ${have}.`
            : `All ${countWord(decided).toLowerCase()} favorites ${have}.`;
  if (!miss?.favorite) return { lead, rest: "" };
  const winner = miss.homeWon ? miss.game.homeId : miss.game.awayId;
  const what = `sealed at ${miss.favorite.percent}% and beaten by ${placeName(winner)}.`;
  const favorite = placeName(miss.favorite.teamId);
  return { lead, rest: decided === 1 ? `${capital(favorite)} was ${what}`.replace(/^The (\w+) was/, "The $1 were") : `The biggest miss was ${favorite}, ${what}` };
}

type NoteView = Pick<DayView, "games" | "kind" | "etDate">;

const LATER_DAY = "Projections, never scored. 548 aims to seal each game on its day.";
const NO_LATER_GAMES = "The schedule has no later games this season.";

/** What a day with nothing over and nothing on says about its numbers. */
function numbersNote(ahead: readonly DayGame[], kind: DayKind): string {
  if (kind === "past") return "";
  if (kind === "future") return ahead.some((game) => game.projection) ? LATER_DAY : "";
  const sealed = ahead.filter((game) => game.forecast?.source === "sealed");
  const provisional = ahead.filter((game) => game.forecast?.source === "provisional").length;
  if (sealed.length === 0) return provisional > 0 ? "Not sealed yet: until the morning run, the numbers are provisional and never scored." : "";
  const again = sealed.some((game) => game.forecast?.sealKind !== "final") ? "Sealed this morning. 548 aims to seal each again in the hour before tip." : "Sealed in the hour before tip.";
  return provisional > 0 ? `${again} ${countWord(provisional)} ${provisional === 1 ? "is" : "are"} not sealed yet.` : again;
}

/** "One is postponed.", for whatever the rest of the day does; and the games that tipped with no seal, unless the note is about them already. */
function stoppedNote(games: readonly DayGame[], sayMissed = true): string {
  const said = (status: DayGame["status"], word: string) => {
    const count = games.filter((game) => game.status === status).length;
    return count === 0 ? null : `${countWord(count)} ${count === 1 ? "is" : "are"} ${word}.`;
  };
  const missed = sayMissed ? games.filter((game) => game.missed).length : 0;
  const missedNote = missed === 0 ? null : `${countWord(missed)} tipped without a seal and ${missed === 1 ? "counts" : "count"} as missed.`;
  return [missedNote, said("postponed", "postponed"), said("canceled", "canceled")].filter(Boolean).join(" ");
}

/** Finals left out of the count because the copy of the data is older than their tip. */
function uncountedNote(finals: readonly DayGame[]): string {
  const count = finals.filter((game) => game.finalSealUnknown).length;
  if (count === 0) return "";
  return `${countWord(count)} ${count === 1 ? "final is" : "finals are"} not counted: ${count === 1 ? "its last seal" : "their last seals"} may be missing from this older copy of the data.`;
}

/**
 * The day in a sentence or two; the first is bold. `next` is the next day with games, for a day
 * without any.
 */
export function dayNote(view: NoteView, next: { etDate: string; games: number; firstTipUtc: string } | null = null): DayNote {
  const { games, kind, etDate } = view;
  if (games.length === 0) {
    const rest = next
      ? `${countWord(next.games)} on ${daysAway(etDate, next.etDate)}, ${next.games === 1 ? "at" : "from"} ${formatTimePt(next.firstTipUtc)}.`
      : NO_LATER_GAMES;
    return { lead: kind === "today" ? "No games today." : "No games.", rest };
  }
  const of = (status: DayGame["status"]) => games.filter((game) => game.status === status);
  const [live, ahead, finals] = [of("in-progress"), of("scheduled"), of("final")];
  const stopped = stoppedNote(games);
  const join = (...parts: string[]) => parts.filter(Boolean).join(" ");
  const over = live.length === 0 && ahead.length === 0;

  const results = resultsNote(daySummary(games), over);
  if (results) return { lead: results.lead, rest: join(results.rest, uncountedNote(finals), stopped) };

  if (live.length > 0) {
    const still = ahead.length > 0 ? `${countWord(ahead.length)} still to tip.` : "";
    return { lead: `${gamesTitle(live.length)} on now.`, rest: join(still, uncountedNote(finals), stopped) };
  }
  if (finals.length > 0 && over) {
    const why = finals.every((game) => game.beforeRecord)
      ? `${finals.length === 1 ? "It" : "They"} tipped before the first seal, so ${finals.length === 1 ? "it was" : "they were"} never in the record.`
      : finals.every((game) => game.missed)
        ? `Tipped before a seal, so ${finals.length === 1 ? "it counts" : "they count"} as missed.`
        : finals.some((game) => game.finalSealUnknown)
          ? `${finals.length === 1 ? "Its last seal" : "Their last seals"} may be missing from this older copy of the data, so no favorite is counted.`
          : finals.every((game) => game.forecast?.source === "sealed")
          ? "548 had it even, so there was no favorite."
          : "";
    return { lead: `${countWord(finals.length)} ${plural(finals.length, "final")}.`, rest: join(why, stoppedNote(games, !finals.every((game) => game.missed))) };
  }
  if (ahead.length > 0) {
    const first = ahead.reduce((soonest, game) => (Date.parse(game.tipUtc) < Date.parse(soonest) ? game.tipUtc : soonest), ahead[0].tipUtc);
    // Nothing has started: the count and the first tip. Later in the day the finals speak instead.
    const lead = kind === "past" ? `${gamesTitle(ahead.length)} not played.` : `${gamesTitle(ahead.length)}, ${ahead.length === 1 ? "at" : "from"} ${formatClockPt(first)} ${pacificZoneOfDay(etDate)}.`;
    return { lead, rest: join(numbersNote(ahead, kind), stopped) };
  }
  // Nothing left but games that will not be played: "One game, postponed."
  const [{ status }] = games;
  return games.every((game) => game.status === status) ? { lead: `${gamesTitle(games.length)}, ${status}.`, rest: "" } : { lead: `${gamesTitle(games.length)}.`, rest: stopped };
}

/**
 * The last game day before today's, for a line that opens with that day as a link: "Sunday"
 * then ": favorites won 7 of 10." and, for the footnote, the biggest miss after it.
 */
export function lastNight(summary: DaySummary, etDate: string, today: string): { day: string; short: string; full: string } | null {
  const note = resultsNote(summary);
  if (!note) return null;
  const said = `: ${note.lead.charAt(0).toLowerCase()}${note.lead.slice(1)}`;
  return { day: dayName(etDate, today), short: said, full: note.rest ? `${said} ${note.rest}` : said };
}

/** "Friday" within a week of the day shown, "Friday, Dec 25" beyond. */
function daysAway(from: string, to: string): string {
  const days = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
  return days > 0 && days < 7 ? weekdayName(to) : dayTitleShort(to);
}

/** A live game's clock over the big matchup: "3rd 5:57", "Halftime", "End of 1st". */
export const leadClock = (game: Pick<DayGame, "statusDetail">): string => capital(livePeriodAndClock(game.statusDetail)) || "Live";

/** The same under a small one: "3rd 5:57", "Half", "End 1st". */
export function tileClock(game: Pick<DayGame, "statusDetail">): string {
  const period = livePeriod(game.statusDetail);
  return period === "Half" || period.startsWith("End") ? period : livePeriodAndClock(game.statusDetail) || period;
}

/** "OT", "2OT" for a final that went past regulation; null otherwise. */
export function overtimeOf(game: Pick<DayGame, "statusDetail">): string | null {
  return /(\d*OT)\s*$/i.exec(game.statusDetail.trim())?.[1].toUpperCase() ?? null;
}

/** A side's points below this are nobody a reader would miss. */
const MISSED_POINTS = 0.4;

/**
 * Who a side is without: at most two players listed out or doubtful, or counted out because they
 * missed the last game, the most costly first. "TOR without Leonard, Barnes". A doubtful one says
 * so, a questionable one is named only when nobody is surer to be missing, and a side is never
 * called healthy: the report may not say so yet.
 */
export function missingLine(side: AbsenceSide): string {
  const { code } = teamDisplay(side.teamId);
  const ranked = [...side.players].filter((player) => player.points !== null).sort((a, b) => b.points! - a.points!);
  const sure = ranked.filter((player) => player.status === "O" || player.status === "D" || player.status === null);
  const worth = sure.filter((player) => player.points! >= MISSED_POINTS).slice(0, 2);
  const named = worth.length > 0 ? worth : sure.slice(0, 1);
  if (named.length > 0) {
    return `${code} without ${named.map((player) => `${surname(player.name)}${player.status === "D" ? " (doubtful)" : ""}`).join(", ")}`;
  }
  const doubt = ranked.filter((player) => player.status === "Q").slice(0, 2);
  if (doubt.length > 0) return `${code}: ${doubt.map((player) => surname(player.name)).join(", ")} questionable`;
  return `${code}: nobody listed out`;
}

/** Both sides, visitors first; null for a number without the injury term. */
export const missingLines = (sides: AbsenceSides | null): string[] | null => (sides ? [missingLine(sides.away), missingLine(sides.home)] : null);

/** What a chance drawn through a game is, and is not: on every page that draws one. */
export const LINE_DEFINITION =
  "The line is an estimate from the score and the time left, worked out from ESPN's play-by-play. It was not a forecast issued during the game, it is never scored, and it has been checked at the ends of quarters only.";

/** In the chart's place for a reader without scripts: a live line arrives after the page does. */
export const LINE_NEEDS_SCRIPT = "The minute-by-minute line needs JavaScript. The score and the chance above do not.";

export type DayDefinition = { term: string; text: string };

/** "How to read these games": only the marks this day uses. The tile's and the "Out" entry are the site's own (how-to-read.ts). */
export function dayDefinitions(use: {
  /** A game with a line, or one that will have it. */
  line: boolean;
  hill: boolean;
  market: string | null;
  out: boolean;
  moved: boolean;
  lead: boolean;
}): DayDefinition[] {
  const items: DayDefinition[] = [];
  if (use.line) {
    items.push({
      term: "Field",
      text: `A game from tip to end. The more of a team's color, the better its chance at that moment. ${LINE_DEFINITION} Gray is time still to play.`,
    });
  }
  if (use.hill) {
    items.push({
      term: "Hill",
      text: "Every margin a game can land on, the likeliest highest, split at even: each team's share of the color is its chance.",
    });
  }
  items.push({ term: "Tile", text: TILE_DEFINITION });
  if (use.market) {
    items.push({
      term: "Market",
      text: `The ${use.market} moneyline via ESPN, vig removed. Beside finals only, for reference, never as advice.`,
    });
  }
  if (use.out) {
    items.push({ term: "Out", text: `${OUT_DEFINITION} Q is ${OUT_STATUS_WORDS.Q}, D ${OUT_STATUS_WORDS.D}.` });
  }
  if (use.moved) {
    items.push({
      term: "Moved",
      text: `Teams whose chance to make the playoffs changed by ${DAY_MOVE_POINTS} points or more. Their own game stands beside the change; other results and new injuries move it too.`,
    });
  }
  if (use.lead) {
    items.push({
      term: "The game at the top",
      text: "Of the games being played, the first to have tipped. With none on, the next to tip. After the last final, the one 548's seal missed by most.",
    });
  }
  return items;
}
