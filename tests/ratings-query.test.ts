import { describe, expect, it } from "vitest";
import { RATINGS_DEFAULT, parseRatingsQuery, queryRatings, serializeRatingsQuery, type RatingsQuery, type RatingsSortKey } from "@/app/rankings/query";
import type { RatingsRow } from "@/lib/view/ratings";

describe("ratings table query", () => {
  it("keeps the plain route for the default view", () => {
    expect(serializeRatingsQuery(RATINGS_DEFAULT)).toBe("");
    expect(parseRatingsQuery("")).toEqual(RATINGS_DEFAULT);
    expect(RATINGS_DEFAULT).toEqual({ view: "League", sort: { key: "rating", descending: true } });
  });

  it("round-trips every conference, column and direction", () => {
    const keys: RatingsSortKey[] = ["rating", "team", "record", "now", "change7", "classic", "champion"];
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
    rank: 1,
    points: 0,
    elo: 1500,
    band: null,
    eloNow: null,
    cost: null,
    change7: null,
    spark: null,
    classic: null,
    champion: 0,
    ...values,
  });
  const rows = [
    row("Boston Celtics", { points: 6, wins: 20, losses: 10, eloNow: 1590, change7: -6, champion: 0.2, classic: { elo: 1560, rank: 12 } }),
    row("Atlanta Hawks", { points: 1, wins: 10, losses: 5, eloNow: 1480, change7: 12, champion: 0.01, classic: { elo: 1560, rank: 11 } }),
    row("Denver Nuggets", { points: 3, wins: 5, losses: 15, conference: "West", change7: -6, champion: 0.2, classic: { elo: 1640, rank: 3 } }),
    row("Utah Jazz", { points: -4, conference: "West", eloNow: 1390, champion: 0, classic: { elo: 1350, rank: 27 } }),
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
    expect(queryRatings(without, by("classic")).map(({ rank, name }) => [rank, name])).toEqual(queryRatings(without, RATINGS_DEFAULT).map(({ rank, name }) => [rank, name]));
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
});
