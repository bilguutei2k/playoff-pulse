// What the site says it is (its tagline, description and share image) and every sentence on
// the front page, in one place, so tests/ratings-claims.test.ts and tests/copy-claims.test.ts
// can hold them to docs/claims-ledger.md. Numbers come from src/lib/view/front-page.ts.

import { ELO_AVERAGE, ELO_PER_POINT } from "@/lib/elo/scale";
import { daysBetween } from "@/lib/season/dates";
import { formatLongDay, formatShortDay, formatTimePt, formatWeekday, pacificZoneOfDay } from "@/lib/utils/dates";
import { splitPercents } from "@/lib/view/card";
import type { DayGame } from "@/lib/view/day";
import type { ForecastExample } from "@/lib/view/front-page";
import { formatRating } from "@/lib/view/odds";
import { formatElo } from "@/lib/view/rating-format";
import type { RatingsView } from "@/lib/view/ratings";
import { possessive } from "@/lib/view/team-page";
import { teamDisplay } from "@/lib/view/teams";

export const SITE_TAGLINE = "NBA team ratings and forecasts.";

export const SITE_DESCRIPTION =
  "548 rates all 30 NBA teams, at full strength and with current injuries, and forecasts every game, the playoffs and the title. Updated through the day.";

export const SHARE_LINES = {
  title: "NBA ratings and forecasts.",
  detail: "All 30 teams rated, and a forecast for every game.",
} as const;

export const FRONT_TITLE = "NBA ratings and forecasts";

export const FRONT_STANDFIRST =
  "548 rates all 30 NBA teams and turns those ratings into a forecast for every game, the playoff race and the title.";

/** Above the table: what is rated, then the scale. The grey figures' key (greyKey, ratings-copy.ts) follows it from 640 px, where they show. */
export const SCALE_KEY = `How good each team is at full strength: ${ELO_AVERAGE} is an average team, and ${ELO_PER_POINT} points is one point per game.`;

