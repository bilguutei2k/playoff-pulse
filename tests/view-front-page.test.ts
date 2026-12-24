// The front page: which games it lists, the game that shows how two ratings become a chance,
// the week's moves, and the words beside them. Margins are worked out by hand from the
// fixture's ratings (Raptors 2.6130, Pistons 4.3526, home court 1.5044 points).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIVE_PARAMS } from "@/lib/season/params";
import type { LiveState } from "@/lib/season/types";
import { bracketView } from "@/lib/view/bracket";
import { moveBar } from "@/lib/view/charts/bars";
import { liveFirst, type DayGame } from "@/lib/view/day";
import {
  FRONT_STANDFIRST,
  FRONT_TITLE,
  SHARE_LINES,
  SITE_DESCRIPTION,
  SITE_TAGLINE,
  SKYLINE_NOTE,
  allGames,
  cardFoot,
  cardSentence,
  columnNumbers,
  exampleCopy,
  frontNote,
  gamesNote,
  movesNote,
  nextDayNote,
  nextDayTitle,
  noGamesNote,
  noMovesNote,
  recordLine,
  skylineLabel,
  skylineTitle,
  tableCaption,
  titleNote,
} from "@/lib/view/front-copy";
import { biggestMoves, daySettled, forecastExample, modelChangeWithin, nextDayRows, ratingMoveScale, tileKey } from "@/lib/view/front-page";
import type { RatingsRow } from "@/lib/view/ratings";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/ratings-state-2026-12-21.json", import.meta.url), "utf8"));
const state = {
  ...fixture,
  params: LIVE_PARAMS,
  ratingsHash: "now",
  referenceModelVersion: "live-2026.27-v1",
  teamGameDates: {},
} as LiveState;
const points = Object.fromEntries(state.forecast.teams.map((team) => [team.teamId, team.rating]));

const TODAY = "2026-12-21";
const [RAPTORS, PISTONS] = ["28", "8"];
const NEUTRAL = 4.3526 - 2.613; // Pistons over Raptors, on a neutral court
const HOME = 1.504445;

let nextId = 1;

/** Pistons at Raptors, still to tip, unless `fields` says otherwise. Only the fields read here. */
function game(fields: Partial<Record<keyof DayGame, unknown>> = {}): DayGame {
  const id = String(nextId++);
  return {
    id,
    tipUtc: "2026-12-22T00:00:00Z",
    etDate: TODAY,
    kind: "regular",
    homeId: RAPTORS,
    awayId: PISTONS,
    neutral: false,
    status: "scheduled",
    statusDetail: "",
    homeScore: null,
    awayScore: null,
    forecast: null,
    projection: null,
    inGameHomeProbability: null,
    absences: null,
    sealRows: [],
    ...fields,
  } as unknown as DayGame;
}

/** The game's sealed forecast, made with the ratings of `ratingsHash`. */
function sealed(expectedMargin: number, homeWinProbability: number, ratingsHash: string, more: Partial<Record<keyof DayGame, unknown>> = {}): DayGame {
  const seal = { issuedAt: "2026-12-21T14:10:00Z", modelVersion: state.modelVersion };
  return game({
    forecast: { source: "sealed", ...seal, expectedMargin, homeWinProbability, absencePoints: null },
    sealRows: [{ ...seal, ratingsHash }],
    ...more,
  });
}

/** The next day's projection, made with today's ratings. */
function projected(expectedMargin: number, homeWinProbability: number, more: Partial<Record<keyof DayGame, unknown>> = {}): DayGame {
  return game({
    etDate: "2026-12-22",
    tipUtc: "2026-12-23T00:00:00Z",
    projection: { expectedMargin, homeWinProbability, homeOnBackToBack: false, awayOnBackToBack: false, withInjuries: true, basis: { kind: "report" }, absencePoints: null, unfiled: null, drivers: null },
    ...more,
  });
}

