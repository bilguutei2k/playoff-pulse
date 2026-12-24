import { describe, expect, it } from "vitest";
import {
  RATINGS_DEFAULT,
  parseRatingsQuery,
  queryRatings,
  rankKey,
  ratingsOrders,
  ratingsPlaces,
  serializeRatingsQuery,
  type RatingsQuery,
  type RatingsRankKey,
  type RatingsSortKey,
} from "@/app/rankings/query";
import type { RatingsRow } from "@/lib/view/ratings";

describe("ratings table query", () => {
  it("keeps the plain route for the default view", () => {
    expect(serializeRatingsQuery(RATINGS_DEFAULT)).toBe("");
    expect(parseRatingsQuery("")).toEqual(RATINGS_DEFAULT);
    expect(RATINGS_DEFAULT).toEqual({ view: "League", sort: { key: "rating", descending: true } });
  });

  it("round-trips every conference, column and direction", () => {
    const keys: RatingsSortKey[] = ["rating", "team", "record", "now", "lost", "change7", "classic", "champion"];
    for (const view of ["League", "East", "West"] as const) {
      for (const key of keys) {
        for (const descending of [true, false]) {
          const query: RatingsQuery = { view, sort: { key, descending } };
          expect(parseRatingsQuery(serializeRatingsQuery(query))).toEqual(query);
        }
      }
    }
  });

  it("writes readable links and omits a column's own default direction", () => {
    expect(serializeRatingsQuery({ view: "West", sort: { key: "now", descending: false } })).toBe("?conf=west&sort=now&dir=asc");
    expect(serializeRatingsQuery({ view: "East", sort: RATINGS_DEFAULT.sort })).toBe("?conf=east");
    expect(serializeRatingsQuery({ view: "League", sort: { key: "change7", descending: true } })).toBe("?sort=week");
    expect(serializeRatingsQuery({ view: "League", sort: { key: "team", descending: false } })).toBe("?sort=team");
    expect(serializeRatingsQuery({ view: "League", sort: { key: "classic", descending: true } })).toBe("?sort=classic");
    expect(serializeRatingsQuery({ view: "League", sort: { key: "rating", descending: false } })).toBe("?sort=rating&dir=asc");
  });

  it("falls back to defaults on anything unknown", () => {
    expect(parseRatingsQuery("?conf=north&sort=height&dir=up")).toEqual(RATINGS_DEFAULT);
    expect(parseRatingsQuery("?conf=WEST&sort=Title")).toEqual({ view: "West", sort: { key: "champion", descending: true } });
    expect(parseRatingsQuery("?sort=team&dir=sideways")).toEqual({ view: "League", sort: { key: "team", descending: false } });
    // A direction alone names no column.
    expect(parseRatingsQuery("?dir=asc")).toEqual(RATINGS_DEFAULT);
  });
});

