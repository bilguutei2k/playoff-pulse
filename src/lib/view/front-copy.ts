// What the site says it is (its tagline, description and share image) and every sentence on
// the front page, in one place, so tests/ratings-claims.test.ts and tests/copy-claims.test.ts
// can hold them to docs/claims-ledger.md. Numbers come from src/lib/view/front-page.ts.

import { ELO_AVERAGE, ELO_PER_POINT } from "@/lib/elo/scale";
import { daysBetween } from "@/lib/season/dates";
import { formatDateTimePt, formatLongDay, formatShortDay, formatTimePt, formatWeekday, pacificZoneOfDay } from "@/lib/utils/dates";
import type { BracketView } from "@/lib/view/bracket";
import type { DayGame } from "@/lib/view/day";
import { finalRow } from "@/lib/view/day-summary";
import type { ForecastExample } from "@/lib/view/front-page";
import { livePeriodAndClock } from "@/lib/view/live-clock";
import { formatRating } from "@/lib/view/odds";
import { formatElo } from "@/lib/view/rating-format";
import type { RatingsView } from "@/lib/view/ratings";
import { teamDisplay } from "@/lib/view/teams";

export const SITE_TAGLINE = "NBA team ratings and forecasts.";

export const SITE_DESCRIPTION =
  "548 rates all 30 NBA teams, at full strength and with current injuries, and forecasts every game, the playoffs and the title. Updated through the day.";

export const SHARE_LINES = {
  title: "NBA ratings and forecasts.",
  detail: "All 30 teams rated, and a forecast for every game.",
} as const;

export const FRONT_TITLE = "NBA ratings";

export const FRONT_STANDFIRST =
  "548 rates all 30 NBA teams and turns those ratings into a forecast for every game, the playoff race and the title.";

/* ---- The skyline ---- */

/** Over the columns: how to read them, and the scale. */
export const SKYLINE_NOTE = `Taller is better. ${ELO_AVERAGE} is average, and ${ELO_PER_POINT} points is one point a game.`;

/** The key's two marks: the solid part of a column and the outlined part above it. */
export const SKYLINE_KEY = { now: "Now, after absences", full: "At full strength" } as const;

/** "Thirty teams". */
export const skylineTitle = (teams: number): string => `${teams === 30 ? "Thirty" : teams} ${teams === 1 ? "team" : "teams"}`;

/** Under a skyline without figures on its lines: the scale has no zero, so the page says where the columns start. */
export const skylineFloor = (floor: number): string => `Columns start at ${floor}`;