describe("the front page's games", () => {
  it("lists live games first, then the next to tip, then the finals in tip order", () => {
    const at = (hour: number) => `2026-12-22T0${hour}:00:00Z`;
    const games = [
      game({ id: "early final", status: "final", tipUtc: at(0) }),
      game({ id: "late final", status: "final", tipUtc: at(1) }),
      game({ id: "postponed", status: "postponed", tipUtc: at(0) }),
      game({ id: "late", tipUtc: at(4) }),
      game({ id: "next", tipUtc: at(3) }),
      game({ id: "live", status: "in-progress", tipUtc: at(2) }),
    ];
    expect(liveFirst(games).map(({ id }) => id)).toEqual(["live", "next", "late", "early final", "late final", "postponed"]);
    // The strip on the inner pages shows eight games: it keeps the latest finals.
    expect(liveFirst(games, "latest first").map(({ id }) => id)).toEqual(["live", "next", "late", "late final", "early final", "postponed"]);
    expect(games[0].id).toBe("early final");
  });

  it("turns to the next game day only when nothing is live or left to tip", () => {
    const final = game({ status: "final" });
    expect(daySettled([])).toBe(true);
    expect(daySettled([final, game({ status: "postponed" })])).toBe(true);
    expect(daySettled([final, game()])).toBe(false);
    expect(daySettled([final, game({ status: "in-progress" })])).toBe(false);
  });

  it("shows part of a long next day: five games under finals, ten on a day without games", () => {
    const next = Array.from({ length: 15 }, (_, index) => game({ id: `next ${index}`, tipUtc: `2026-12-23T${String(23 - index).padStart(2, "0")}:00:00Z` }));
    expect(nextDayRows([game({ status: "final" })], next).map(({ id }) => id)).toEqual(["next 14", "next 13", "next 12", "next 11", "next 10"]);
    expect(nextDayRows([], next)).toHaveLength(10);
    expect(nextDayRows([], [game({ status: "postponed" }), game({ id: "on" })]).map(({ id }) => id)).toEqual(["on"]);
  });

  it("says how the day stands in one line", () => {
    const final = game({ status: "final" });
    const live = game({ status: "in-progress", inGameHomeProbability: 0.4 });
    const late = game({ tipUtc: "2026-12-22T03:00:00Z" });
    // The first to tip, whatever the order of the list.
    expect(gamesNote([late, game()])).toBe("2 games, first tip 4:00 PM PST");
    expect(gamesNote([game({ tipUtc: "2026-06-11T00:30:00Z" })])).toBe("1 game, tip 5:30 PM PDT");
    expect(gamesNote([live, live, final, late])).toBe("1 final, 2 live, 1 to tip");
    expect(gamesNote([final, late])).toBe("1 final, 1 to tip");
    expect(gamesNote([final, final])).toBe("2 games, all final");
    expect(gamesNote([final])).toBe("1 game, final");
    expect(gamesNote([final, late, game({ status: "postponed" })])).toBe("1 final, 1 to tip, 1 postponed");
    expect(gamesNote([final, game({ status: "postponed" }), game({ status: "canceled" })])).toBe("1 game, final, 1 postponed, 1 canceled");
    expect(gamesNote([game({ status: "postponed" })])).toBe("1 postponed");
  });

  it("names the next game day", () => {
    expect(nextDayTitle("2026-12-22")).toBe("Tuesday, Dec 22");
    expect(nextDayNote(15, "2026-12-23")).toBe("15 games, times\u00a0PST");
    expect(nextDayNote(1, "2026-06-10")).toBe("1 game, times\u00a0PDT");
    expect(noGamesNote("2026-12-22")).toBe("Next: Tuesday, Dec 22");
    expect(noGamesNote(null)).toBe("The schedule has no later games this season.");
    expect([allGames(1), allGames(3)]).toEqual(["The game", "All 3 games"]);
  });
});

