// The ratings page's numbers. Expected values were worked out by a separate Python script
// from the same fixture (the state published 2026-12-21), not read off this code.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RATINGS_DEFAULT, queryRatings, ratingsPlaces } from "@/app/rankings/query";
import { addDays } from "@/lib/season/dates";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import type { SeasonGame } from "@/lib/season/types";
import { change7Baseline, homeCourt, pairGap, ratingsAxis, ratingsView, type RatingsState } from "@/lib/view/ratings";
import { closeNote, headTitle, linesLabel, phoneKey, ratingsNotes, seasonHead, seasonNote } from "@/lib/view/ratings-copy";
import { conferenceOrder, ratingRanks } from "@/lib/view/teams";

const state = JSON.parse(readFileSync(new URL("./fixtures/ratings-state-2026-12-21.json", import.meta.url), "utf8")) as RatingsState;
const SPURS = "24";
const BUCKS = "15";

/** A history of the given dates: every team at `rating(date index)` points per game. */
function history(dates: string[], rating: (index: number) => number = () => 0): OddsHistoryFile {
  const teamIds = state.teamOrder;
  const matrix = dates.map((_, index) => teamIds.map(() => rating(index)));
  return {
    version: 1,
    season: state.season,
    seasonLabel: "2026-27",
    teamIds,
    dates,
    makePlayoffs: matrix,
    topSix: matrix,
    playIn: matrix,
    champion: matrix,
    projectedWins: matrix,
    rating: matrix,
  };
}

/** `count` consecutive dates ending `gap` days before the slate. */
const datesEnding = (gap: number, count: number) => Array.from({ length: count }, (_, index) => addDays(state.slateEtDate, index - gap - count + 1));

const rowOf = (view: ReturnType<typeof ratingsView>, teamId: string) => view.rows.find((row) => row.teamId === teamId)!;

