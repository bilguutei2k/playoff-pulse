import { describe, expect, it } from "vitest";
import { LIVE_PARAMS } from "@/lib/season/params";
import type { GameProjection, ProjectionsFile, TeamInjuriesFile, TeamInjuryList } from "@/lib/season/projections";
import { createFilterState, predictGame } from "@/lib/season/ratings";
import { HCA_INDEX } from "@/lib/season/teams";
import type { LiveState, PublishedAbsence, SeasonGame } from "@/lib/season/types";
import {
  buildInjuryPage,
  chancesLost,
  dayNote,
  dayTitle,
  injuryMarks,
  injuryScale,
  reportWhen,
  restOfDay,
  type InjuryPerson,
} from "@/lib/view/injury-page";

const IND = "11";
const ATL = "1";
const DET = "8";
const PHI = "20";
const ORL = "19";
const BOS = "2";
const NOP = "3";

const filter = createFilterState(LIVE_PARAMS);
filter.mean[HCA_INDEX] = 2.5;
const ratings = { mean: [...filter.mean], cov: [...filter.cov] } as unknown as LiveState["ratings"];

const REPORT = { kind: "report", reportAt: "2026-11-04T01:30", stale: false } as const;
const CURRENT = { kind: "current-absences" } as const;

const list = (teamId: string, extra: Partial<TeamInjuryList> = {}): TeamInjuryList => ({
  teamId,
  nextGame: null,
  basis: REPORT,
  report: { at: "2026-11-04T01:30", file: "2026-11-04_01_30AM", stale: false },
  filing: "filed",
  absencePoints: 0,
  rows: [],
  ...extra,
});

function projection(gameId: string, etDate: string, homeId: string, awayId: string, extra: Partial<GameProjection> = {}): GameProjection {
  const absencePoints = extra.absencePoints ?? { home: 0, away: 0 };
  const context = { homeId, awayId, neutral: false, playoff: false, homeOnBackToBack: false, awayOnBackToBack: false };
  const { expectedMargin, homeWinProbability } = predictGame(filter, context, LIVE_PARAMS, absencePoints.away - absencePoints.home);
  return {
    gameId,
    etDate,
    tipUtc: `${etDate}T23:00Z`,
    homeId,
    awayId,
    neutral: false,
    kind: "regular",
    homeWinProbability,
    awayWinProbability: 1 - homeWinProbability,
    expectedMargin,
    homeOnBackToBack: false,
    awayOnBackToBack: false,
    basis: REPORT,
    unfiled: { home: false, away: false },
    drivers: { home: [], away: [] },
    driversComplete: true,
    ...extra,
    absencePoints,
  } as GameProjection;
}

const absence = (teamId: string, athleteId: string, extra: Partial<PublishedAbsence> = {}): PublishedAbsence =>
  ({ teamId, athleteId, name: athleteId, status: "O", reason: "Injury/Illness - Left Knee Sprain", class: "injury", gamesMissed: 4, expectedGames: 6.4, points: 1, ...extra }) as PublishedAbsence;

const lists: TeamInjuriesFile = {
  version: 1,
  season: 2027,
  seasonLabel: "2026-27",
  modelVersion: "v2",
  teams: [
    list(IND, {
      nextGame: { gameId: "g3", etDate: "2026-11-04", tipUtc: "2026-11-05T00:00Z", opponentId: ATL, home: true },
      absencePoints: 3.4,
      rows: [
        { athleteId: "202", name: "Larry Nance Jr.", source: "report", status: "Q", reason: "Injury/Illness - Left Adductor / Groin Soreness", gamesMissed: 0, points: 0.3 },
        { athleteId: "200", name: "Tyrese Haliburton", source: "report", status: "O", reason: "Injury/Illness - Left Hamstring Strain", gamesMissed: 3, points: 3.1 },
        { athleteId: "203", name: "Pascal Siakam", source: "box-score", status: null, reason: null, gamesMissed: 1, points: 0 },
        { athleteId: "204", name: "Obi Toppin", source: "report", status: "P", reason: null, gamesMissed: 0, points: 0.01 },
      ],
    }),
    list(ATL, {
      nextGame: { gameId: "g3", etDate: "2026-11-04", tipUtc: "2026-11-05T00:00Z", opponentId: IND, home: false },
      filing: "not-yet-submitted",
      absencePoints: 2.2,
      rows: [
        { athleteId: "300", name: "Jalen Johnson", source: "box-score", status: null, reason: null, gamesMissed: 2, points: 1.5 },
        { athleteId: "301", name: "CJ McCollum", source: "box-score", status: null, reason: null, gamesMissed: 5, points: 0.7 },
      ],
    }),
    list(PHI, { nextGame: { gameId: "g4", etDate: "2026-11-04", tipUtc: "2026-11-05T00:30Z", opponentId: DET, home: true }, rows: [
      { athleteId: "500", name: "Joel Embiid", source: "report", status: "O", reason: "Injury/Illness - Left Knee, Injury Management", gamesMissed: 1, points: 3.2 },
    ], absencePoints: 3.2 }),
    list(DET, { nextGame: { gameId: "g4", etDate: "2026-11-04", tipUtc: "2026-11-05T00:30Z", opponentId: PHI, home: false }, filing: "not-listed" }),
    list(ORL, {
      nextGame: { gameId: "g9", etDate: "2026-11-06", tipUtc: "2026-11-07T00:00Z", opponentId: DET, home: true },
      basis: CURRENT,
      report: null,
      filing: null,
      absencePoints: 2.6,
      rows: [{ athleteId: "400", name: "Paolo Banchero", source: "box-score", status: "O", reason: "Injury/Illness - Right High Ankle Sprain", gamesMissed: 2, points: 2.6 }],
    }),
    list(BOS),
  ],
};