describe("a game's card", () => {
  const seal = { source: "sealed", issuedAt: "2026-12-21T14:10:00Z", modelVersion: state.modelVersion, sealKind: "final", expectedMargin: -5.31, homeWinProbability: 0.31 };
  const card = (fields: Partial<Record<keyof DayGame, unknown>>) => {
    const one = game(fields);
    const view = bracketView({ game: one, lines: {}, modelVersion: state.modelVersion });
    return { ...cardFoot(one, view), says: cardSentence(one, view), key: tileKey([{ game: one, view }]) };
  };
  const over = { status: "final", statusDetail: "Final", awayScore: 101, homeScore: 98 };

  it("says a final is final, or an upset, with its overtimes", () => {
    expect(card({ ...over, forecast: seal })).toMatchObject({ lead: "Final", strong: false, tail: null, says: "Pistons at Raptors. Final, DET 101, TOR 98. 548 sealed DET 69%." });
    expect(card({ ...over, awayScore: 90, statusDetail: "Final/OT", forecast: seal })).toMatchObject({ lead: "Upset, OT", strong: true });
    expect(card({ ...over, statusDetail: "Final/2OT", forecast: seal }).lead).toBe("Final, 2OT");
    // Fifty-fifty has no favorite, so no upset.
    expect(card({ ...over, forecast: { ...seal, homeWinProbability: 0.5 } }).lead).toBe("Final");
    const missed = card({ ...over, missed: true });
    expect(missed).toMatchObject({ lead: "Final", key: [] });
    expect(missed.says).toBe("Pistons at Raptors. Final, DET 101, TOR 98. No seal.");
  });

  it("gives a live game's clock, and calls the number an estimate", () => {
    const live = { status: "in-progress", awayScore: 50, homeScore: 60, forecast: seal, inGameHomeProbability: 0.7 };
    expect(card({ ...live, statusDetail: "5:57 - 3rd" })).toEqual({
      lead: "3rd 5:57",
      strong: true,
      tail: "live estimate",
      says: "Pistons at Raptors. 3rd 5:57, DET 50, TOR 60. 548 live estimate TOR 70%.",
      key: [{ mark: "live", label: "Live estimate, never scored" }],
    });
    expect(card({ ...live, statusDetail: "Halftime" }).lead).toBe("Half");
    expect(card({ ...live, statusDetail: "End of 3rd" }).lead).toBe("End of 3rd");
    expect(card({ ...live, statusDetail: "" }).lead).toBe("Live");
    // Without an estimate the tile is still the seal, beside a score that has moved on.
    expect(card({ ...live, statusDetail: "5:57 - 3rd", inGameHomeProbability: null })).toMatchObject({ tail: "before tip", key: [{ mark: "sealed" }] });
  });

  it("gives a coming game's tip, and what a number that is no seal is", () => {
    expect(card({ forecast: seal })).toMatchObject({ lead: "4:00 PM PST", strong: true, tail: "by 5.3", says: "Pistons at Raptors. Tips at 4:00 PM PST. 548 sealed DET 69%." });
    expect(card({ forecast: { ...seal, expectedMargin: 0.02, homeWinProbability: 0.5 } }).tail).toBe("even");
    expect(card({ forecast: { ...seal, source: "provisional", issuedAt: null } })).toMatchObject({
      tail: "not sealed yet",
      says: "Pistons at Raptors. Tips at 4:00 PM PST. 548 provisional number DET 69%.",
      key: [{ mark: "projected", label: "Not sealed yet, never scored" }],
    });
    const later = projected(-5.31, 0.31);
    const view = bracketView({ game: later, lines: {}, modelVersion: state.modelVersion });
    expect(cardFoot(later, view).tail).toBe("projection");
    expect(tileKey([{ game: later, view }])).toEqual([{ mark: "projected", label: "Projection, never scored" }]);
    expect(card({})).toMatchObject({ lead: "4:00 PM PST", tail: null, says: "Pistons at Raptors. Tips at 4:00 PM PST. No number yet.", key: [] });
  });

  it("keeps a postponed game without a number", () => {
    expect(card({ status: "postponed", forecast: seal })).toMatchObject({ lead: "Postponed", strong: true, tail: null });
    expect(card({ status: "canceled" }).says).toBe("Pistons at Raptors. Canceled.");
  });
});

