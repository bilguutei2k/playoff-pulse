// The ratings table's state kept in the URL through useQueryState, on the pattern of
// src/app/odds/query.ts: the conference filter and the sort, and the rows they show. Parsing
// is forgiving (an unknown value falls back to its default) and serializing omits defaults,
// so the plain route stays "/rankings". Display only. Tests: tests/ratings-query.test.ts.

import type { RatingsRow } from "@/lib/view/ratings";

export type RatingsSortKey = "rating" | "team" | "record" | "now" | "change7" | "classic" | "champion";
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

/** What a column sorts by; null when the row has no number to show. */
function sortValue(row: RatingsRow, key: RatingsSortKey): number | string | null {
  switch (key) {
    case "rating":
      return row.points;
    case "team":
      return row.name;
    case "record":
      // Win share, then wins, then rating: the order /teams lists each conference in.
      return winShare(row) + row.wins / 1e6;
    case "now":
      return row.eloNow;
    case "change7":
      return row.change7;
    case "classic":
      // By place, which is unrounded: two teams can print the same number.
      return row.classic ? -row.classic.rank : null;
    case "champion":
      return row.champion;
  }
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