describe("the ratings table's numbers", () => {
  const view = ratingsView(state, null, []);

  it("puts each published rating on the Elo scale", () => {
    expect(rowOf(view, SPURS)).toMatchObject({ name: "San Antonio Spurs", conference: "West", elo: 1665, band: 42, eloNow: 1585, cost: -80 });
    expect(rowOf(view, "2")).toMatchObject({ elo: 1650, band: 43, eloNow: 1597, cost: -53 });
    expect(rowOf(view, "28")).toMatchObject({ elo: 1557, band: 44, eloNow: 1366, cost: -191 });
    expect(rowOf(view, "6")).toMatchObject({ elo: 1522, band: 45, eloNow: 1422, cost: -100 });
    expect(rowOf(view, BUCKS)).toMatchObject({ elo: 1299, eloNow: 1188, cost: -111 });
    expect(rowOf(view, "23")).toMatchObject({ elo: 1290, eloNow: 1266, cost: -24 });
  });

  it("lists all 30 from best to worst, ranked by the unrounded rating", () => {
    expect(view.rows).toHaveLength(30);
    const places = ratingsPlaces(view.rows, "rating");
    expect(view.rows.map((row) => places.get(row.teamId))).toEqual(Array.from({ length: 30 }, (_, index) => index + 1));
    // The same places as the ranks on game cards and team pages.
    expect(Object.fromEntries(places)).toEqual(ratingRanks(state.forecast.teams));
  });

  it("ranks by the rating now when that is the sorted column", () => {
    const full = ratingsPlaces(view.rows, "rating");
    const now = ratingsPlaces(view.rows, "now");
    // Milwaukee: 29th at full strength, last with its current absences.
    expect([full.get(BUCKS), now.get(BUCKS)]).toEqual([29, 30]);
    expect([full.get("23"), now.get("23")]).toEqual([30, 29]);
    const sorted = queryRatings(view.rows, { view: "League", sort: { key: "now", descending: true } });
    expect(sorted.map((row) => now.get(row.teamId))).toEqual(Array.from({ length: 30 }, (_, index) => index + 1));
  });

  it("averages 1500 at full strength, and says what it averages now", () => {
    expect(view.rows.reduce((sum, row) => sum + row.elo, 0) / 30).toBeCloseTo(1500, 0);
    expect(view.nowAverage).toBe(1411);
  });

  it("prints a charge that adds up to the printed numbers", () => {
    for (const row of view.rows) expect(row.elo + row.cost!).toBe(row.eloNow);
  });

  it("summarizes the likely ranges and the absence charges", () => {
    expect(view.band).toEqual({ low: 42, high: 45 });
    expect(view.pairGap).toBe(60);
    expect(pairGap(state)).toBe(60);
    // Brooklyn and Sacramento both print −24; the smaller unrounded charge is named.
    expect(view.cost!.least.elo).toBe(-24);
    expect(view.cost!.most).toEqual({ code: "TOR", elo: -191 });
  });

  it("names the smallest and largest charges as printed, when rounding turns two around", () => {
    // Everyone else is charged 1.5 points (−33). `most` prints −45 on a charge just under the
    // −44 beside it; `least` prints 0 on a charge larger than the one that prints −1.
    const changed: Record<string, [rating: number, now: number]> = {
      [SPURS]: [0.022, -2], // 2.022 points, −44
      [BUCKS]: [0.023, -1.978], // 2.001 points, −45
      "2": [0.024, 0.019], // 0.005 points, −1
      "28": [0, -0.02], // 0.020 points, 0
    };
    const ratings = (teamId: string) => changed[teamId] ?? [1, -0.5];
    const turned = ratingsView(
      {
        ...state,
        currentRatings: Object.fromEntries(state.teamOrder.map((teamId) => [teamId, ratings(teamId)[1]])),
        forecast: { ...state.forecast, teams: state.forecast.teams.map((team) => ({ ...team, rating: ratings(team.teamId)[0] })) },
      },
      null,
      [],
    );
    expect([SPURS, BUCKS, "2", "28"].map((teamId) => rowOf(turned, teamId).cost! + 0)).toEqual([-44, -45, -1, 0]);
    expect(turned.cost).toEqual({ least: { code: "TOR", elo: 0 }, most: { code: "MIL", elo: -45 } });
  });

  it("sorts by record in the order /teams lists each conference", () => {
    // Today's records, then ones full of ties: the same share from more games, no wins, no games.
    const tied = [[10, 5], [20, 10], [5, 10], [10, 20], [0, 1], [0, 5], [0, 0], [7, 7]];
    const ties = state.forecast.teams.map((team, index) => ({ ...team, wins: tied[index % 8][0], losses: tied[index % 8][1] }));
    for (const teams of [state.forecast.teams, ties]) {
      const { rows } = ratingsView({ ...state, forecast: { ...state.forecast, teams } }, null, []);
      for (const conference of ["East", "West"] as const) {
        const sorted = queryRatings(rows, { ...RATINGS_DEFAULT, view: conference, sort: { key: "record", descending: true } });
        expect(sorted.map((row) => row.teamId)).toEqual(conferenceOrder(teams, conference).map((team) => team.teamId));
      }
    }
  });

  it("reads home court from the same state", () => {
    expect(homeCourt(state)!.points).toBeCloseTo(1.504, 3);
    expect(homeCourt(state)!.elo).toBe(33);
    expect(homeCourt({ teamOrder: state.teamOrder, ratings: { mean: state.ratings.mean.slice(0, 30), cov: [] } })).toBeNull();
  });
});

