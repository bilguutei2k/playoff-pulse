// The front page: which games it lists, the game that shows how a rating becomes a forecast,
// the biggest moves, and the words beside them. Margins are worked out by hand from the
// fixture's ratings (Raptors 2.6130, Pistons 4.3526, home court 1.5044 points).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIVE_PARAMS } from "@/lib/season/params";
import type { LiveState } from "@/lib/season/types";
import { shortStatus } from "@/lib/view/bracket";
import { liveFirst, type DayGame } from "@/lib/view/day";
import {
  FRONT_STANDFIRST,
  SCALE_KEY,
  SITE_DESCRIPTION,
  exampleCopy,
  frontNote,
  gamesNote,
  movesNote,
  nextDayNote,
  nextDayTitle,
  recordLine,
} from "@/lib/view/front-copy";
import { biggestMoves, daySettled, forecastExample, modelChangeWithin, nextDayRows } from "@/lib/view/front-page";
import type { RatingsRow } from "@/lib/view/ratings";
import { greyKey, phoneKey, stripLabel } from "@/lib/view/ratings-copy";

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

  it("says how the day stands, what a tile that is not solid means, and the times' zone", () => {
    const final = game({ status: "final" });
    const live = game({ status: "in-progress", inGameHomeProbability: 0.4 });
    const seal = sealed(-1, 0.46, "now");
    expect(gamesNote([seal, seal], TODAY)).toBe("2 games\u00a0· times\u00a0PST");
    expect(gamesNote([seal], "2026-06-10")).toBe("1 game\u00a0· times\u00a0PDT");
    expect(gamesNote([live, live, final, seal], TODAY)).toBe("2 live, 1 final, 1 to tip\u00a0· outline: live estimate\u00a0· times\u00a0PST");
    expect(gamesNote([final, final], TODAY)).toBe("2 games, all final");
    expect(gamesNote([final, seal, game({ status: "postponed" })], TODAY)).toBe("1 final, 1 to tip\u00a0· 1 postponed\u00a0· times\u00a0PST");
    expect(gamesNote([final, game({ status: "postponed" }), game({ status: "canceled" })], TODAY)).toBe("1 game, all final\u00a0· 1 postponed\u00a0· 1 canceled");
    expect(gamesNote([game({ status: "postponed" })], TODAY)).toBe("1 postponed");
    // A live game without an estimate shows its seal, which is a solid tile.
    expect(gamesNote([{ ...live, inGameHomeProbability: null }], TODAY)).toBe("1 live");
    const provisional = game({ forecast: { source: "provisional" } });
    expect(gamesNote([provisional, provisional], TODAY)).toBe("2 games\u00a0· dashed: not sealed yet, never scored\u00a0· times\u00a0PST");
  });

  it("keeps a row's time column to the time or the state", () => {
    const at = (status: DayGame["status"], lead: string, detail: string | null = null) => shortStatus({ status }, { lead, detail });
    expect(at("scheduled", "7:30 PM", "ESPN, NBCSCA")).toEqual({ lead: "7:30 PM", detail: null });
    expect(at("in-progress", "Live", "3rd · 4:12")).toEqual({ lead: "Live", detail: "3rd 4:12" });
    expect(at("final", "Final", "Dec 21")).toEqual({ lead: "Final", detail: null });
    expect(at("final", "Final", "2OT · Dec 21")).toEqual({ lead: "Final", detail: "2OT" });
    expect(at("postponed", "Postponed")).toEqual({ lead: "Postponed", detail: null });
  });

  it("names the next game day and calls its numbers projections", () => {
    expect(nextDayTitle("2026-12-22")).toBe("Tuesday, Dec 22");
    expect(nextDayNote(15, "2026-12-23")).toBe("15 games\u00a0· projections, never scored\u00a0· times\u00a0PST");
    expect(nextDayNote(1, "2026-12-23")).toBe("1 game\u00a0· projections, never scored\u00a0· times\u00a0PST");
  });
});

