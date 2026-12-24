// How a game's score moved, from ESPN's plays to the chart: the stored form and its audit
// (src/lib/season/game-flow-store.ts), the parser on trimmed real summaries
// (src/lib/live-data/espn-flow.ts), and the score and chance lines (src/lib/view/game-flow.ts),
// held to the design's own numbers for one game.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { headerPeriods, parseScoringFeed, storedFlowFromSummary } from "@/lib/live-data/espn-flow";
import {
  addUpScoring,
  changesFromStretches,
  elapsedSeconds,
  emptyFlowDay,
  flowDayProblems,
  flowGameProblems,
  flowProblem,
  gameClock,
  gameSeconds,
  periodStart,
  type StoredFlowGame,
} from "@/lib/season/game-flow-store";
import { inGameHomeProbability } from "@/lib/season/in-game";
import { IN_GAME_SIGMA } from "@/lib/season/params";
import { flowFromPlays, flowFromStored } from "@/lib/view/game-flow";
import { checkFlowInvariants } from "../scripts/verify/game-flow-checks";

const FIXTURES = path.join(__dirname, "fixtures", "flow");
type Play = {
  type: { text: string };
  period: { number: number };
  clock: { displayValue?: string };
  scoringPlay: boolean;
  scoreValue: number;
  awayScore: number;
  homeScore: number;
  team?: { id: string };
};
type Fixture = {
  game: { id: string; etDate: string; tipUtc: string; homeId: string; awayId: string; homeScore: number; awayScore: number };
  summary: { header: { competitions: Array<{ status: { type: Record<string, unknown> }; competitors: Array<{ homeAway: string; team: { id: string } }> }> }; plays: Play[] };
};
/** A fresh copy each time, so a test may break one. */
const fixture = (id: string): Fixture => JSON.parse(fs.readFileSync(path.join(FIXTURES, `${id}.json`), "utf-8"));

/** POR 95, BKN 112 on 2026-12-21. */
const REGULATION = "401910162";
/** 144 to 140 after two overtimes on 2026-11-12. */
const TWO_OVERTIMES = "401909977";
/** 116 to 106 on 2026-12-12; ESPN's running score does not hold. */
const RUNNING_SCORE_FAULT = "401910093";
/** 102 to 99 on 2026-11-19; a basket is missing from ESPN's plays. */
const MISSING_BASKET = "401910021";

const PREGAME = { homeWinProbability: 0.62, expectedMargin: 3.3 };

function storedOf(id: string): StoredFlowGame {
  const { game, summary } = fixture(id);
  return storedFlowFromSummary(summary, game);
}

describe("the game clock", () => {
  it("counts seconds through the quarters and any overtimes", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(periodStart)).toEqual([0, 720, 1440, 2160, 2880, 3180, 3480]);
    expect([1, 4, 5, 6].map(gameSeconds)).toEqual([2880, 2880, 3180, 3480]);
    expect(elapsedSeconds(1, 720)).toBe(0);
    expect(elapsedSeconds(4, 0)).toBe(2880);
    expect(elapsedSeconds(4, 0.4)).toBe(2880);
    expect(elapsedSeconds(5, 300)).toBe(2880);
    expect(elapsedSeconds(6, 12.6)).toBe(3467);
  });

  it("gives a period's last moment to the next one, while there is one", () => {
    expect(gameClock(0, 4)).toEqual({ period: 1, clockSeconds: 720 });
    expect(gameClock(720, 4)).toEqual({ period: 2, clockSeconds: 720 });
    expect(gameClock(2880, 4)).toEqual({ period: 4, clockSeconds: 0 });
    expect(gameClock(2880, 5)).toEqual({ period: 5, clockSeconds: 300 });
    expect(gameClock(3180, 5)).toEqual({ period: 5, clockSeconds: 0 });
  });
});