describe("the axis", () => {
  it("holds every mark and has a tick each 100", () => {
    const { axis, rows } = ratingsView(state, null, []);
    expect(axis).toEqual({ domain: [1150, 1750], ticks: [1200, 1300, 1400, 1500, 1600, 1700] });
    for (const { elo, band, eloNow } of rows) {
      for (const mark of [elo - band!, elo + band!, eloNow!]) {
        expect(mark).toBeGreaterThanOrEqual(axis.domain[0]);
        expect(mark).toBeLessThanOrEqual(axis.domain[1]);
      }
    }
  });

  it("never shows less than 1150 to 1750, and widens for an outlier", () => {
    expect(ratingsAxis([{ elo: 1500, band: 40, eloNow: 1450 }])).toEqual({ domain: [1150, 1750], ticks: [1200, 1300, 1400, 1500, 1600, 1700] });
    expect(ratingsAxis([{ elo: 1790, band: 45, eloNow: 1049 }])).toEqual({
      domain: [950, 1850],
      ticks: [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800],
    });
    expect(ratingsAxis([]).domain).toEqual([1150, 1750]);
  });

  it("ends halfway between two ticks whatever the marks, so no label sticks out over the edge", () => {
    for (let lowest = 1000; lowest <= 1160; lowest += 1) {
      const { domain, ticks } = ratingsAxis([{ elo: 1500, band: null, eloNow: lowest }, { elo: 2900 - lowest, band: null, eloNow: null }]);
      expect(ticks[0] - domain[0]).toBe(50);
      expect(domain[1] - ticks.at(-1)!).toBe(50);
      expect(domain[0]).toBeLessThanOrEqual(lowest);
      expect(domain[1]).toBeGreaterThanOrEqual(2900 - lowest);
      expect(ticks).toContain(1500);
      expect(ticks.length).toBe((domain[1] - domain[0]) / 100);
    }
  });
});

describe("the 7-day change", () => {
  it("starts from the last date at least 7 days back, reaching at most 10", () => {
    const slate = "2026-12-21";
    expect(change7Baseline(["2026-12-13", "2026-12-14", "2026-12-15"], slate)).toBe("2026-12-14");
    expect(change7Baseline(["2026-12-12", "2026-12-13", "2026-12-15"], slate)).toBe("2026-12-13");
    expect(change7Baseline(["2026-12-11", "2026-12-20"], slate)).toBe("2026-12-11");
    expect(change7Baseline(["2026-12-10", "2026-12-20"], slate)).toBeNull();
    expect(change7Baseline(["2026-12-18", "2026-12-19", "2026-12-20"], slate)).toBeNull();
    expect(change7Baseline([], slate)).toBeNull();
  });

  it("is the difference of the two printed numbers", () => {
    // Twenty days ending yesterday, every team at +1.0 (1522) until the last six days.
    const view = ratingsView(state, history(datesEnding(1, 20), (index) => (index < 14 ? 1 : 9)), []);
    expect(view.change7Since).toBe("2026-12-14");
    expect(rowOf(view, SPURS).change7).toBe(1665 - 1522);
    expect(rowOf(view, BUCKS).change7).toBe(1299 - 1522);
  });

  it("is left out in the first week", () => {
    const view = ratingsView(state, history(datesEnding(1, 5)), []);
    expect(view.change7Since).toBeNull();
    expect(view.rows.every((row) => row.change7 === null)).toBe(true);
    expect(view.spark).not.toBeNull();
    expect(headTitle("change7", null)).toMatch(/^Not available yet/);
    expect(phoneKey(view)).not.toContain("7 days");
  });
});

describe("the season line", () => {
  it("runs from the first published date to today, by calendar day", () => {
    const dates = ["2026-12-01", "2026-12-02", "2026-12-11"];
    const view = ratingsView(state, history(dates, (index) => index), []);
    expect(view.spark!.since).toBe("2026-12-01");
    expect(view.spark!.x).toEqual([0, 0.05, 0.5, 1]);
    expect(rowOf(view, SPURS).spark).toEqual([1500, 1522, 1544, 1665]);
    // The same units for every team: the widest range fills the height (Sacramento, 1544 to 1290).
    expect(view.spark!.span).toBe(254);
  });

  it("uses today's published rating, not the history's own row for today", () => {
    const view = ratingsView(state, history([...datesEnding(1, 2), state.slateEtDate], () => 20), []);
    expect(rowOf(view, SPURS).spark).toEqual([1940, 1940, 1665]);
  });

  it("keeps a quiet start flat rather than stretching it", () => {
    const quiet = { ...state, forecast: { ...state.forecast, teams: state.forecast.teams.map((team) => ({ ...team, rating: 0.1 })) } };
    expect(ratingsView(quiet, history(datesEnding(1, 3)), []).spark!.span).toBe(50);
  });

  it("skips a day whose ratings are not all numbers", () => {
    const file = history(datesEnding(1, 3), (index) => index);
    file.rating[1] = file.rating[1].map((value, team) => (team === 4 ? NaN : value));
    expect(rowOf(ratingsView(state, file, []), SPURS).spark).toEqual([1500, 1544, 1665]);
    file.rating[2] = file.rating[2].slice(1);
    expect(rowOf(ratingsView(state, file, []), SPURS).spark).toEqual([1500, 1665]);
  });
});