const projections: ProjectionsFile = {
  version: 1,
  season: 2027,
  seasonLabel: "2026-27",
  modelVersion: "v2",
  label: "",
  fromEtDate: "2026-11-04",
  throughEtDate: "2026-11-10",
  ratingsHash: "x",
  ratingsThroughUtc: null,
  games: [
    projection("g4", "2026-11-04", PHI, DET, { tipUtc: "2026-11-05T00:30Z", absencePoints: { home: 3.2, away: 0 } }),
    projection("g3", "2026-11-04", IND, ATL, { tipUtc: "2026-11-05T00:00Z", absencePoints: { home: 3.4, away: 2.2 }, unfiled: { home: false, away: true } }),
    projection("g5", "2026-11-05", PHI, IND, {
      basis: CURRENT,
      absencePoints: { home: 3.2, away: 1.4 },
      drivers: {
        home: [{ athleteId: "500", name: "Joel Embiid", status: null, points: 3.2 }],
        away: [{ athleteId: "777", name: "Bennedict Mathurin", status: null, points: 1.4 }],
      },
    }),
    projection("g9", "2026-11-06", ORL, DET, { basis: CURRENT, tipUtc: "2026-11-07T00:00Z", absencePoints: { home: 2.6, away: 0 } }),
  ],
};

const absences = [absence(ATL, "300", { reason: "Injury/Illness - Left Ankle Sprain", expectedGames: 0.2 }), absence(PHI, "500", { notExpectedBack: { since: "2026-11-01", label: "Stepped away (Nov 1) · not expected back" } })];

const seasonGame = (id: string, etDate: string, homeId: string, awayId: string, status: SeasonGame["status"] = "scheduled", tipUtc = `${etDate}T23:00Z`) =>
  ({ id, etDate, homeId, awayId, status, tipUtc }) as SeasonGame;

const build = (extra: Partial<Parameters<typeof buildInjuryPage>[0]> = {}) =>
  buildInjuryPage({
    lists,
    projections,
    state: { absences, ratings, params: LIVE_PARAMS },
    seasonGames: [],
    nowIso: "2026-11-04T20:00:00Z",
    today: "2026-11-04",
    ...extra,
  });