describe("the parser and audit on real plays", () => {
  it("reads a regulation game: every change, points by quarter, the final", () => {
    const stored = storedOf(REGULATION);
    expect(stored).toMatchObject({ gameId: REGULATION, awayScore: 95, homeScore: 112, source: "plays", seconds: 2880, rejected: null, tries: 1 });
    // As ESPN's own line score has them.
    expect(stored.periods).toEqual([[26, 32], [23, 31], [26, 33], [20, 16]]);
    expect(stored.changes!.at(-1)!.slice(1)).toEqual([95, 112]);
    expect(flowGameProblems(stored, REGULATION)).toEqual([]);
  });

  it("reads a game with two overtimes at its whole length", () => {
    const stored = storedOf(TWO_OVERTIMES);
    expect(stored).toMatchObject({ source: "plays", seconds: 3480, rejected: null });
    expect(stored.periods).toEqual([[33, 32], [31, 29], [30, 29], [27, 31], [11, 11], [12, 8]]);
    // Level after regulation and after the first overtime.
    const before = (second: number) => stored.changes!.filter(([at]) => at <= second).at(-1)!;
    expect(before(2880).slice(1)).toEqual([121, 121]);
    expect(before(3180).slice(1)).toEqual([132, 132]);
    expect(stored.changes!.at(-1)!.slice(1)).toEqual([144, 140]);
  });

  it("adds up the baskets where ESPN's running score does not hold", () => {
    const { summary, game } = fixture(RUNNING_SCORE_FAULT);
    const running = summary.plays.filter((play) => play.scoringPlay);
    const holds =
      running.every((play, at) => at === 0 || (play.awayScore >= running[at - 1].awayScore && play.homeScore >= running[at - 1].homeScore)) &&
      running.at(-1)!.awayScore === game.awayScore &&
      running.at(-1)!.homeScore === game.homeScore;
    expect(holds).toBe(false);
    expect(storedOf(RUNNING_SCORE_FAULT)).toMatchObject({ source: "plays", rejected: null, awayScore: 116, homeScore: 106 });
  });

  it("refuses a game with a basket missing, and says why", () => {
    const stored = storedOf(MISSING_BASKET);
    expect(stored).toMatchObject({ source: null, changes: null, periods: null, seconds: null });
    expect(stored.rejected).toMatch(/^score: ends 102-97, final 102-99$/);
    expect(flowGameProblems(stored, MISSING_BASKET)).toEqual([]);
  });

  const broken = (change: (copy: Fixture) => void): StoredFlowGame => {
    const copy = fixture(REGULATION);
    change(copy);
    return storedFlowFromSummary(copy.summary, copy.game);
  };
  const scoring = (copy: Fixture) => copy.summary.plays.filter((play) => play.scoringPlay);

  // Room is made for every period up to the last: a number like this one used to end the whole job, seals included.
  it("refuses a period no game has reached, before it makes room for it", () => {
    expect(broken((copy) => void (scoring(copy).at(-1)!.period.number = 1_000_000_000)).rejected).toMatch(/is in period 1000000000/);
  });

  it("refuses a basket without a clock, and passes over a stoppage without one", () => {
    expect(broken((copy) => void delete scoring(copy)[10].clock.displayValue).rejected).toMatch(/scores without a period and a clock/);
    const stoppage = broken((copy) => {
      copy.summary.plays.splice(20, 0, { ...copy.summary.plays[20], scoringPlay: false, clock: {} });
    });
    expect(stoppage).toEqual(storedOf(REGULATION));
  });

  it("refuses time that runs backwards, unknown teams, odd points, other teams and a game not over", () => {
    expect(broken((copy) => void (scoring(copy)[10].clock.displayValue = "12:00")).rejected).toMatch(/the clock runs backwards/);
    expect(broken((copy) => void (scoring(copy)[10].period.number = 3)).rejected).toMatch(/in period 1 after 3/);
    expect(broken((copy) => void (scoring(copy)[10].clock.displayValue = "soon")).rejected).toMatch(/^plays: /);
    expect(broken((copy) => void delete scoring(copy)[10].team).rejected).toMatch(/scores for no team of the game/);
    expect(broken((copy) => void (scoring(copy).find((play) => !/^free throw/i.test(play.type.text))!.scoreValue = 7)).rejected).toMatch(/scores 7/);
    expect(broken((copy) => void (copy.summary.header.competitions[0].competitors[0].team.id = "99")).rejected).toMatch(/other teams than the schedule/);
    expect(broken((copy) => void (copy.game.homeScore = 113)).rejected).toMatch(/final 95-113/);
    const live = { id: "2", name: "STATUS_IN_PROGRESS", state: "in", completed: false };
    expect(broken((copy) => void (copy.summary.header.competitions[0].status.type = live)).rejected).toMatch(/^status: /);
    for (const nonsense of [null, {}, [], "x", { plays: "x" }]) {
      expect(storedFlowFromSummary(nonsense, fixture(REGULATION).game)).toMatchObject({ source: null, rejected: expect.stringMatching(/^plays: /) });
    }
  });

  it("refuses points in another quarter than ESPN's line score has them", () => {
    const copy = fixture(REGULATION);
    expect(headerPeriods(copy.summary)).toEqual(storedOf(REGULATION).periods);
    const first = scoring(copy).findIndex((play) => play.period.number === 2);
    // The second quarter's first basket, called the first quarter's last.
    Object.assign(scoring(copy)[first], { period: { number: 1 }, clock: { displayValue: "0.0" } });
    expect(storedFlowFromSummary(copy.summary, copy.game).rejected).toMatch(/^line score: /);
  });

  it("counts a free throw as one point though ESPN gives it none", () => {
    const stored = broken((copy) => {
      for (const play of scoring(copy)) if (/^free throw/i.test(play.type.text)) play.scoreValue = 0;
    });
    expect(stored).toEqual(storedOf(REGULATION));
  });
});