describe("Classic Elo beside it", () => {
  const KNICKS = "18";
  const game = (homeId: string, awayId: string, homeScore: number, awayScore: number, day: number): SeasonGame => ({
    id: `game-${day}`,
    season: 2027,
    kind: "regular",
    tipUtc: `2026-11-0${day}T00:00Z`,
    etDate: `2026-11-0${day}`,
    homeId,
    awayId,
    neutral: false,
    status: "final",
    homeScore,
    awayScore,
  });

  it("opens the season on last season's ratings, a quarter of the way to 1505", () => {
    const view = ratingsView(state, null, []);
    expect(view.classicShown).toBe(true);
    expect(rowOf(view, KNICKS).classic).toEqual({ elo: 1736, rank: 1 });
    expect(rowOf(view, SPURS).classic).toEqual({ elo: 1706, rank: 2 });
    expect(view.rows.map((row) => row.classic!.rank).sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, index) => index + 1));
  });

  it("follows the season's finals and leaves the 548 rating alone", () => {
    const before = ratingsView(state, null, []);
    const after = ratingsView(state, null, [game(SPURS, KNICKS, 120, 90, 1), game(KNICKS, SPURS, 95, 118, 2)]);
    expect(rowOf(after, SPURS).classic!.rank).toBe(1);
    expect(rowOf(after, KNICKS).classic!.rank).toBeGreaterThan(1);
    const rest = ({ rows }: typeof before) => rows.map((row) => ({ ...row, classic: null }));
    expect(rest(after)).toEqual(rest(before));
  });

  it("is hidden, and the rest stands, when it cannot be worked out", () => {
    // Next season before its starting ratings are stored; a final with no winner.
    for (const view of [ratingsView({ ...state, season: 2028 }, null, []), ratingsView(state, null, [game(SPURS, KNICKS, 100, 100, 1)])]) {
      expect(view.classicShown).toBe(false);
      expect(view.rows.every((row) => row.classic === null)).toBe(true);
      expect(rowOf(view, SPURS)).toMatchObject({ elo: 1665, eloNow: 1585 });
    }
  });
});

describe("missing data", () => {
  it("shows no history when there is none, or it is another season's or lacks a team", () => {
    const dates = datesEnding(1, 12);
    const short = history(dates);
    for (const file of [null, history([]), history([state.slateEtDate]), { ...history(dates), season: 2026 }, { ...short, teamIds: short.teamIds.slice(1) }]) {
      const view = ratingsView(state, file, []);
      expect(view.spark).toBeNull();
      expect(view.change7Since).toBeNull();
      expect(view.rows.every((row) => row.spark === null && row.change7 === null)).toBe(true);
      expect(rowOf(view, SPURS).elo).toBe(1665);
    }
  });

  it("has no Now while the model does not count absences", () => {
    const view = ratingsView({ ...state, injury: null }, null, []);
    expect(view.modeled).toBe(false);
    expect(view.rows.every((row) => row.eloNow === null && row.cost === null)).toBe(true);
    expect(view.nowAverage).toBeNull();
    expect(view.cost).toBeNull();
    expect(ratingsNotes(view).map((note) => note.lead)).toEqual(["The likely range", "Not game odds."]);
    expect(phoneKey(view)).not.toContain("absences");
  });

  it("leaves one team's Now blank and says nothing about the league's", () => {
    const currentRatings = Object.fromEntries(Object.entries(state.currentRatings).filter(([teamId]) => teamId !== BUCKS));
    const view = ratingsView({ ...state, currentRatings }, null, []);
    expect(rowOf(view, BUCKS)).toMatchObject({ elo: 1299, eloNow: null, cost: null });
    expect(rowOf(view, SPURS).eloNow).toBe(1585);
    expect(view.nowAverage).toBeNull();
    expect(view.cost).toBeNull();
  });

  it("drops the likely range when the covariance is unusable", () => {
    for (const cov of [[], state.ratings.cov.slice(1), state.ratings.cov.map((value, index) => (index === 40 ? NaN : value))]) {
      const view = ratingsView({ ...state, ratings: { ...state.ratings, cov } }, null, []);
      expect(view.band).toBeNull();
      expect(view.pairGap).toBeNull();
      expect(view.rows.every((row) => row.band === null)).toBe(true);
      expect(ratingsNotes(view).map((note) => note.lead)).toEqual(["Now", "Not game odds."]);
    }
  });
});

