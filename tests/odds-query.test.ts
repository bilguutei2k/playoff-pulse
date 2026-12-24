import { describe, expect, it } from "vitest";
import { ODDS_DEFAULT, oddsOrder, parseOddsQuery, serializeOddsQuery, type OddsQuery } from "@/app/odds/query";
import type { OddsRow } from "@/lib/view/odds";
import { teamBySlug } from "@/lib/view/teams";

describe("odds table query", () => {
  it("keeps the plain route for the default view", () => {
    expect(serializeOddsQuery(ODDS_DEFAULT)).toBe("");
    expect(parseOddsQuery("")).toEqual(ODDS_DEFAULT);
  });

  it("round-trips a conference and a sort", () => {
    const cases: Array<Omit<OddsQuery, "chart">> = [
      { view: "West", sort: ODDS_DEFAULT.sort },
      { view: "League", sort: { key: "champion", descending: true } },
      { view: "East", sort: { key: "team", descending: false } },
      { view: "East", sort: { key: "team", descending: true } },
      { view: "West", sort: { key: "projectedWins", descending: false } },
      { view: "League", sort: { key: "ratingNow", descending: false } },
    ];
    for (const partial of cases) {
      const query: OddsQuery = { ...partial, chart: ODDS_DEFAULT.chart };
      expect(parseOddsQuery(serializeOddsQuery(query))).toEqual(query);
    }
  });

  it("writes readable links and omits a column's own default direction", () => {
    expect(serializeOddsQuery({ ...ODDS_DEFAULT, view: "West", sort: { key: "champion", descending: true } })).toBe("?conf=west&sort=title");
    expect(serializeOddsQuery({ ...ODDS_DEFAULT, view: "East", sort: { key: "team", descending: false } })).toBe("?sort=team");
    expect(serializeOddsQuery({ ...ODDS_DEFAULT, view: "League", sort: { key: "makePlayoffs", descending: false } })).toBe(
      "?conf=all&sort=playoffs&dir=asc",
    );
  });

  it("falls back to defaults on anything unknown", () => {
    expect(parseOddsQuery("?conf=north&sort=height&dir=up")).toEqual(ODDS_DEFAULT);
    expect(parseOddsQuery("?conf=WEST&sort=Title")).toEqual({ ...ODDS_DEFAULT, view: "West", sort: { key: "champion", descending: true } });
  });

  it("reads the conference as other pages spell it, and its own spelling first", () => {
    expect(parseOddsQuery("?conference=west").view).toBe("West");
    expect(parseOddsQuery("?conference=west&conf=all").view).toBe("League");
    expect(serializeOddsQuery(parseOddsQuery("?conference=west"))).toBe("?conf=west");
  });

  it("keeps the chart's measure and the kept team beside the table's keys", () => {
    const celtics = teamBySlug("bos")!.id;
    const query: OddsQuery = { view: "West", sort: ODDS_DEFAULT.sort, chart: { measure: "champion", team: celtics } };
    expect(serializeOddsQuery(query)).toBe("?conf=west&measure=title&team=bos");
    expect(parseOddsQuery("?conf=west&measure=title&team=bos")).toEqual(query);
    expect(parseOddsQuery("?measure=wins").chart).toEqual({ measure: "projectedWins", team: null });
    expect(parseOddsQuery("?measure=height&team=nowhere").chart).toEqual(ODDS_DEFAULT.chart);
    expect(parseOddsQuery("?measure=playoffs&team=bos").chart).toEqual({ measure: "makePlayoffs", team: celtics });
    expect(serializeOddsQuery({ ...ODDS_DEFAULT, chart: { measure: "makePlayoffs", team: null } })).toBe("");
  });
});

describe("odds table order", () => {
  const row = (name: string, conference: "East" | "West", projectedWins: number, champion: number, ratingNow: number | null = 0): OddsRow =>
    ({ teamId: name, name, conference, projectedWins, champion, rating: projectedWins / 10, ratingNow }) as OddsRow;
  const east = Array.from({ length: 15 }, (_, i) => row(`Team ${String.fromCharCode(79 - i)}`, "East", 60 - 3 * i, i === 3 ? 0.4 : 0.01 * (15 - i)));
  const west = [row("Alpha", "West", 58, 0.3), row("Beta", "West", 41, 0.02)];
  const all = [...west, ...east];
  const order = (query: Partial<Pick<OddsQuery, "view" | "sort">>) => oddsOrder(all, { ...ODDS_DEFAULT, ...query });

  it("shows one conference by wins, with rules over the seventh and the eleventh place", () => {
    const rows = order({});
    expect(rows).toHaveLength(15);
    expect(rows.map(({ place }) => place)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(rows.flatMap(({ cut }, i) => (cut ? [[i, cut]] : []))).toEqual([
      [6, "play-in"],
      [10, "out"],
    ]);
  });

  it("draws no rules where the order is not the seeds'", () => {
    const ruled = (query: Parameters<typeof order>[0]) => order(query).some(({ cut }) => cut !== null);
    expect(ruled({ view: "League" })).toBe(false);
    expect(ruled({ sort: { key: "champion", descending: true } })).toBe(false);
    expect(ruled({ sort: { key: "projectedWins", descending: false } })).toBe(false);
  });

  it("keeps a team's place when the column is turned round", () => {
    const [last, ...rest] = order({ sort: { key: "projectedWins", descending: false } });
    expect(last.place).toBe(15);
    expect(rest.at(-1)?.place).toBe(1);
    expect(order({ sort: { key: "champion", descending: true } })[0]).toMatchObject({ row: { teamId: "Team L" }, place: 1 });
  });

  it("counts places down in order even where the numbers are level", () => {
    const level = [row("One", "West", 26, 0), row("Two", "West", 16, 0), row("Three", "West", 24, 0.001)];
    const places = (descending: boolean) => oddsOrder(level, { view: "West", sort: { key: "champion", descending } }).map(({ place }) => place);
    expect(places(true)).toEqual([1, 2, 3]);
    expect(places(false)).toEqual([3, 2, 1]);
  });

  it("goes by name with places by wins, and breaks a tie by wins", () => {
    const named = order({ view: "West", sort: { key: "team", descending: false } });
    expect(named.map(({ row: { name }, place }) => [name, place])).toEqual([
      ["Alpha", 1],
      ["Beta", 2],
    ]);
    const level = oddsOrder([row("One", "West", 30, 0), row("Two", "West", 44, 0)], { view: "West", sort: { key: "champion", descending: true } });
    expect(level.map(({ row: { name } }) => name)).toEqual(["Two", "One"]);
  });

  it("falls back to the full rating when a model has no absences", () => {
    const rows = [row("One", "West", 30, 0, null), row("Two", "West", 44, 0, null)];
    expect(oddsOrder(rows, { view: "West", sort: { key: "ratingNow", descending: true } })[0].row.name).toBe("Two");
  });
});