describe("the stored form's audit", () => {
  const good = () => ({
    changes: [[10, 2, 0], [700, 2, 3], [2880, 5, 3]] as unknown[],
    periods: [[2, 3], [0, 0], [0, 0], [3, 0]] as unknown[],
    seconds: 2880 as unknown,
    awayScore: 5,
    homeScore: 3,
  });

  it("passes a game that adds up", () => {
    expect(flowProblem(good())).toBeNull();
  });

  it.each([
    ["time that repeats", { changes: [[10, 2, 0], [10, 2, 3], [2880, 5, 3]] }, /^time: 10 after 10/],
    ["time that falls", { changes: [[700, 2, 0], [10, 2, 3], [2880, 5, 3]] }, /^time: 10 after 700/],
    ["a change at the tip", { changes: [[0, 5, 3]] }, /^time: 0 after 0/],
    ["a change past the end", { changes: [[10, 2, 3], [2881, 5, 3]] }, /^time: 2881/],
    ["a score that falls", { changes: [[10, 2, 0], [20, 0, 3], [30, 5, 3]] }, /^score: 0-3 after 2-0/],
    ["a change that changes nothing", { changes: [[10, 5, 3], [20, 5, 3]] }, /^score: 5-3 after 5-3/],
    ["another final", { homeScore: 4 }, /^score: ends 5-3, final 5-4/],
    ["quarters that do not add up", { periods: [[2, 3], [0, 0], [0, 0], [2, 0]] }, /^periods: add up to 4-3/],
    ["three quarters", { periods: [[2, 3], [0, 0], [3, 0]], seconds: 2880 }, /^periods: /],
    ["a length without its overtime", { periods: [[2, 3], [0, 0], [0, 0], [3, 0], [0, 0]] }, /^length: 2880 seconds for 5 periods/],
    ["no changes", { changes: [] }, /^changes: none/],
    ["a fraction", { changes: [[10.5, 5, 3]] }, /^changes: not/],
    ["something else", { changes: "x" }, /^changes: none/],
  ])("refuses %s", (_what, change, reason) => {
    expect(flowProblem({ ...good(), ...change })).toMatch(reason);
  });

  it("holds a day to its date, its columns and each game's own rules", () => {
    const day = emptyFlowDay("2026-12-21");
    day.games[REGULATION] = storedOf(REGULATION);
    day.games[MISSING_BASKET] = storedOf(MISSING_BASKET);
    expect(flowDayProblems(JSON.parse(JSON.stringify(day)), "2026-12-21")).toEqual([]);
    expect(flowDayProblems(day, "2026-12-22")).toEqual(["flow day 2026-12-21 is filed under 2026-12-22"]);
    expect(flowDayProblems({ ...day, columns: ["second", "home", "away"] }, "2026-12-21")).toEqual(["flow day 2026-12-21 has other columns"]);
    for (const raw of [null, [], {}, { version: 2, etDate: "2026-12-21", games: {} }]) expect(flowDayProblems(raw, "2026-12-21")).toHaveLength(1);
    const game = storedOf(REGULATION);
    expect(flowGameProblems(game, "1")).toEqual(["flow of game 1 is malformed"]);
    expect(flowGameProblems({ ...game, rejected: "x" }, REGULATION)[0]).toMatch(/both read from its plays and rejected/);
    expect(flowGameProblems({ ...game, source: "guess" }, REGULATION)[0]).toMatch(/unknown source/);
    expect(flowGameProblems({ ...game, source: null }, REGULATION)[0]).toMatch(/changes but no source/);
    expect(flowGameProblems({ ...storedOf(MISSING_BASKET), rejected: null }, MISSING_BASKET)[0]).toMatch(/does not say why/);
  });

  it("merges changes in one second, and reads a coarser line from lineup stretches", () => {
    const { changes } = addUpScoring(
      [
        { period: 1, clockSeconds: 700, side: "home", points: 1 },
        { period: 1, clockSeconds: 700, side: "home", points: 1 },
        { period: 1, clockSeconds: 650, side: "away", points: 3 },
      ],
      4,
    );
    expect(changes).toEqual([[20, 0, 2], [70, 3, 2]]);
    const stretch = (period: number, seconds: number, awayPoints: number, homePoints: number) => ({ period, seconds, awayPoints, homePoints });
    const stretches = [stretch(1, 300, 4, 6), stretch(1, 420.1, 0, 0), stretch(2, 720, 10, 9), stretch(3, 720, 1, 1), stretch(4, 720, 5, 2)];
    expect(changesFromStretches(stretches, { awayScore: 20, homeScore: 18 })).toEqual({
      changes: [[300, 4, 6], [1440, 14, 15], [2160, 15, 16], [2880, 20, 18]],
      periods: [[4, 6], [10, 9], [1, 1], [5, 2]],
      seconds: 2880,
    });
    expect(changesFromStretches(stretches, { awayScore: 21, homeScore: 18 })).toBeNull();
    expect(changesFromStretches([stretch(1, 900, 20, 18)], { awayScore: 20, homeScore: 18 })).toBeNull();
    expect(changesFromStretches([stretch(2, 10, 20, 18), stretch(1, 10, 0, 0)], { awayScore: 20, homeScore: 18 })).toBeNull();
    expect(changesFromStretches([], { awayScore: 20, homeScore: 18 })).toBeNull();
  });
});