describe("the rows a query shows", () => {
  const row = (name: string, values: Partial<RatingsRow>): RatingsRow => ({
    teamId: name,
    name,
    conference: "East",
    wins: 0,
    losses: 0,
    points: 0,
    elo: 1500,
    band: null,
    pointsNow: null,
    eloNow: null,
    cost: null,
    change7: null,
    spark: null,
    classic: null,
    champion: 0,
    ...values,
  });
  const rows = [
    row("Boston Celtics", { points: 6, wins: 20, losses: 10, pointsNow: 4.1, eloNow: 1590, change7: -6, champion: 0.2, classic: { elo: 1560, rank: 12 } }),
    row("Atlanta Hawks", { points: 1, wins: 10, losses: 5, pointsNow: -0.9, eloNow: 1480, change7: 12, champion: 0.01, classic: { elo: 1560, rank: 11 } }),
    row("Denver Nuggets", { points: 3, wins: 5, losses: 15, conference: "West", change7: -6, champion: 0.2, classic: { elo: 1640, rank: 3 } }),
    row("Utah Jazz", { points: -4, conference: "West", pointsNow: -5, eloNow: 1390, champion: 0, classic: { elo: 1350, rank: 27 } }),
  ];
  const names = (query: RatingsQuery) => queryRatings(rows, query).map(({ name }) => name.split(" ")[0]);
  const by = (key: RatingsSortKey, descending = true): RatingsQuery => ({ view: "League", sort: { key, descending } });

  it("filters by conference and leaves its input alone", () => {
    const before = rows.map(({ name }) => name);
    expect(names({ view: "West", sort: RATINGS_DEFAULT.sort })).toEqual(["Denver", "Utah"]);
    expect(names({ view: "East", sort: by("team", false).sort })).toEqual(["Atlanta", "Boston"]);
    expect(rows.map(({ name }) => name)).toEqual(before);
  });

  it("sorts by each column", () => {
    expect(names(by("rating"))).toEqual(["Boston", "Denver", "Atlanta", "Utah"]);
    expect(names(by("rating", false))).toEqual(["Utah", "Atlanta", "Denver", "Boston"]);
    expect(names(by("team", false))).toEqual(["Atlanta", "Boston", "Denver", "Utah"]);
    // The same win share: the team with more wins is ahead. No games yet counts as even.
    expect(names(by("record"))).toEqual(["Boston", "Atlanta", "Utah", "Denver"]);
  });

  it("sorts Classic Elo by place, so two teams that print the same number keep their order", () => {
    expect(names(by("classic"))).toEqual(["Denver", "Atlanta", "Boston", "Utah"]);
    expect(names(by("classic", false))).toEqual(["Utah", "Boston", "Atlanta", "Denver"]);
    // The column is hidden when it cannot be worked out: a link that sorts by it still opens in rating order.
    const without = rows.map((entry) => ({ ...entry, classic: null }));
    expect(queryRatings(without, by("classic"))).toEqual(queryRatings(without, RATINGS_DEFAULT));
  });

  it("breaks ties by rating, in either direction", () => {
    expect(names(by("champion"))).toEqual(["Boston", "Denver", "Atlanta", "Utah"]);
    expect(names(by("champion", false))).toEqual(["Utah", "Atlanta", "Boston", "Denver"]);
  });

  it("puts a team without a number last, in either direction", () => {
    expect(names(by("now"))).toEqual(["Boston", "Atlanta", "Utah", "Denver"]);
    expect(names(by("now", false))).toEqual(["Utah", "Atlanta", "Boston", "Denver"]);
    expect(names(by("change7"))).toEqual(["Atlanta", "Boston", "Denver", "Utah"]);
  });

  /** The # column down the page: each team in the query's order, with its place. */
  const numbered = (query: RatingsQuery, from = rows) => {
    const places = ratingsPlaces(from, rankKey(from, query.sort.key));
    return queryRatings(from, query).map(({ teamId, name }) => `${places.get(teamId) ?? "–"} ${name.split(" ")[0]}`);
  };

  it("numbers the teams by the sorted column", () => {
    expect(numbered(by("rating"))).toEqual(["1 Boston", "2 Denver", "3 Atlanta", "4 Utah"]);
    expect(numbered(by("record"))).toEqual(["1 Boston", "2 Atlanta", "3 Utah", "4 Denver"]);
    expect(numbered(by("classic"))).toEqual(["1 Denver", "2 Atlanta", "3 Boston", "4 Utah"]);
  });

  it("keeps 1 for the highest number when the sort is turned around", () => {
    expect(numbered(by("rating", false))).toEqual(["4 Utah", "3 Atlanta", "2 Denver", "1 Boston"]);
    expect(numbered(by("record", false))).toEqual(["4 Denver", "3 Utah", "2 Atlanta", "1 Boston"]);
  });

  it("gives ties the better place, and a team without a number none", () => {
    expect(numbered(by("champion"))).toEqual(["1 Boston", "1 Denver", "3 Atlanta", "4 Utah"]);
    expect(numbered(by("change7"))).toEqual(["1 Atlanta", "2 Boston", "2 Denver", "– Utah"]);
    expect(numbered(by("now"))).toEqual(["1 Boston", "2 Atlanta", "3 Utah", "– Denver"]);
  });

  it("separates two teams that print the same rating now", () => {
    const close = [row("Miami Heat", { points: 2, pointsNow: 1.01, eloNow: 1522 }), row("Phoenix Suns", { points: 1, pointsNow: 1.02, eloNow: 1522 })];
    expect(numbered(by("now"), close)).toEqual(["1 Phoenix", "2 Miami"]);
  });

  it("puts the team that has lost the most first, and tells apart two that print the same", () => {
    const lost = [
      row("Miami Heat", { points: 2, pointsNow: 1, cost: -22 }),
      row("Phoenix Suns", { points: 1, pointsNow: -3, cost: -88 }),
      row("Chicago Bulls", { points: 0, pointsNow: -1.01, cost: -22 }),
      row("Utah Jazz", { points: 5 }),
    ];
    expect(numbered(by("lost"), lost)).toEqual(["1 Phoenix", "2 Chicago", "3 Miami", "– Utah"]);
    expect(serializeRatingsQuery(by("lost"))).toBe("?sort=lost");
  });

  it("keeps places among all the teams when one conference shows", () => {
    expect(numbered({ view: "West", sort: by("record").sort })).toEqual(["3 Utah", "4 Denver"]);
  });

  it("numbers by rating under a sort by name, or by a column with no numbers", () => {
    expect(numbered(by("team", false))).toEqual(["3 Atlanta", "1 Boston", "2 Denver", "4 Utah"]);
    const without = rows.map((entry) => ({ ...entry, classic: null }));
    expect(numbered(by("classic"), without)).toEqual(numbered(by("rating"), without));
  });

  it("shows two orders under the rating sort, and one under any other", () => {
    const order = (query: RatingsQuery) => {
      const { left, right, apart } = ratingsOrders(rows, query);
      return [left, right].map((list) => list.map(({ name }) => name.split(" ")[0]).join(" ")).concat(String(apart));
    };
    expect(order(by("rating"))).toEqual(["Boston Denver Atlanta Utah", "Boston Atlanta Utah Denver", "true"]);
    // Turned around, the team without a number now stays last.
    expect(order(by("rating", false))).toEqual(["Utah Atlanta Denver Boston", "Utah Atlanta Boston Denver", "true"]);
    expect(order({ view: "East", sort: by("rating").sort })).toEqual(["Boston Atlanta", "Boston Atlanta", "true"]);
    for (const key of ["team", "record", "now", "change7", "classic", "champion"] as const) {
      const [left, right, apart] = order(by(key));
      expect([right, apart], key).toEqual([left, "false"]);
    }
    // No team here has a charge: a link that sorts by it opens as the page does.
    expect(order(by("lost", false))).toEqual(order(by("rating")));
  });

  it("puts every column's places in the order its rows show", () => {
    const keys: RatingsRankKey[] = ["rating", "record", "now", "lost", "change7", "classic", "champion"];
    for (const key of keys) {
      const places = ratingsPlaces(rows, key);
      const order = queryRatings(rows, by(key)).map(({ teamId }) => places.get(teamId) ?? Infinity);
      expect(order, key).toEqual([...order].sort((a, b) => a - b));
    }
  });
});