describe("from two ratings to a chance", () => {
  const margin = HOME - NEUTRAL; // −0.2352: the visiting Pistons by 0.2

  it("splits the next game's margin into parts that add up", () => {
    const example = forecastExample({ state, storeGames: [], games: [sealed(margin, 0.49, "now")] })!;
    expect(example.fall.teamId).toBe(PISTONS);
    expect(example.fall.rows.map(({ key, value }) => [key, value])).toEqual([["rating", 1.7], ["home", -1.5]]);
    expect(example.fall.total).toBe(0.2);
  });

  it("takes the first to tip, and never a live or finished game", () => {
    const later = sealed(margin, 0.49, "now", { id: "later", tipUtc: "2026-12-22T03:00:00Z" });
    const first = sealed(margin, 0.49, "now", { id: "first" });
    const live = sealed(margin, 0.49, "now", { id: "live", status: "in-progress" });
    const final = sealed(margin, 0.49, "now", { id: "final", status: "final" });
    expect(forecastExample({ state, storeGames: [], games: [later, live, final, first] })?.game.id).toBe("first");
    expect(forecastExample({ state, storeGames: [], games: [live, final] })).toBeNull();
  });

  it("passes over a seal whose ratings have moved on, and an even game", () => {
    const stale = sealed(margin, 0.49, "this morning");
    expect(forecastExample({ state, storeGames: [], games: [stale] })).toBeNull();
    const tomorrow = projected(margin, 0.49);
    expect(forecastExample({ state, storeGames: [], games: [stale, tomorrow] })?.game).toBe(tomorrow);
    // A margin that rounds to 0.0 favors neither side.
    const even = projected(margin, 0.5, { neutral: true, homeId: PISTONS, awayId: PISTONS });
    even.projection!.expectedMargin = 0;
    expect(forecastExample({ state, storeGames: [], games: [even] })).toBeNull();
  });

  const copy = (games: DayGame[]) =>
    exampleCopy({ example: forecastExample({ state, storeGames: [], games })!, points, playoffSpread: LIVE_PARAMS.playoffSpread, spread: 10.93, today: TODAY });

  it("puts each part in the teams' words, visitors first", () => {
    expect(copy([sealed(margin, 0.49, "now")])).toEqual({
      matchup: "Pistons at Raptors",
      status: "Today at 4:00 PM PST. Sealed before tip.",
      steps: [
        { key: "rating", label: "Ratings", detail: "Pistons 1596, Raptors 1557" },
        { key: "home", label: "Home court", detail: "Raptors at home" },
      ],
      // 4.4 − 2.6 is 1.8 and the part is 1.7: the sentence says the points are rounded.
      units:
        "The sum is in points a game. A rating of 1596 is +4.4 points against an average team and 1557 is +2.6: 22 rating points to the point, rounded here. The model expects two finals in three to land within 11 points of that margin, and that turns it into a chance.",
    });
  });

  it("names rest and absences, leaves out a part of nothing, and says where absences come from", () => {
    const listed = { points: 0, players: [{}, {}, {}] };
    const absent = (fields: object) => ({
      expectedMargin: margin - 1.5 + 6,
      homeWinProbability: 0.62,
      homeOnBackToBack: true,
      awayOnBackToBack: false,
      withInjuries: true,
      basis: { kind: "current-absences" },
      absencePoints: { home: 2, away: 8 },
      unfiled: null,
      drivers: null,
      ...fields,
    });
    const both = (fields: object = {}) => projected(margin - 1.5 + 6, 0.62, { absences: { home: listed, away: listed }, projection: absent(fields) });
    const words = copy([both()]);
    expect(words.status).toBe("Tuesday at 4:00 PM PST. A projection, never scored.");
    expect(words.steps.slice(2)).toEqual([
      { key: "rest", label: "Rest", detail: "Raptors on a back-to-back" },
      { key: "absences", label: "Absences", detail: "Pistons missing 8.0, Raptors 2.0" },
    ]);
    expect(words.units).toContain("Absences are counted from the players out now, at the model's own estimate, not validated player by player. No injury report lists this game yet.");
    expect(copy([both({ basis: { kind: "report" }, unfiled: { home: false, away: false } })]).units).toContain("Absences are from the NBA injury report, at the model's own estimate, not validated player by player. ");
    expect(copy([both({ basis: { kind: "report" }, unfiled: { home: true, away: false } })]).units).toContain(
      "Absences are from the NBA injury report, or from the last game for a team that has not filed, at the model's own estimate, not validated player by player.",
    );
    const nobody = copy([both({ expectedMargin: margin - 1.5, absencePoints: { home: 0, away: 0 } })]);
    expect(nobody.steps.map(({ key }) => key)).toEqual(["rating", "home", "rest"]);
  });

  it("says which numbers are not seals", () => {
    const provisional = game({ forecast: { source: "provisional", issuedAt: null, modelVersion: state.modelVersion, expectedMargin: margin, homeWinProbability: 0.49, absencePoints: null } });
    expect(copy([provisional]).status).toBe("Today at 4:00 PM PST. Not sealed yet: a provisional number, never scored.");
    const far = projected(margin, 0.49, { etDate: "2026-12-30", tipUtc: "2026-12-31T00:30:00Z" });
    far.projection!.withInjuries = false;
    expect(copy([far]).status).toBe("Wed, Dec 30, at 4:30 PM PST. A projection, never scored, from ratings alone.");
  });

  it("says that a rating gap counts for more in the playoffs", () => {
    const playoff = HOME + LIVE_PARAMS.hcaPlayoffDelta - NEUTRAL * LIVE_PARAMS.playoffSpread;
    const words = copy([sealed(playoff, 0.53, "now", { kind: "playoff" })]);
    expect(words.steps[0].detail).toBe("Pistons 1596, Raptors 1557, gap counted ×1.1");
    expect(words.units).not.toContain("rounded here");
  });
});