/** The skyline in words. The table is its numbers. */
export function skylineLabel({ teams, floor, modeled }: { teams: number; floor: number; modeled: boolean }): string {
  return [
    `${skylineTitle(teams).replace(/ teams?$/, "")} columns, one for each team, in order of rating at full strength.`,
    `The columns start at ${floor}.`,
    modeled ? "Each is filled to the team's rating now, and the outline above it is what its absent players would add." : null,
    "The table below has every number.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** "1367 now, 1559 at full strength": a column's two numbers. */
export const columnNumbers = (elo: number, eloNow: number | null): string => (eloNow === null ? `${elo} at full strength` : `${eloNow} now, ${elo} at full strength`);

/** A table's caption: "548 ratings, teams 1 to 15 of 30, in order of rating at full strength". */
export const tableCaption = (from: number, to: number, of: number): string =>
  `548 ratings, ${from === to ? `team ${from}` : `teams ${from} to ${to}`} of ${of}, in order of rating at full strength`;

/** Under the table: what a reader has to know before comparing two teams, and how old the numbers are. */
export function frontNote({ modeled, pairGap }: Pick<RatingsView, "modeled" | "pairGap">, generatedAt: string): string {
  return [
    "A rating is the model's estimate, not a measurement, and full strength is a hypothetical.",
    modeled ? "Now takes off current absences; a team's next game can count others." : null,
    pairGap === null ? null : `Teams within about ${pairGap} points of each other are not reliably ordered.`,
    "The scale is for reading: game odds are not computed from it.",
    `As of ${formatDateTimePt(generatedAt)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

const RECORD_LEAD = "Game forecasts sealed before tip are scored in public, missed seals counted";

/** Beside the games, wherever they are listed: how the forecasts are kept honest, and no score. */
export function recordLine(scored: number): string {
  if (scored === 0) return `${RECORD_LEAD}. The record starts with the first final.`;
  return `${RECORD_LEAD}: ${scored} ${scored === 1 ? "game" : "games"} under the current model.`;
}

/* ---- The games ---- */

const gamesCount = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;

/** Beside "Today's games": "8 final, 2 live", "10 games, first tip 4:00 PM PST", "10 games, all final". */
export function gamesNote(games: readonly DayGame[]): string {
  const of = (status: DayGame["status"]) => games.filter((game) => game.status === status);
  const some = (value: number, words: string) => (value > 0 ? `${value} ${words}` : null);
  const [live, final, left] = [of("in-progress").length, of("final").length, of("scheduled")];
  const first = left.reduce<string | null>((soonest, { tipUtc }) => (soonest === null || Date.parse(tipUtc) < Date.parse(soonest) ? tipUtc : soonest), null);
  const day =
    first !== null && live + final === 0
      ? [gamesCount(left.length), `${left.length === 1 ? "tip" : "first tip"} ${formatTimePt(first)}`]
      : final > 0 && live + left.length === 0
        ? [gamesCount(final), final === 1 ? "final" : "all final"]
        : [some(final, "final"), some(live, "live"), some(left.length, "to tip")];
  return [...day, some(of("postponed").length, "postponed"), some(of("canceled").length, "canceled")].filter(Boolean).join(", ");
}

/** Beside a day without games. */
export const noGamesNote = (next: string | null): string => (next ? `Next: ${nextDayTitle(next)}` : "The schedule has no later games this season.");

/** Beside the next game day's heading. */
export const nextDayNote = (total: number, etDate: string): string => `${gamesCount(total)}, times\u00a0${pacificZoneOfDay(etDate)}`;

/** "All 3 games", to the day itself. */
export const allGames = (total: number): string => (total === 1 ? "The game" : `All ${total} games`);

const weekday = (etDate: string) => formatLongDay(etDate).split(",")[0];

/**
 * "Friday, Dec 25". Never "Tomorrow": the site's day rolls over at 6 AM ET, so in the hours
 * after midnight that would name the reader's own day.
 */
export function nextDayTitle(etDate: string): string {
  return `${weekday(etDate)}, ${formatShortDay(etDate)}`;
}

/** What a tile stands for: the label of the key under the games, and the short word on a card. */
export const TILE_WORDS = {
  sealed: { key: "Sealed before tip", card: null },
  live: { key: "Live estimate, never scored", card: "live estimate" },
  projection: { key: "Projection, never scored", card: "projection" },
  provisional: { key: "Not sealed yet, never scored", card: "not sealed yet" },
} as const;

export type TileWord = keyof typeof TILE_WORDS;

/** What a game's tile stands for, or null when it has none. */
export function tileWord(game: DayGame, tile: BracketView["tile"]): TileWord | null {
  if (tile.kind === "none") return null;
  if (tile.kind === "dash") return game.projection ? "projection" : "provisional";
  return tile.kind;
}

/** The line under a card: how the game stands, in bold when that is the news, and what its number is. */
export function cardFoot(game: DayGame, view: BracketView): { lead: string; strong: boolean; tail: string | null } {
  const word = tileWord(game, view.tile);
  const what = word ? TILE_WORDS[word].card : null;
  switch (game.status) {
    case "final": {
      const upset = finalRow(game)?.upset === true;
      const overtime = /\d?OT/i.exec(game.statusDetail)?.[0].toUpperCase();
      return { lead: `${upset ? "Upset" : "Final"}${overtime ? `, ${overtime}` : ""}`, strong: upset, tail: null };
    }
    case "in-progress": {
      const at = game.statusDetail ? livePeriodAndClock(game.statusDetail) : "";
      // Without an estimate the tile is still the seal: say so, beside a score that has moved on.
      return { lead: at === "halftime" ? "Half" : at ? at.charAt(0).toUpperCase() + at.slice(1) : "Live", strong: true, tail: word === "sealed" ? "before tip" : what };
    }
    case "scheduled": {
      const margin = game.forecast?.expectedMargin;
      // A seal needs no word of its own, so the points it expects stand there.
      const by = word !== "sealed" || margin === undefined || margin === null ? null : Math.abs(margin) < 0.05 ? "even" : `by ${Math.abs(margin).toFixed(1)}`;
      return { lead: formatTimePt(game.tipUtc), strong: true, tail: by ?? what };
    }
    default:
      return { lead: view.status.lead, strong: true, tail: null };
  }
}

/** A card's link in one sentence a part: the two teams, how the game stands, and 548's number. */
export function cardSentence(game: DayGame, view: BracketView): string {
  const { away, home, tile } = view;
  const { lead } = cardFoot(game, view);
  const score = away.score !== null && home.score !== null ? `, ${away.code} ${away.score}, ${home.code} ${home.score}` : "";
  const word = tileWord(game, tile);
  const what = { sealed: "sealed", live: "live estimate", projection: "projection", provisional: "provisional number" };
  const number = tile.kind === "none" || word === null ? (tile.kind === "none" && !stopped(game) ? ` ${tile.text}.` : "") : ` 548 ${what[word]} ${tile.code} ${tile.percent}%.`;
  return `${away.shortName} at ${home.shortName}. ${game.status === "scheduled" ? `Tips at ${lead}` : lead}${score}.${number}`;
}

/** Postponed or canceled: no result to come, so the card shows no number. */
export const stopped = (game: DayGame): boolean => game.status === "postponed" || game.status === "canceled";

/* ---- One coming game, worked through ---- */

/** "Today at 4:00 PM PST", "Friday at 9:00 AM PST": when the example tips. */
function tipWhen({ tipUtc, etDate }: DayGame, today: string): string {
  const days = daysBetween(today, etDate);
  const day = days === 0 ? "Today" : days < 7 ? weekday(etDate) : `${formatWeekday(etDate)}, ${formatShortDay(etDate)},`;
  return `${day} at ${formatTimePt(tipUtc)}`;
}

export type ExampleStep = { key: string; label: string; detail: string | null };

export type ExampleCopy = {
  matchup: string;
  /** When it tips, and whether its number is a seal. */
  status: string;
  /** One for each part with points to show; the ratings always. */
  steps: ExampleStep[];
  /** How the ratings become points, and the margin a chance. */
  units: string;
};

/**
 * The words beside the example's bars. `points` is each team's published rating in points a
 * game; `playoffSpread` is what the model multiplies a rating gap by in a playoff game;
 * `spread` is the standard deviation behind the chance.
 */
export function exampleCopy({
  example: { game, fall },
  points,
  playoffSpread,
  spread,
  today,
}: {
  example: ForecastExample;
  points: Record<string, number>;
  playoffSpread: number;
  spread: number;
  today: string;
}): ExampleCopy {
  const name = (teamId: string) => teamDisplay(teamId).shortName;
  const { awayId, homeId, forecast, projection } = game;
  const both = (say: (teamId: string) => string) => `${name(awayId)} ${say(awayId)}, ${name(homeId)} ${say(homeId)}`;
  const absent = (forecast ?? projection)?.absencePoints ?? null;
  const lost = (value: number) => Math.max(0, value).toFixed(1);

  const details: Record<string, (sub: string | null) => string | null> = {
    rating: () => `${both((teamId) => formatElo(points[teamId]))}${game.kind === "playoff" && playoffSpread !== 1 ? `, gap counted ×${playoffSpread}` : ""}`,
    home: () => `${name(homeId)} at home`,
    rest: (sub) => sub?.replace(teamDisplay(homeId).code, name(homeId)).replace(teamDisplay(awayId).code, name(awayId)) ?? null,
    absences: (sub) => (absent ? `${name(awayId)} missing ${lost(absent.away)}, ${name(homeId)} ${lost(absent.home)}` : sub),
  };
  const status = projection
    ? `A projection, never scored${projection.withInjuries ? "" : ", from ratings alone"}.`
    : forecast?.source === "provisional"
      ? "Not sealed yet: a provisional number, never scored."
      : "Sealed before tip.";

  const part = fall.rows.find((row) => row.key === "rating")?.value ?? 0;
  const printed = Number(points[fall.teamId].toFixed(1)) - Number(points[fall.teamId === homeId ? awayId : homeId].toFixed(1));
  // One decimal on each side: say so when the two printed ratings miss the printed part.
  const rounded = game.kind !== "playoff" && Math.abs(printed - part) >= 0.05;
  const unfiled = (forecast ?? projection)?.unfiled;
  const counted = !fall.rows.some((row) => row.key === "absences")
    ? null
    : projection?.basis?.kind === "current-absences"
      ? "Absences are counted from the players out now, at the model's own estimate, not validated player by player. No injury report lists this game yet."
      : `Absences are from the NBA injury report${unfiled?.home || unfiled?.away ? ", or from the last game for a team that has not filed" : ""}, at the model's own estimate, not validated player by player.`;

  return {
    matchup: `${name(awayId)} at ${name(homeId)}`,
    status: `${tipWhen(game, today)}. ${status}`,
    steps: fall.rows.filter(({ key, value }) => key === "rating" || Math.abs(value) >= 0.05).map(({ key, label, sub }) => ({ key, label, detail: details[key]?.(sub) ?? sub })),
    units: [
      `The sum is in points a game. A rating of ${formatElo(points[awayId])} is ${formatRating(points[awayId])} points against an average team and ${formatElo(points[homeId])} is ${formatRating(points[homeId])}: ${ELO_PER_POINT} rating points to the point${rounded ? ", rounded here" : ""}.`,
      counted,
      `The model expects two finals in three to land within ${Math.round(spread)} points of that margin, and that turns it into a chance.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/* ---- The week's moves and the title race ---- */

/** Under the week's moves: since when, and whether part of a move can be a change of model. */
export function movesNote(since: string, modelChange: string | null): string {
  const lead = `At full strength, since ${formatShortDay(since)}.`;
  return modelChange ? `${lead} The published model changed on ${formatShortDay(modelChange)}, so part of a move can be that change.` : lead;
}

/** In place of the moves when there are none to show. */
export const noMovesNote = (since: string | null): string =>
  since === null ? "Not available yet: a move needs a rating published a week ago." : "No rating has moved in seven days.";

/** Under the title race. */
export const titleNote = (simulations: number): string =>
  `From ${simulations.toLocaleString("en-US")} simulations of the rest of the season. No skill is claimed for title odds.`;