describe("the notes", () => {
  it("state today's numbers", () => {
    const [range, now, odds] = ratingsNotes(ratingsView(state, null, [])).map(({ lead, text }) => `${lead} ${text}`);
    expect(range).toContain("Today it is ±42 to ±45 points (one standard deviation), so teams within about 60 points of each other are not reliably ordered.");
    // A no-break space holds each charge to its team.
    expect(now).toMatch(/from −24\u00a0\((?:BKN|SAC)\) to −191\u00a0\(TOR\) today/);
    expect(now).toContain("the league average now is 1411, not 1500");
    expect(odds).toContain("548 does not compute game odds from this number");
  });

  it("write one width once", () => {
    const [range] = ratingsNotes({ ...ratingsView(state, null, []), band: { low: 44, high: 44 } });
    expect(range.text).toContain("Today it is ±44 points (one standard deviation), so");
    expect(closeNote({ band: { low: 44, high: 44 }, pairGap: 60 })).toContain("one standard deviation is 44 points.");
  });

  it("say under the picture how close two teams can be, and only that it is an estimate without a range", () => {
    expect(closeNote(ratingsView(state, null, []))).toBe(
      "Teams within about 60 points of each other are not reliably ordered: one standard deviation is 42 to 45 points. A rating is the model's estimate, not game odds.",
    );
    expect(closeNote({ band: null, pairGap: null })).toBe("A rating is the model's estimate, not game odds.");
  });

  it("explain the season line and the week from the dates there are", () => {
    const both = seasonNote({ since: "2026-10-31", change7Since: "2026-12-14" })!;
    expect(both.lead).toBe("The season line");
    expect(both.text).toMatch(/^is the rating at full strength as published each day since Oct 31\./);
    expect(both.text).toContain("When the published model changed, the line carries that change too. 7 days is the change since Dec 14. Title is the chance of winning the championship.");
    expect(seasonNote({ since: "2026-12-18", change7Since: null })!.text).not.toContain("7 days");
    expect(seasonNote({ since: null, change7Since: "2026-12-14" })).toEqual({
      lead: "7 days",
      text: "is the change since Dec 14. Title is the chance of winning the championship.",
    });
    expect(seasonNote({ since: null, change7Since: null })).toBeNull();
    expect(seasonHead("2026-10-31")).toBe("Since Oct 31");
    expect(headTitle("change7", "2026-12-14")).toBe("Change in the rating at full strength since Dec 14");
  });

  it("put the picture's longest moves into words", () => {
    expect(linesLabel([])).toBe("Each team's place at full strength joined to its place now.");
    expect(linesLabel([{ teamId: "28", from: 8, to: 22 }])).toContain("The longest move is the Raptors, 8th to 22nd.");
    expect(linesLabel([{ teamId: "28", from: 8, to: 22 }, { teamId: "7", from: 21, to: 11 }])).toContain("The longest moves are the Raptors, 8th to 22nd; the Nuggets, 21st to 11th.");
  });
});