describe("the biggest moves", () => {
  const row = (teamId: string, change7: number | null, rating = 0) => ({ teamId, elo: 1500 + rating, points: rating, change7 }) as RatingsRow;

  it("takes the largest changes, lists the risers first, and leaves out teams that have not moved", () => {
    const rows = [row("1", 4, 9), row("2", -28, 3), row("3", 0, 8), row("4", 28, 5), row("5", null, 7), row("6", -9, 1)];
    expect(biggestMoves(rows)).toEqual([
      { teamId: "4", elo: 1505, change: 28 },
      { teamId: "1", elo: 1509, change: 4 },
      { teamId: "6", elo: 1501, change: -9 },
      { teamId: "2", elo: 1503, change: -28 },
    ]);
    // Of two equal changes the better team's is kept; then the list is in order of change.
    expect(biggestMoves(rows, 1).map(({ teamId }) => teamId)).toEqual(["4"]);
    expect(biggestMoves(rows, 3).map(({ teamId }) => teamId)).toEqual(["4", "6", "2"]);
    expect(biggestMoves([row("1", null), row("2", 0)])).toEqual([]);
    expect(rows[0].teamId).toBe("1");
  });

  it("draws every change on one scale, the largest rounded up to ten points", () => {
    const width = (change: number, changes: number[]) => moveBar(change / 100, ratingMoveScale(changes.map((one) => ({ teamId: "1", elo: 1500, change: one })))).width;
    expect(width(37, [37, -27])).toBeCloseTo((0.426 * 37) / 40);
    expect(width(40, [40])).toBeCloseTo(0.426);
    expect(width(-120, [-120, 3])).toBeCloseTo(0.426);
    // A quiet week keeps short bars.
    expect(width(2, [2, -1])).toBeCloseTo(0.426 / 5);
    expect(ratingMoveScale([]).zero).toBe(0.5);
  });

  it("knows whether the published model changed between the two dates", () => {
    // v2 published Dec 14's rating, v2m Dec 15's.
    expect(modelChangeWithin("2026-12-14", "2026-12-21")).toBe("2026-12-15");
    expect(modelChangeWithin("2026-12-15", "2026-12-22")).toBeNull();
    expect(modelChangeWithin("2026-12-01", "2026-12-08")).toBeNull();
    expect(movesNote("2026-12-14", "2026-12-15")).toBe("At full strength, since Dec 14. The published model changed on Dec 15, so part of a move can be that change.");
    expect(movesNote("2026-12-15", null)).toBe("At full strength, since Dec 15.");
    expect(noMovesNote("2026-12-15")).toBe("No rating has moved in seven days.");
    expect(noMovesNote(null)).toBe("Not available yet: a move needs a rating published a week ago.");
  });
});