describe("the score and chance lines", () => {
  it("agree with the design's own line for POR at BKN", () => {
    const design = JSON.parse(fs.readFileSync(path.join(FIXTURES, `prototype-${REGULATION}.json`), "utf-8")) as {
      pregame: typeof PREGAME;
      m: number[][];
      s: number[][];
      q: number[][];
    };
    const flow = flowFromStored(storedOf(REGULATION), design.pregame)!;
    expect(flow.scores.map((point) => [point.t, point.away, point.home])).toEqual(design.m);
    expect(flow.periods.map((period) => [period.away, period.home])).toEqual(design.q);
    // Points at the same seconds, each within the last of the design's three decimals.
    expect(flow.chance.map((point) => point.t)).toEqual(design.s.map(([t]) => t));
    const off = flow.chance.map((point, at) => Math.abs(point.home * 1000 - design.s[at][1]));
    expect(Math.max(...off)).toBeLessThan(0.6);
  });

  it("start at the number before tip, follow the estimator and end on the winner's side, overtimes included", () => {
    const stored = storedOf(TWO_OVERTIMES);
    const flow = flowFromStored(stored, PREGAME)!;
    expect(flow).toMatchObject({ gameId: TWO_OVERTIMES, detail: "scores", final: true, now: 3480, length: 3480 });
    expect(flow.periods).toHaveLength(6);
    expect(flow.chance[0]).toEqual({ t: 0, home: 0.62 });
    expect(flow.chance.at(-1)).toEqual({ t: 3480, home: 0 });
    // The first basket of the second overtime, by the estimator's own reading of its clock.
    const [second, away, home] = stored.changes!.find(([at]) => at > 3180)!;
    expect(flow.chance.find((point) => point.t === second)!.home).toBeCloseTo(
      inGameHomeProbability({ homeMargin: home - away, expectedMargin: 3.3, period: 6, clockSeconds: 3480 - second, sigma: IN_GAME_SIGMA }),
      4,
    );
    // Level with five minutes to play is an open game, not a decided one.
    const level = flow.chance.find((point) => point.t === 3180) ?? flow.chance.find((point) => point.t > 3180)!;
    expect(level.home).toBeGreaterThan(0.2);
    expect(level.home).toBeLessThan(0.8);
  });

  it("bend while nobody scores, every half minute and never on top of a change", () => {
    const flow = flowFromStored(
      { gameId: "g", homeId: "1", awayId: "2", awayScore: 0, homeScore: 2, source: "plays", seconds: 2880, periods: [[0, 2], [0, 0], [0, 0], [0, 0]], changes: [[95, 0, 2]], rejected: null, tries: 1 },
      { homeWinProbability: 0.5, expectedMargin: 0 },
    )!;
    expect(flow.chance.slice(0, 6).map((point) => point.t)).toEqual([0, 30, 60, 95, 125, 155]);
    expect(flow.chance.at(-2)!.t).toBeLessThan(2870);
    // Equal teams, one ahead by two for good: its chance only climbs as time runs out.
    const after = flow.chance.filter((point) => point.t >= 95).map((point) => point.home);
    expect(after.every((home, at) => at === 0 || home >= after[at - 1])).toBe(true);
  });

  it("draw no chance without a number before tip, no line without changes, and mark the coarser ones", () => {
    const stored = storedOf(REGULATION);
    expect(flowFromStored(stored, null)).toMatchObject({ chance: [], final: true });
    expect(flowFromStored(storedOf(MISSING_BASKET), PREGAME)).toBeNull();
    expect(flowFromStored({ ...stored, source: "stints" }, PREGAME)!.detail).toBe("lineups");
  });

  it("hold what verify:live holds them to", () => {
    expect(() => checkFlowInvariants()).not.toThrow();
  });
});