describe("how a rating becomes a forecast", () => {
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

  const copy = (games: DayGame[]) => exampleCopy({ example: forecastExample({ state, storeGames: [], games })!, points, playoffSpread: LIVE_PARAMS.playoffSpread, today: TODAY });

  it("puts each part in a team's words", () => {
    expect(copy([sealed(margin, 0.49, "now")])).toEqual({
      matchup: "Pistons at Raptors",
      status: "today at 4:00 PM PST. Sealed before tip.",
      steps: [
        // 4.4 − 2.6 is 1.8 and the part is 1.7: the row says the ratings are rounded.
        { key: "rating", label: "Ratings", detail: "Pistons +4.4, Raptors +2.6, rounded", value: "Pistons +1.7" },
        { key: "home", label: "Home court", detail: "Raptors at home", value: "Raptors +1.5" },
      ],
      sum: "Pistons by 0.2",
      percent: 51,
      chance: "chance the Pistons win",
      units: "The arithmetic is in points per game: the Pistons' +4.4 is their rating of 1596. The model turns the expected margin into a chance.",
    });
  });

  it("names rest and absences, and which side they help", () => {
    const listed = { points: 0, players: [{}, {}, {}] };
    const both = projected(margin - 1.5 + 6, 0.62, {
      absences: { home: listed, away: listed },
      projection: {
        expectedMargin: margin - 1.5 + 6,
        homeWinProbability: 0.62,
        homeOnBackToBack: true,
        awayOnBackToBack: false,
        withInjuries: true,
        basis: { kind: "current-absences" },
        absencePoints: { home: 2, away: 8 },
        unfiled: null,
        drivers: null,
      },
    });
    const words = copy([both]);
    expect(words.status).toBe("Tuesday at 4:00 PM PST. A projection, never scored.");
    expect(words.steps.slice(2)).toEqual([
      { key: "rest", label: "Rest", detail: "Raptors on a back-to-back", value: "Pistons +1.5" },
      { key: "absences", label: "Absences", detail: "6 players counted from current absences", value: "Raptors +6.0" },
    ]);
    expect(words).toMatchObject({ sum: "Raptors by 4.3", percent: 62, chance: "chance the Raptors win" });
  });

  it("says which numbers are not seals", () => {
    const provisional = game({ forecast: { source: "provisional", issuedAt: null, modelVersion: state.modelVersion, expectedMargin: margin, homeWinProbability: 0.49, absencePoints: null } });
    expect(copy([provisional]).status).toBe("today at 4:00 PM PST. Not sealed yet: a provisional number, never scored.");
    const far = projected(margin, 0.49, { etDate: "2026-12-30", tipUtc: "2026-12-31T00:30:00Z" });
    far.projection!.withInjuries = false;
    expect(copy([far]).status).toBe("Wed, Dec 30, at 4:30 PM PST. A projection, never scored, from ratings alone.");
  });

  it("says that a rating gap counts for more in the playoffs", () => {
    const playoff = HOME + LIVE_PARAMS.hcaPlayoffDelta - NEUTRAL * LIVE_PARAMS.playoffSpread;
    const words = copy([sealed(playoff, 0.53, "now", { kind: "playoff" })]);
    expect(words.steps[0]).toMatchObject({ detail: "Raptors +2.6, Pistons +4.4, the gap counted ×1.1 in the playoffs", value: "Pistons +1.9" });
    expect(words.sum).toBe("Raptors by 1.1");
  });
});

describe("the biggest moves", () => {
  const row = (teamId: string, change7: number | null, rating = 0) => ({ teamId, elo: 1500 + rating, points: rating, change7 }) as RatingsRow;

  it("ranks changes by size, the better team first on a tie, and leaves out teams that have not moved", () => {
    const rows = [row("1", 4, 9), row("2", -28, 3), row("3", 0, 8), row("4", 28, 5), row("5", null, 7), row("6", -9, 1)];
    expect(biggestMoves(rows)).toEqual([
      { teamId: "4", elo: 1505, change: 28 },
      { teamId: "2", elo: 1503, change: -28 },
      { teamId: "6", elo: 1501, change: -9 },
      { teamId: "1", elo: 1509, change: 4 },
    ]);
    expect(biggestMoves(rows, 1)).toHaveLength(1);
    expect(biggestMoves([row("1", null), row("2", 0)])).toEqual([]);
    expect(rows[0].teamId).toBe("1");
  });

  it("knows whether the published model changed between the two dates", () => {
    // v2 published Dec 14's rating, v2m Dec 15's.
    expect(modelChangeWithin("2026-12-14", "2026-12-21")).toBe("2026-12-15");
    expect(modelChangeWithin("2026-12-15", "2026-12-22")).toBeNull();
    expect(modelChangeWithin("2026-12-01", "2026-12-08")).toBeNull();
    expect(movesNote("2026-12-14", "2026-12-15")).toBe("Since Dec 14. The published model changed on Dec 15, so part of a move can be that change.");
    expect(movesNote("2026-12-15", null)).toBe("Since Dec 15.");
  });
});

describe("the front page's words", () => {
  it("counts the scored games and gives no score", () => {
    expect(recordLine(79)).toBe("Game forecasts sealed before tip are scored in public, missed seals counted: 79 games under the current model.");
    expect(recordLine(1)).toMatch(/: 1 game under/);
    expect(recordLine(0)).toBe("Game forecasts sealed before tip are scored in public, missed seals counted. The record starts with the first final.");
    for (const text of [FRONT_STANDFIRST, SITE_DESCRIPTION, recordLine(79)]) expect(text).not.toMatch(/brier|accura|log loss|calibrat|%/i);
  });

  it("explains the scale beside the table, and leaves out what the state cannot say", () => {
    expect(SCALE_KEY).toBe("How good each team is at full strength: 1500 is an average team, and 22 points is one point per game.");
    const full = frontNote({ modeled: true, pairGap: 60 }).text;
    expect(full).toContain("Now takes off current absences; a team's next game can count others, and the team's page shows that number.");
    expect(full).toMatch(/Teams within about 60 points of each other are not reliably ordered\.$/);
    const bare = frontNote({ modeled: false, pairGap: null }).text;
    expect(bare).toBe(
      "The 548 rating is the model's estimate, not a measurement, and full strength is a hypothetical for every team. The Elo scale is for display only: game odds are not computed from it.",
    );
    expect(greyKey({ modeled: false })).toBe("In grey: the rating in points per game.");
    expect(phoneKey({ modeled: true, change7Since: "2026-12-15" })).toBe(`${greyKey({ modeled: true })} 7 days is the change since Dec 15.`);
  });

  it("reads a team's marks aloud", () => {
    expect(stripLabel({ elo: 1665, band: 42, eloNow: 1585 })).toBe("Rating 1665, likely range 1623 to 1707, now 1585");
    expect(stripLabel({ elo: 1665, band: null, eloNow: null })).toBe("Rating 1665");
  });
});