/** Under the table: what a reader has to know before comparing two teams. */
export function frontNote({ modeled, pairGap }: Pick<RatingsView, "modeled" | "pairGap">): { lead: string; text: string } {
  return {
    lead: "What the numbers mean.",
    text: [
      "The 548 rating is the model's estimate, not a measurement, and full strength is a hypothetical for every team.",
      modeled ? "Now takes off current absences; a team's next game can count others, and the team's page shows that number." : null,
      "The Elo scale is for display only: game odds are not computed from it.",
      pairGap === null ? null : `Teams within about ${pairGap} points of each other are not reliably ordered.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

const RECORD_LEAD = "Game forecasts sealed before tip are scored in public, missed seals counted";

/** Beside the games, wherever they are listed: how the forecasts are kept honest, and no score. */
export function recordLine(scored: number): string {
  if (scored === 0) return `${RECORD_LEAD}. The record starts with the first final.`;
  return `${RECORD_LEAD}: ${scored} ${scored === 1 ? "game" : "games"} under the current model.`;
}

const gamesCount = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;
/** Where a note wraps on a phone, a line never starts with a dot or leaves the zone alone. */
const joined = (parts: readonly (string | null)[]) => parts.filter(Boolean).join("\u00a0· ");
const timesZone = (etDate: string) => `times\u00a0${pacificZoneOfDay(etDate)}`;

/** Under "Today's games": how the day stands, what a tile that is not solid means, and the times' zone. */
export function gamesNote(games: readonly DayGame[], etDate: string): string {
  const count = (status: DayGame["status"]) => games.filter((game) => game.status === status).length;
  const some = (value: number, words: string) => (value > 0 ? `${value} ${words}` : null);
  const [live, final, left] = [count("in-progress"), count("final"), count("scheduled")];
  const mixed = [some(live, "live"), some(final, "final"), some(left, "to tip")].filter(Boolean).join(", ");
  const estimated = games.some((game) => game.status === "in-progress" && game.inGameHomeProbability !== null);
  const provisional = games.some((game) => game.status === "scheduled" && game.forecast?.source === "provisional");
  return joined([
    live + final > 0 && live + left > 0 ? mixed : final > 0 ? `${gamesCount(final)}, all final` : left > 0 ? gamesCount(left) : null,
    some(count("postponed"), "postponed"),
    some(count("canceled"), "canceled"),
    estimated ? "outline: live estimate" : null,
    provisional ? "dashed: not sealed yet, never scored" : null,
    left > 0 ? timesZone(etDate) : null,
  ]);
}

/** Under the next game day's heading. Its numbers are projections until that day's seals. */
export function nextDayNote(total: number, etDate: string): string {
  return joined([gamesCount(total), "projections, never scored", timesZone(etDate)]);
}

const weekday = (etDate: string) => formatLongDay(etDate).split(",")[0];

/**
 * "Friday, Dec 25". Never "Tomorrow": the site's day rolls over at 6 AM ET, so in the hours
 * after midnight that would name the reader's own day.
 */
export function nextDayTitle(etDate: string): string {
  return `${weekday(etDate)}, ${formatShortDay(etDate)}`;
}

/** "today at 4:00 PM PST", "Friday at 9:00 AM PST": when the example tips. */
function tipWhen({ tipUtc, etDate }: DayGame, today: string): string {
  const days = daysBetween(today, etDate);
  const day = days === 0 ? "today" : days < 7 ? weekday(etDate) : `${formatWeekday(etDate)}, ${formatShortDay(etDate)},`;
  return `${day} at ${formatTimePt(tipUtc)}`;
}

export type ExampleStep = { key: string; label: string; detail: string | null; value: string };

export type ExampleCopy = {
  matchup: string;
  /** When it tips, and whether its number is a seal. */
  status: string;
  steps: ExampleStep[];
  sum: string;
  percent: number;
  chance: string;
  units: string;
};

/**
 * The words beside the example's bars. `points` is each team's published rating in points per
 * game; `playoffSpread` is what the model multiplies a rating gap by in a playoff game.
 */
export function exampleCopy({
  example: { game, fall },
  points,
  playoffSpread,
  today,
}: {
  example: ForecastExample;
  points: Record<string, number>;
  playoffSpread: number;
  today: string;
}): ExampleCopy {
  const name = (teamId: string) => teamDisplay(teamId).shortName;
  const [favorite, other] = fall.teamId === game.homeId ? [game.homeId, game.awayId] : [game.awayId, game.homeId];
  const rating = (teamId: string) => formatRating(points[teamId]);
  const by = (value: number) => Math.abs(value).toFixed(1);
  const { forecast, projection } = game;

  const details: Record<string, (value: number, sub: string | null) => string | null> = {
    rating: (value) => {
      const both = `${name(favorite)} ${rating(favorite)}, ${name(other)} ${rating(other)}`;
      if (game.kind === "playoff" && playoffSpread !== 1) return `${both}, the gap counted ×${playoffSpread} in the playoffs`;
      // One decimal on each side: say so when the two printed ratings miss the printed part.
      const printed = Number(points[favorite].toFixed(1)) - Number(points[other].toFixed(1));
      return Math.abs(printed - value) < 0.05 ? both : `${both}, rounded`;
    },
    home: () => `${name(game.homeId)} at home`,
    rest: (_, sub) => sub?.replace(teamDisplay(game.homeId).code, name(game.homeId)).replace(teamDisplay(game.awayId).code, name(game.awayId)) ?? null,
    absences: (_, sub) => sub?.replace("on the report", "on the injury report") ?? null,
  };
  const status = projection
    ? `A projection, never scored${projection.withInjuries ? "" : ", from ratings alone"}.`
    : forecast?.source === "provisional"
      ? "Not sealed yet: a provisional number, never scored."
      : "Sealed before tip.";
  const homeChance = forecast?.homeWinProbability ?? projection?.homeWinProbability ?? 0.5;

  return {
    matchup: `${name(game.awayId)} at ${name(game.homeId)}`,
    status: `${tipWhen(game, today)}. ${status}`,
    steps: fall.rows.map(({ key, label, sub, value, teamId }) => ({
      key,
      label,
      detail: details[key]?.(value, sub) ?? sub,
      value: Math.abs(value) < 0.05 ? "0.0" : `${name(teamId)} +${by(value)}`,
    })),
    sum: `${name(favorite)} by ${by(fall.total)}`,
    percent: splitPercents(homeChance)[favorite === game.homeId ? "home" : "away"],
    chance: `chance the ${name(favorite)} win`,
    units: `The arithmetic is in points per game: the ${possessive(name(favorite))} ${rating(favorite)} is their rating of ${formatElo(points[favorite])}. The model turns the expected margin into a chance.`,
  };
}

/** Under the biggest moves: since when, and whether part of a move can be a change of model. */
export function movesNote(since: string, modelChange: string | null): string {
  const lead = `Since ${formatShortDay(since)}.`;
  return modelChange ? `${lead} The published model changed on ${formatShortDay(modelChange)}, so part of a move can be that change.` : lead;
}