describe("a game under way", () => {
  /** The real game as its plays stood with 5:57 left in the third. */
  const third = () => {
    const { game, summary } = fixture(REGULATION);
    summary.header.competitions[0].status.type = { id: "2", name: "STATUS_IN_PROGRESS", state: "in", completed: false };
    const cut = summary.plays.findIndex((play) => play.period.number === 3 && Number(play.clock.displayValue!.split(":")[0]) < 6);
    summary.plays = summary.plays.slice(0, cut);
    return parseScoringFeed(summary, game);
  };
  const scoreOf = (feed: ReturnType<typeof third>, side: "home" | "away") =>
    feed.events.reduce((sum, event) => sum + (event.side === side ? event.points : 0), 0);

  it("ends where the scoreboard stands, with the number beside it", () => {
    const feed = third();
    expect(feed).toMatchObject({ status: "in-progress", periods: 3 });
    const standing = { period: 3, clockSeconds: 357, awayScore: scoreOf(feed, "away"), homeScore: scoreOf(feed, "home"), homeChance: 0.9 };
    const flow = flowFromPlays(feed, standing, PREGAME);
    expect(flow).toMatchObject({ final: false, detail: "scores", now: 1803, length: 2880 });
    expect(flow.periods).toHaveLength(3);
    expect(flow.chance.at(-1)).toEqual({ t: 1803, home: 0.9 });
    expect(flow.scores.at(-1)).toMatchObject({ away: standing.awayScore, home: standing.homeScore });
  });

  it("leaves plays the scoreboard has not reached, and adds points the plays do not have yet", () => {
    const feed = third();
    const [away, home] = [scoreOf(feed, "away"), scoreOf(feed, "home")];
    const last = feed.events.at(-1)!;
    const early = { period: 3, clockSeconds: 357, awayScore: away - (last.side === "away" ? last.points : 0), homeScore: home - (last.side === "home" ? last.points : 0), homeChance: null };
    const behind = flowFromPlays(feed, early, PREGAME);
    expect(behind.scores.at(-1)).toMatchObject({ away: early.awayScore, home: early.homeScore });
    const ahead = flowFromPlays(feed, { period: 3, clockSeconds: 340, awayScore: away, homeScore: home + 3, homeChance: null }, PREGAME);
    expect(ahead.scores.at(-1)).toEqual({ t: 1820, away, home: home + 3 });
    expect(ahead.periods.reduce((sum, period) => sum + period.home, 0)).toBe(home + 3);
    const quarter = flowFromPlays(feed, { period: 1, clockSeconds: 600, awayScore: 0, homeScore: 0, homeChance: 0.6 }, PREGAME);
    expect(quarter).toMatchObject({ now: 120, scores: [{ t: 0, away: 0, home: 0 }] });
  });

  it("is one point at the tip, and grows with an overtime", () => {
    const none = { gameId: "g", events: [] };
    expect(flowFromPlays(none, { period: 1, clockSeconds: 720, awayScore: 0, homeScore: 0, homeChance: 0.6 }, PREGAME)).toMatchObject({
      now: 0,
      chance: [{ t: 0, home: 0.62 }],
    });
    const overtime = flowFromPlays(none, { period: 5, clockSeconds: 200, awayScore: 100, homeScore: 100, homeChance: 0.5 }, PREGAME);
    expect(overtime).toMatchObject({ now: 2980, length: 3180 });
  });
});
