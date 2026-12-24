// What the ratings list on /rankings prints and where it puts a team's marks. Apart from
// ratings.ts, which works the numbers out on the server, so the browser gets only this.
// Tests: tests/ratings-list.test.ts.

import type { RatingsSortKey } from "@/app/rankings/query";
import { formatChance } from "@/lib/utils/format";
import { formatRating } from "@/lib/view/odds";
import { formatEloChange } from "@/lib/view/rating-format";
import type { RatingsRow } from "@/lib/view/ratings";
import { formatRecord } from "@/lib/view/teams";

/** The ends of the scale a team's marks stand on. */
export type DotScale = { low: number; high: number };

const DOTS_AT_LEAST: DotScale = { low: 1140, high: 1690 };

/** How far a likely range may run past the scale's ends before it would reach the figure beside it. */
const RANGE_PAST = 15;

/** The scale under a team's two dots, wide enough for every dot. A likely range may run a little past it. */
export function dotScale(
  rows: ReadonlyArray<{ elo: number; eloNow: number | null; band: number | null }>,
  atLeast = DOTS_AT_LEAST,
): DotScale {
  const marks = rows.flatMap(({ elo, eloNow, band }) => [
    elo,
    ...(eloNow === null ? [] : [eloNow]),
    ...(band === null ? [] : [elo - band + RANGE_PAST, elo + band - RANGE_PAST]),
  ]);
  return {
    low: Math.min(atLeast.low, ...marks.map((mark) => Math.floor(mark / 10) * 10)),
    high: Math.max(atLeast.high, ...marks.map((mark) => Math.ceil(mark / 10) * 10)),
  };
}

/** A rating's place on a scale, in percent of its width. */
export function dotPlace(elo: number, { low, high }: DotScale): number {
  return Math.round(((elo - low) / (high - low)) * 10000) / 100;
}

/** The figures a team shows on a phone, where one column stands for whichever the list is ordered by. */
export type ListFigure = { main: string; detail: string | null };

/**
 * The number the list is in order of, over a smaller gray one: a rating over its points per
 * game, the rating now over what absences take off, any other number over the rating it goes with.
 */
export function listFigure(
  row: Pick<RatingsRow, "elo" | "points" | "eloNow" | "cost" | "change7" | "classic" | "champion" | "wins" | "losses">,
  key: RatingsSortKey,
  exact: boolean,
): ListFigure {
  const rating = String(row.elo);
  const cost = row.cost === null ? null : formatEloChange(row.cost);
  switch (key) {
    case "rating":
    case "team":
      return { main: rating, detail: formatRating(row.points) };
    case "now":
      return { main: row.eloNow === null ? "–" : String(row.eloNow), detail: cost };
    case "lost":
      return { main: cost ?? "–", detail: row.eloNow === null ? null : String(row.eloNow) };
    case "record":
      return { main: formatRecord(row.wins, row.losses), detail: rating };
    case "change7":
      return { main: row.change7 === null ? "–" : formatEloChange(row.change7), detail: rating };
    case "classic":
      return row.classic ? { main: String(row.classic.elo), detail: `#${row.classic.rank}` } : { main: "–", detail: null };
    case "champion":
      return { main: formatChance(row.champion, { exact }), detail: rating };
  }
}
