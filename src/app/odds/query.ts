// The odds page's state kept in the URL (VA-15, NAV-21) through useQueryState, like the
// players and injuries filters: the table's conference and sort, the team kept in the road to
// the title (which the day-by-day chart draws too), and that chart's measure. Every client
// component on the page reads and writes this one query, so none drops another's keys, and the
// page reads it on the server, so a shared link arrives in its state. Parsing is forgiving: an
// unknown value falls back to its default. Serializing omits defaults, so the plain route stays
// "/odds". Display only. Tests: tests/odds-query.test.ts.

import type { OddsRow } from "@/lib/view/odds";
import { teamBySlug, teamDisplay } from "@/lib/view/teams";

export type OddsSortKey =
  | "team"
  | "rating"
  | "ratingNow"
  | "projectedWins"
  | "playIn"
  | "makePlayoffs"
  | "topSix"
  | "reachConferenceFinals"
  | "reachFinals"
  | "champion";

export type OddsView = "East" | "West" | "League";

/** What the day-by-day chart draws: playoff odds (the default), title odds or projected wins. */
export type ChartMeasure = "champion" | "makePlayoffs" | "projectedWins";

export const CHART_MEASURES: ChartMeasure[] = ["makePlayoffs", "champion", "projectedWins"];

export type OddsQuery = {
  view: OddsView;
  sort: { key: OddsSortKey; descending: boolean };
  /** The chart's measure, and the team the reader keeps (a team id) or null. */
  chart: { measure: ChartMeasure; team: string | null };
};

export const ODDS_DEFAULT: OddsQuery = {
  view: "East",
  sort: { key: "projectedWins", descending: true },
  chart: { measure: "makePlayoffs", team: null },
};

const MEASURE_SLUGS: Record<ChartMeasure, string> = { champion: "title", makePlayoffs: "playoffs", projectedWins: "wins" };

const VIEW_SLUGS: Record<OddsView, string> = { East: "east", West: "west", League: "all" };

/** Sort keys as they read in a link: `?sort=title`. */
export const SORT_SLUGS: Record<OddsSortKey, string> = {
  team: "team",
  rating: "rating",
  ratingNow: "now",
  projectedWins: "wins",
  playIn: "play-in",
  makePlayoffs: "playoffs",
  topSix: "top-six",
  reachConferenceFinals: "conf-finals",
  reachFinals: "finals",
  champion: "title",
};

/** The measures as the sort list names them, in its order: "Sorted by wins". */
export const SORT_NAMES: ReadonlyArray<{ key: OddsSortKey; name: string }> = [
  { key: "projectedWins", name: "projected wins" },
  { key: "team", name: "team name" },
  { key: "rating", name: "rating" },
  { key: "ratingNow", name: "rating now" },
  { key: "playIn", name: "play-in odds" },
  { key: "makePlayoffs", name: "playoff odds" },
  { key: "topSix", name: "top-six odds" },
  { key: "reachConferenceFinals", name: "conf. finals odds" },
  { key: "reachFinals", name: "Finals odds" },
  { key: "champion", name: "title odds" },
];

/** A column's first click: teams A to Z, every number largest first. */
export function defaultDescending(key: OddsSortKey): boolean {
  return key !== "team";
}

export function parseOddsQuery(search: string): OddsQuery {
  const params = new URLSearchParams(search);
  // "conference" is how other pages spell it; this one has always written "conf".
  const conf = (params.get("conf") ?? params.get("conference") ?? "").trim().toLowerCase();
  const slug = (params.get("sort") ?? "").trim().toLowerCase();
  const dir = (params.get("dir") ?? "").trim().toLowerCase();
  const view = (Object.keys(VIEW_SLUGS) as OddsView[]).find((key) => VIEW_SLUGS[key] === conf) ?? ODDS_DEFAULT.view;
  const key = (Object.keys(SORT_SLUGS) as OddsSortKey[]).find((name) => SORT_SLUGS[name] === slug);
  const chart = parseChart(params);
  if (!key) return { view, sort: ODDS_DEFAULT.sort, chart };
  const descending = dir === "asc" ? false : dir === "desc" ? true : defaultDescending(key);
  return { view, sort: { key, descending }, chart };
}

function parseChart(params: URLSearchParams): OddsQuery["chart"] {
  const measureSlug = (params.get("measure") ?? "").trim().toLowerCase();
  const measure = CHART_MEASURES.find((name) => MEASURE_SLUGS[name] === measureSlug) ?? ODDS_DEFAULT.chart.measure;
  const team = teamBySlug((params.get("team") ?? "").trim())?.id ?? null;
  return { measure, team };
}

export function serializeOddsQuery(query: OddsQuery): string {
  const params = new URLSearchParams();
  if (query.view !== ODDS_DEFAULT.view) params.set("conf", VIEW_SLUGS[query.view]);
  const { key, descending } = query.sort;
  const isDefault = key === ODDS_DEFAULT.sort.key && descending === ODDS_DEFAULT.sort.descending;
  if (!isDefault) {
    params.set("sort", SORT_SLUGS[key]);
    if (descending !== defaultDescending(key)) params.set("dir", descending ? "desc" : "asc");
  }
  if (query.chart.measure !== ODDS_DEFAULT.chart.measure) params.set("measure", MEASURE_SLUGS[query.chart.measure]);
  if (query.chart.team !== null) params.set("team", teamDisplay(query.chart.team).slug);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** What a column of figures sorts by. A model without absences has one rating. */
function sortValue(row: OddsRow, key: Exclude<OddsSortKey, "team">): number {
  if (key === "ratingNow") return row.ratingNow ?? row.rating;
  return row[key];
}

export type OddsPlace = {
  row: OddsRow;
  /** Its place among the rows shown: 1 has the highest number, whichever way the column is sorted; by wins when the sort is by name. */
  place: number;
  /** A rule stands over it: the first team below the sixth place or the tenth. */
  cut: "play-in" | "out" | null;
};

/** The table's rows in the query's order; teams by full name, so by city. The rules at six and ten stand only where the order is one conference by wins. */
export function oddsOrder(rows: readonly OddsRow[], { view, sort }: Pick<OddsQuery, "view" | "sort">): OddsPlace[] {
  const shown = rows.filter((row) => view === "League" || row.conference === view);
  // By name the places are by wins. Any other column turned round is the same list from the foot,
  // so teams level on the number keep their places in order.
  const by = sort.key === "team" ? "projectedWins" : sort.key;
  const ranked = [...shown].sort((a, b) => sortValue(b, by) - sortValue(a, by) || b.projectedWins - a.projectedWins || a.name.localeCompare(b.name));
  const place = new Map(ranked.map((row, i) => [row.teamId, i + 1]));
  const list = sort.key === "team" ? [...shown].sort((a, b) => a.name.localeCompare(b.name)) : ranked;
  const reversed = sort.descending !== defaultDescending(sort.key);
  const ruled = view !== "League" && sort.key === "projectedWins" && sort.descending;
  return (reversed ? [...list].reverse() : list).map((row, i) => ({
    row,
    place: place.get(row.teamId) as number,
    cut: ruled && i === 6 ? "play-in" : ruled && i === 10 ? "out" : null,
  }));
}