describe("words", () => {
  it("names a day by its weekday, with the date once another week could be meant", () => {
    expect(dayTitle("2026-12-22", "2026-12-22")).toBe("Tuesday");
    expect(dayTitle("2026-12-28", "2026-12-22")).toBe("Monday");
    expect(dayTitle("2026-12-29", "2026-12-22")).toBe("Tuesday, December 29");
    expect(dayTitle("2027-02-25", "2027-02-14")).toBe("Thursday, February 25");
    expect(dayTitle("2026-12-21", "2026-12-22")).toBe("Monday, December 21");
  });
  it("prints a report's time in Pacific, on the evening it belongs to", () => {
    expect(reportWhen("2026-12-21T22:30", "2026-12-22")).toBe("Monday, 7:30 PM PST");
    // Half past midnight in New York is still Monday evening in California.
    expect(reportWhen("2026-12-22T00:30", "2026-12-22")).toBe("Monday, 9:30 PM PST");
    expect(reportWhen("2026-12-22T02:45", "2026-12-22")).toBe("Monday, 11:45 PM PST");
    expect(reportWhen("2026-12-22T03:00", "2026-12-22")).toBe("Tuesday, 12:00 AM PST");
    expect(reportWhen("2026-07-05T13:00", "2026-07-06")).toBe("Sunday, 10:00 AM PDT");
  });
  it("dates a report from another week", () => {
    expect(reportWhen("2026-12-10T13:00", "2026-12-22")).toMatch(/Dec 10/);
  });
  it("says which report a day counts and who has not filed", () => {
    const game = (filings: Array<"filed" | "not-submitted" | "no-report">, basis: GameProjection["basis"] = REPORT) => ({ basis, filings });
    expect(dayNote([game(["no-report", "no-report"], CURRENT)], "2026-11-04").text).toBe("No report yet, so the last one and the box scores count");
    expect(dayNote([game(["filed", "filed"])], "2026-11-04")).toEqual({ text: "On the NBA report of Tuesday, 10:30 PM PST" });
    expect(dayNote([game(["filed", "not-submitted"])], "2026-11-04").text).toBe("On the NBA report of Tuesday, 10:30 PM PST. 1 of 2 teams has not filed yet");
    expect(dayNote([game(["filed", "not-submitted"]), game(["not-submitted", "filed"])], "2026-11-04").text).toMatch(/2 of 4 teams have not filed yet$/);
    expect(dayNote([game(["not-submitted", "not-submitted"])], "2026-11-04").text).toBe("No team has filed yet, so the last report and the box scores count");
    expect(dayNote([game(["filed", "filed"], { ...REPORT, stale: true })], "2026-11-04").text).toMatch(/, the last one that could be read$/);
  });
  it("accounts for the games without bars", () => {
    const now = Date.parse("2026-11-04T23:30Z");
    const day = [
      seasonGame("a", "2026-11-04", IND, ATL, "final", "2026-11-04T20:00Z"),
      seasonGame("b", "2026-11-04", PHI, DET, "scheduled", "2026-11-04T23:00Z"),
      seasonGame("c", "2026-11-04", ORL, BOS, "scheduled", "2026-11-05T03:00Z"),
    ];
    expect(restOfDay(day, now, "Wednesday")).toEqual({
      text: "2 of Wednesday's 3 games have started. The players each forecast counted are on its game page.",
      games: true,
    });
    expect(restOfDay(day.slice(1), now, "Wednesday")!.text).toMatch(/^1 of Wednesday's 2 games has started\./);
    expect(restOfDay([day[2]], now, "Wednesday")).toBeNull();
    expect(restOfDay([day[2], { ...day[2], status: "postponed" }], now, "Wednesday")).toEqual({ text: "Celtics at Magic is postponed.", games: false });
    expect(restOfDay(Array.from({ length: 4 }, () => ({ ...day[2], status: "postponed" as const })), now, "Wednesday")!.text).toBe("4 games are postponed.");
    expect(restOfDay([{ ...day[2], status: "canceled" }], now, "Wednesday")).toBeNull();
  });
});

describe("the bars", () => {
  it("keeps the drawn scale until a team is missing more, then adds whole points", () => {
    expect(injuryScale(0)).toEqual({ span: 9, ticks: [2, 4, 6, 8] });
    expect(injuryScale(9)).toEqual({ span: 9, ticks: [2, 4, 6, 8] });
    expect(injuryScale(9.01).span).toBe(10);
    expect(injuryScale(12.9)).toEqual({ span: 13, ticks: [3, 6, 9, 12] });
    expect(injuryScale(17)).toEqual({ span: 17, ticks: [4, 8, 12, 16] });
    expect(injuryScale(24.2)).toEqual({ span: 25, ticks: [5, 10, 15, 20, 25] });
    expect(injuryScale(41).ticks).toEqual([10, 20, 30, 40]);
  });

  const player = (name: string, points: number, certain = true): InjuryPerson => ({
    key: name, athleteId: null, name, label: certain ? "Out" : "Questionable", certain, reason: "", points, pointsText: `−${points.toFixed(1)}`, back: null, filter: certain ? "O" : "Q",
  });
  it("draws a block for everyone who counts at least a twentieth of a point", () => {
    const marks = injuryMarks({ people: [player("Kyrie Irving", 2.3), player("A Small", 0.05), player("A Sliver", 0.049), player("A Zero", 0)] }, 9);
    expect(marks.map((mark) => mark.points)).toEqual([2.3, 0.05]);
    expect(marks[0]).toMatchObject({ name: "Irving", tip: "Kyrie Irving, out, −2.3", outer: false });
    expect(marks[1].name).toBeNull();
  });
  it("joins only hollow blocks that stand side by side", () => {
    const marks = injuryMarks({ people: [player("A", 2, false), player("B", 1), player("C", 0.4, false), player("D", 0.3, false), player("E", 0.01, false)] }, 9);
    // E gets no block, so D is the last and joins nothing.
    expect(marks.map((mark) => mark.joined)).toEqual([false, false, true, false]);
  });
  it("opens a tip toward the middle once its block is past half way", () => {
    const marks = injuryMarks({ people: [player("A", 4), player("B", 4)] }, 9);
    expect(marks.map((mark) => mark.outer)).toEqual([false, true]);
  });
  it("draws nothing for a side that misses nobody", () => {
    expect(injuryMarks({ people: [] }, 9)).toEqual([]);
  });
});

describe("chance lost", () => {
  const state = { ratings, params: LIVE_PARAMS };
  it("shows the side its absences cost more, largest loss first", () => {
    const rows = chancesLost(projections.games, state);
    expect(rows.map((row) => row.teamId)).toEqual([PHI, ORL, PHI, IND]);
    for (const row of rows) expect(row.healthy).toBeGreaterThan(row.now);
    const gaps = rows.map((row) => row.healthy - row.now);
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
    expect(rows[0]).toMatchObject({ game: "vs Pistons, Wednesday", gameShort: "vs DET, Wed" });
  });
  it("names a road side", () => {
    const road = projection("r", "2026-11-04", IND, NOP, { absencePoints: { home: 0, away: 5 } });
    expect(chancesLost([road], state)[0]).toMatchObject({ teamId: NOP, game: "at Pacers, Wednesday" });
  });
  it("says vs for both sides on a neutral floor", () => {
    const neutral = projection("n", "2026-11-04", IND, NOP);
    const { expectedMargin, homeWinProbability } = predictGame(filter, { homeId: IND, awayId: NOP, neutral: true, playoff: false, homeOnBackToBack: false, awayOnBackToBack: false }, LIVE_PARAMS, 5);
    expect(chancesLost([{ ...neutral, neutral: true, expectedMargin, homeWinProbability, absencePoints: { home: 0, away: 5 } }], state)[0].game).toBe("vs Pacers, Wednesday");
  });
  it("leaves out a game its absences do not move by a whole percent, or whose ratings differ", () => {
    expect(chancesLost([projection("e", "2026-11-04", IND, ATL, { absencePoints: { home: 4, away: 4 } })], state)).toEqual([]);
    expect(chancesLost([projection("n", "2026-11-04", IND, ATL)], state)).toEqual([]);
    const other = projection("o", "2026-11-04", IND, ATL, { absencePoints: { home: 6, away: 0 } });
    expect(chancesLost([{ ...other, expectedMargin: other.expectedMargin + 1 }], state)).toEqual([]);
  });
  it("stops at ten", () => {
    const many = Array.from({ length: 15 }, (_, i) => projection(`m${i}`, "2026-11-04", IND, ATL, { absencePoints: { home: 2 + i / 2, away: 0 } }));
    expect(chancesLost(many, state)).toHaveLength(10);
  });
});

describe("the page", () => {
  it("shows the next two days with games, most points missing first, and every other team below", () => {
    const view = build();
    expect(view.days.map((day) => [day.title, day.games.map((game) => game.gameId)])).toEqual([
      ["Wednesday", ["g3", "g4"]],
      ["Thursday", ["g5"]],
    ]);
    expect(view.others.map((other) => [other.side.teamId, other.when, other.title])).toEqual([[ORL, "vs Pistons, Friday", "Pistons at Magic"]]);
    expect(view.scale.span).toBe(9);
    expect(view.chances!.every((row) => ["g3", "g4", "g5"].includes(row.gameId))).toBe(true);
  });
  it("labels every kind of row", () => {
    const [game] = build().days[0].games;
    expect(game.home.people.map((row) => [row.name, row.label, row.certain, row.reason, row.pointsText])).toEqual([
      ["Tyrese Haliburton", "Out", true, "Left Hamstring Strain", "−3.1"],
      ["Larry Nance Jr.", "Questionable", false, "Left Adductor, Groin Soreness", "−0.3"],
      ["Obi Toppin", "Probable", false, "No reason given", "<0.1"],
      ["Pascal Siakam", "Missed last game", false, "Not on the report", "0"],
    ]);
  });
  it("names the last report where a team has not filed", () => {
    const { away } = build().days[0].games[0];
    expect(away.filing).toBe("not-submitted");
    expect(away.note).toMatch(/^Until the Hawks submit a list/);
    expect(away.people.map((row) => [row.name, row.label, row.reason])).toEqual([
      ["Jalen Johnson", "Out, last report", "Left Ankle Sprain"],
      ["CJ McCollum", "Missed last 5", "Not on a report"],
    ]);
  });
  it("reads a team that is on no list as missing nobody", () => {
    const pistons = build().days[0].games[1].away;
    expect(pistons).toMatchObject({ filing: "not-listed", people: [], total: "0.0" });
  });
  it("counts a team's second game from the projection, with what is known of each player", () => {
    const [game] = build().days[1].games;
    expect(game.source).toBe("No report for this game yet");
    expect(game.home).toMatchObject({ total: "3.2", filing: "no-report" });
    expect(game.home.people[0]).toMatchObject({ label: "Out, last report", reason: "Left Knee Sprain", back: "Stepped away (Nov 1) · not expected back" });
    expect(game.home.note).toBe("The 76ers play on Wednesday first. Their full list for this game follows that one.");
    // Nothing published says more about him than that the projection counts him.
    expect(game.away.people[0]).toMatchObject({ name: "Bennedict Mathurin", label: "Not listed", reason: "Not on a report" });
  });
  it("drops a game once it has tipped, and moves on to the next day", () => {
    const view = build({ nowIso: "2026-11-05T00:10:00Z", seasonGames: [seasonGame("g3", "2026-11-04", IND, ATL, "in-progress"), seasonGame("g4", "2026-11-04", PHI, DET, "scheduled", "2026-11-05T00:30Z")] });
    expect(view.days[0].games.map((game) => game.gameId)).toEqual(["g4"]);
    expect(view.days[0].rest!.text).toMatch(/^1 of Wednesday's 2 games has started\./);
    const later = build({ nowIso: "2026-11-05T01:00:00Z" });
    expect(later.days.map((day) => day.title)).toEqual(["Thursday", "Friday"]);
    expect(later.others).toEqual([]);
  });
  it("never draws a game the schedule has called off", () => {
    for (const status of ["postponed", "canceled"] as const) {
      const view = build({ seasonGames: [seasonGame("g3", "2026-11-04", IND, ATL, status), seasonGame("g4", "2026-11-04", PHI, DET, "scheduled", "2026-11-05T00:30Z")] });
      expect(view.days[0].games.map((game) => game.gameId)).toEqual(["g4"]);
      expect(view.chances!.some((row) => row.gameId === "g3")).toBe(false);
      expect(view.others.map((other) => other.gameId)).not.toContain("g3");
      expect(view.days[0].rest?.text ?? null).toBe(status === "postponed" ? "Hawks at Pacers is postponed." : null);
      // The lists are still published, so the players stay in the table and the team says why.
      expect(view.players.some((row) => row.name === "Tyrese Haliburton")).toBe(true);
      expect(view.teams.find((team) => team.teamId === IND)!.next).toBe(`vs Hawks, Wednesday, ${status}`);
    }
  });
  it("lists every player once, most points first, with how long the season odds count him out", () => {
    const { players, teams } = build();
    expect(players).toHaveLength(lists.teams.reduce((sum, team) => sum + team.rows.length, 0));
    expect(new Set(players.map((row) => row.key)).size).toBe(players.length);
    expect(players[0].name).toBe("Joel Embiid");
    expect(players.find((row) => row.name === "Joel Embiid")!.out).toBe("Rest of the season");
    expect(players.find((row) => row.name === "Jalen Johnson")!.out).toBe("1 more game");
    expect(players.find((row) => row.name === "Pascal Siakam")!.out).toBeNull();
    expect(teams.find((team) => team.teamId === BOS)).toMatchObject({ next: null, gameId: null, source: "No game is scheduled." });
    expect(teams.find((team) => team.teamId === ATL)!.source).toMatch(/not yet submitted\. Until the Hawks/);
  });
  it("still groups by game when projections are not published", () => {
    const view = build({ projections: null });
    expect(view.chances).toBeNull();
    expect(view.days.map((day) => day.games.map((game) => game.gameId))).toEqual([["g3", "g4"], ["g9"]]);
    const pistons = view.days[1].games[0].away;
    expect(pistons).toMatchObject({ filing: "unpublished", total: "–", people: [] });
  });
  it("has nothing to draw when no team has a game", () => {
    const view = build({ projections: { ...projections, games: [] }, lists: { ...lists, teams: [list(BOS)] } });
    expect(view.days).toEqual([]);
    expect(view.players).toEqual([]);
  });
});
