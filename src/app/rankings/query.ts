// The ratings' state kept in the URL through useQueryState, on the pattern of
// src/app/odds/query.ts: the conference filter and the sort, the rows they show, and each
// team's place in the sorted column. Parsing is forgiving (an unknown value falls back to its
// default) and serializing omits defaults, so the plain route stays "/rankings". The page reads
// the same query on the server, so a shared link arrives in its order. Display only. Tests:
// tests/ratings-query.test.ts.

import type { RatingsRow } from "@/lib/view/ratings";

export type RatingsSortKey = "rating" | "team" | "record" | "now" | "lost" | "change7" | "classic" | "champion";
/** A column teams can be ranked by: every one but their name. */
export type RatingsRankKey = Exclude<RatingsSortKey, "team">;
export type RatingsFilter = "League" | "East" | "West";
export type RatingsSort = { key: RatingsSortKey; descending: boolean };
export type RatingsQuery = { view: RatingsFilter; sort: RatingsSort };

export const RATINGS_DEFAULT: RatingsQuery = { view: "League", sort: { key: "rating", descending: true } };

const VIEW_SLUGS: Record<RatingsFilter, string> = { League: "all", East: "east", West: "west" };

/** Sort keys as they read in a link: `?sort=week`. */
export const SORT_SLUGS: Record<RatingsSortKey, string> = {
  rating: "rating",
  team: "team",
  record: "record",
  now: "now",
  lost: "lost",
  change7: "week",
  classic: "classic",
  champion: "title",
};

/** A column's first click: teams A to Z, every number largest first. */
export function defaultDescending(key: RatingsSortKey): boolean {
  return key !== "team";
}

export function parseRatingsQuery(search: string): RatingsQuery {
  const params = new URLSearchParams(search);
  const read = (name: string) => (params.get(name) ?? "").trim().toLowerCase();
  const conf = read("conf");
  const slug = read("sort");
  const dir = read("dir");
  const view = (Object.keys(VIEW_SLUGS) as RatingsFilter[]).find((key) => VIEW_SLUGS[key] === conf) ?? RATINGS_DEFAULT.view;
  const key = (Object.keys(SORT_SLUGS) as RatingsSortKey[]).find((name) => SORT_SLUGS[name] === slug);
  if (!key) return { view, sort: RATINGS_DEFAULT.sort };
  const descending = dir === "asc" ? false : dir === "desc" ? true : defaultDescending(key);
  return { view, sort: { key, descending } };
}

export function serializeRatingsQuery({ view, sort }: RatingsQuery): string {
  const params = new URLSearchParams();
  if (view !== RATINGS_DEFAULT.view) params.set("conf", VIEW_SLUGS[view]);
  const isDefault = sort.key === RATINGS_DEFAULT.sort.key && sort.descending === RATINGS_DEFAULT.sort.descending;
  if (!isDefault) {
    params.set("sort", SORT_SLUGS[sort.key]);
    if (sort.descending !== defaultDescending(sort.key)) params.set("dir", sort.descending ? "desc" : "asc");
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

const winShare = ({ wins, losses }: RatingsRow) => (wins + losses === 0 ? 0.5 : wins / (wins + losses));

/**
 * What a column sorts and ranks by, higher first; null when the row has no number to show.
 * `lost` is how many points a team is missing, so the team that has lost the most is first.
 */
function columnValue(row: RatingsRow, key: RatingsRankKey): number | null {
  switch (key) {
    case "rating":
      return row.points;
    case "record":
      // Win share, then wins, then rating: the order /teams lists each conference in.
      return winShare(row) + row.wins / 1e6;
    case "now":
      return row.pointsNow;
    case "lost":
      // By the printed charge; the unrounded one parts two teams that print the same.
      return row.cost === null || row.pointsNow === null ? null : -row.cost + (row.points - row.pointsNow) / 1e6;
    case "change7":
      return row.change7;
    case "classic":
      // By place, which is unrounded: two teams can print the same number.
      return row.classic ? -row.classic.rank : null;
    case "champion":
      return row.champion;
  }
}

const sortValue = (row: RatingsRow, key: RatingsSortKey) => (key === "team" ? row.name : columnValue(row, key));

/**
 * What the # column ranks by: the sorted column. By rating when the table is sorted by team
 * name, or by a column with no numbers today (the rows are then in rating order too).
 */
export function rankKey(rows: readonly RatingsRow[], key: RatingsSortKey): RatingsRankKey {
  return key === "team" || rows.every((row) => columnValue(row, key) === null) ? "rating" : key;
}

/**
 * Each team's place in one column among `rows`, which is all 30 whatever the filter: 1 is the
 * highest number in either direction of the sort. Ties share the better place, and a team
 * without a number has none.
 */
export function ratingsPlaces(rows: readonly RatingsRow[], key: RatingsRankKey): Map<string, number | null> {
  const values = rows.map((row) => columnValue(row, key));
  return new Map(
    rows.map(({ teamId }, index) => {
      const own = values[index];
      return [teamId, own === null ? null : 1 + values.filter((value) => value !== null && value > own).length];
    }),
  );
}

/** The rows a query shows, in its order. Ties go by rating; a row without a value goes last. */
export function queryRatings(rows: readonly RatingsRow[], { view, sort }: RatingsQuery): RatingsRow[] {
  return rows
    .filter((row) => view === "League" || row.conference === view)
    .sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      if (x === null || y === null) return x === y ? b.points - a.points : x === null ? 1 : -1;
      const order = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
      return (sort.descending ? -order : order) || b.points - a.points;
    });
}

/** The two lists of teams side by side, and whether they are two orders with lines to cross. */
export type RatingsOrders = {
  left: RatingsRow[];
  right: RatingsRow[];
  /**
   * True under the sort by rating: the left list goes by the rating at full strength, the right
   * one by the rating now. Any other sort puts both lists in its order, row beside row.
   */
  apart: boolean;
};

export function ratingsOrders(rows: readonly RatingsRow[], query: RatingsQuery): RatingsOrders {
  const left = queryRatings(rows, query);
  if (rankKey(rows, query.sort.key) !== "rating" || query.sort.key === "team") return { left, right: left, apart: false };
  // A column that is missing today leaves the rows in rating order, best first, whatever the direction.
  const descending = query.sort.key === "rating" ? query.sort.descending : true;
  return { left, right: queryRatings(rows, { view: query.view, sort: { key: "now", descending } }), apart: true };
}