describe("the front page's words", () => {
  it("counts the scored games and gives no score", () => {
    expect(recordLine(79)).toBe("Game forecasts sealed before tip are scored in public, missed seals counted: 79 games under the current model.");
    expect(recordLine(1)).toMatch(/: 1 game under/);
    expect(recordLine(0)).toBe("Game forecasts sealed before tip are scored in public, missed seals counted. The record starts with the first final.");
    for (const text of [FRONT_STANDFIRST, SITE_DESCRIPTION, recordLine(79)]) expect(text).not.toMatch(/brier|accura|log loss|calibrat|%/i);
  });

  it("titles the page by its ratings, and the site by both", () => {
    expect(FRONT_TITLE).toBe("NBA ratings");
    // The browser's tab, search results and the share image still name the forecasts.
    for (const text of [SITE_TAGLINE, SHARE_LINES.title]) expect(text).toMatch(/ratings and forecasts\.$/);
    expect(FRONT_STANDFIRST).toMatch(/ratings into a forecast for every game/);
  });

  it("explains the columns, their floor and the scale", () => {
    expect(SKYLINE_NOTE).toBe("Taller is better. 1500 is average, and 22 points is one point a game.");
    expect([skylineTitle(30), skylineTitle(29), skylineTitle(1)]).toEqual(["Thirty teams", "29 teams", "1 team"]);
    expect(skylineLabel({ teams: 30, floor: 1100, modeled: true })).toBe(
      "Thirty columns, one for each team, in order of rating at full strength. The columns start at 1100. Each is filled to the team's rating now, and the outline above it is what its absent players would add. The table below has every number.",
    );
    expect(skylineLabel({ teams: 30, floor: 1000, modeled: false })).toBe(
      "Thirty columns, one for each team, in order of rating at full strength. The columns start at 1000. The table below has every number.",
    );
    expect(columnNumbers(1559, 1367)).toBe("1367 now, 1559 at full strength");
    expect(columnNumbers(1559, null)).toBe("1559 at full strength");
    expect(tableCaption(16, 30, 30)).toBe("548 ratings, teams 16 to 30 of 30, in order of rating at full strength");
    expect(tableCaption(3, 3, 3)).toBe("548 ratings, team 3 of 3, in order of rating at full strength");
  });

  it("says under the table what a reader needs, and leaves out what the state cannot say", () => {
    const at = "2026-12-22T03:40:00Z";
    expect(frontNote({ modeled: true, pairGap: 60 }, at)).toBe(
      "A rating is the model's estimate, not a measurement, and full strength is a hypothetical. Now takes off current absences; a team's next game can count others. Teams within about 60 points of each other are not reliably ordered. The scale is for reading: game odds are not computed from it. As of Dec 21, 7:40 PM PST.",
    );
    expect(frontNote({ modeled: false, pairGap: null }, at)).toBe(
      "A rating is the model's estimate, not a measurement, and full strength is a hypothetical. The scale is for reading: game odds are not computed from it. As of Dec 21, 7:40 PM PST.",
    );
  });

  it("claims no skill for the title odds", () => {
    expect(titleNote(20000)).toBe("From 20,000 simulations of the rest of the season. No skill is claimed for title odds.");
  });
});
