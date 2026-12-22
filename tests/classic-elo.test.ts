// Classic Elo reproduces FiveThirtyEight's formula and its ratings. The fixture is
// FiveThirtyEight's (scripts/elo/build-classic-data.ts); the live-season values were worked out
// by a separate Python script. Nothing here looks at a game of 2024-25 or 2025-26: those
// seasons only carry the ratings forward, and the test reads where they end.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CLASSIC,
  CLASSIC_SOURCE,
  classicCarryOver,
  classicExpected,
  classicNow,
  classicUpdate,
  replayClassic,
  type ClassicState,
} from "@/lib/elo/classic";
import { CLASSIC_CARRY, CLASSIC_SEED } from "@/lib/elo/classic-data";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { SeasonGame } from "@/lib/season/types";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/classic-elo-538.json", import.meta.url), "utf8")) as {
  source: { sha256: string };
  rows: Array<{
    rule: string;
    date: string;
    team1: string;
    team2: string;
    neutral: boolean;
    score1: number;
    score2: number;
    elo1_pre: number;
    elo2_pre: number;
    elo1_post: number;
    elo2_post: number;
  }>;
  final: Array<{ teamId: string; code538: string; etDate: string; elo: number }>;
};

const seasonGames = (season: number) => JSON.parse(readFileSync(new URL(`../data/season/games/${season}.json`, import.meta.url), "utf8")) as SeasonGame[];
const seasonsThrough = (last: number) => Array.from({ length: last - CLASSIC_SEED.season + 1 }, (_, index) => seasonGames(CLASSIC_SEED.season + index)).flat();

const IDS = SEASON_TEAMS.map(({ id }) => id);
const HAWKS = "1";
const CELTICS = "2";
const THUNDER = "25";

describe("FiveThirtyEight's formula", () => {
  it("has FiveThirtyEight's constants", () => {
    expect(CLASSIC).toEqual({
      k: 20,
      homeAdvantage: 100,
      carry: 0.75,
      carryMean: 1505,
      marginAdd: 3,
      marginPower: 0.8,
      marginBase: 7.5,
      marginPerEdge: 0.006,
    });
  });

  it.each(fixture.rows)("reproduces the $rule ($date, $team1 and $team2)", (row) => {
    const after = classicUpdate(row.elo1_pre, row.elo2_pre, row.score1, row.score2, row.neutral);
    expect(Math.abs(after.home - row.elo1_post)).toBeLessThan(0.01);
    expect(Math.abs(after.away - row.elo2_post)).toBeLessThan(0.01);
  });

  it("samples every season, a neutral floor, a playoff game and the largest margin", () => {
    expect(fixture.rows).toHaveLength(12);
    expect(new Set(fixture.rows.map(({ rule }) => rule)).size).toBe(12);
    expect(fixture.rows.filter(({ neutral }) => neutral)).toHaveLength(1);
    expect(fixture.source.sha256).toBe(CLASSIC_SOURCE.sha256);
  });

  it("expects even teams to split a neutral floor, and favors the home team elsewhere", () => {
    expect(classicExpected(1500, 1500, true)).toBe(0.5);
    expect(classicExpected(1500, 1500, false)).toBeCloseTo(0.6401, 4);
    expect(classicExpected(1500, 1900, true)).toBeCloseTo(1 / 11, 12);
    expect(classicExpected(1600, 1450, true) + classicExpected(1450, 1600, true)).toBeCloseTo(1, 12);
  });

  it("moves two teams by the same amount, toward the winner, more for a larger margin", () => {
    const home = (homeScore: number, awayScore: number) => classicUpdate(1500, 1500, homeScore, awayScore, false).home;
    expect(home(110, 100)).toBeCloseTo(1506.9171, 4);
    expect(home(100, 110)).toBeCloseTo(1485.5603, 4);
    expect(home(130, 100)).toBeGreaterThan(home(110, 100));
    for (const [homeElo, awayElo, homeScore, awayScore] of [[1500, 1500, 101, 100], [1750, 1300, 99, 140], [1250, 1800, 121, 84]]) {
      const after = classicUpdate(homeElo, awayElo, homeScore, awayScore, false);
      expect(after.home + after.away).toBeCloseTo(homeElo + awayElo, 9);
      expect(Math.sign(after.home - homeElo)).toBe(Math.sign(homeScore - awayScore));
    }
  });

  it("rejects a tie", () => {
    expect(() => classicUpdate(1500, 1500, 100, 100, false)).toThrow(/winner/);
  });

  it("takes every team a quarter of the way to 1505 between seasons", () => {
    const next = classicCarryOver({ season: 2020, ratings: { a: 1505, b: 1705, c: 1305 } });
    expect(next).toEqual({ season: 2021, ratings: { a: 1505, b: 1655, c: 1355 } });
  });
});

describe("the ratings it starts from", () => {
  it("covers the 30 teams, matched to FiveThirtyEight's codes", () => {
    const ids = [...IDS].sort();
    expect(Object.keys(CLASSIC_SEED.ratings).sort()).toEqual(ids);
    expect(Object.keys(CLASSIC_CARRY.ratings).sort()).toEqual(ids);
    expect(fixture.final.map(({ teamId }) => teamId).sort()).toEqual(ids);
    // FiveThirtyEight writes nine teams its own way.
    const other: Record<string, string> = { BKN: "BRK", CHA: "CHO", GS: "GSW", NO: "NOP", NY: "NYK", PHX: "PHO", SA: "SAS", UTAH: "UTA", WSH: "WAS" };
    const codes = Object.fromEntries(fixture.final.map(({ teamId, code538 }) => [teamId, code538]));
    for (const { id, abbreviation } of SEASON_TEAMS) expect(codes[id], abbreviation).toBe(other[abbreviation] ?? abbreviation);
  });

  it("matches FiveThirtyEight's last published ratings within a point for every team", () => {
    const { season, ratings } = replayClassic(CLASSIC_SEED, seasonsThrough(2023));
    expect(season).toBe(2023);
    const gaps = fixture.final.map(({ teamId, elo }) => Math.abs(ratings[teamId] - elo));
    expect(Math.max(...gaps)).toBeLessThan(1);
    expect(gaps.filter((gap) => gap < 0.1).length).toBeGreaterThanOrEqual(20);
  });

  it("ends the last completed season on the stored ratings", () => {
    const { season, ratings } = replayClassic(CLASSIC_SEED, seasonsThrough(CLASSIC_CARRY.season));
    expect(season).toBe(2026);
    for (const id of IDS) expect(Math.abs(ratings[id] - CLASSIC_CARRY.ratings[id]), id).toBeLessThanOrEqual(0.0005 + 1e-9);
  });
});

describe("Classic Elo during a season", () => {
  let count = 0;
  const game = (homeId: string, awayId: string, homeScore: number | null, awayScore: number | null, more: Partial<SeasonGame> = {}): SeasonGame => {
    count += 1;
    const day = String(count).padStart(2, "0");
    return {
      id: `game-${day}`,
      season: 2027,
      kind: "regular",
      tipUtc: `2026-11-${day}T00:00Z`,
      etDate: `2026-11-${day}`,
      homeId,
      awayId,
      neutral: false,
      status: "final",
      homeScore,
      awayScore,
      ...more,
    };
  };
  const results = [game(HAWKS, CELTICS, 110, 100), game(CELTICS, THUNDER, 95, 101, { neutral: true, kind: "cup-final" }), game(THUNDER, HAWKS, 120, 88)];

  it("opens on last season's ratings after the off-season step", () => {
    const opening = classicNow(CLASSIC_CARRY, 2027, [])!;
    expect(opening).toEqual(classicCarryOver(CLASSIC_CARRY).ratings);
    expect(opening[HAWKS]).toBeCloseTo(1531.5252, 4);
    expect(opening[THUNDER]).toBeCloseTo(1691.2423, 4);
  });

  it("moves with each final, in tip order", () => {
    const now = classicNow(CLASSIC_CARRY, 2027, results)!;
    expect(now[HAWKS]).toBeCloseTo(1534.0053, 4);
    expect(now[CELTICS]).toBeCloseTo(1595.5631, 4);
    expect(now[THUNDER]).toBeCloseTo(1703.7308, 4);
    expect(classicNow(CLASSIC_CARRY, 2027, [...results].reverse())).toEqual(now);
    // Teams that have not played keep their opening rating.
    expect(now["30"]).toBe(classicCarryOver(CLASSIC_CARRY).ratings["30"]);
  });

  it("counts play-in and playoff games, and nothing that is not a result", () => {
    const after = classicNow(CLASSIC_CARRY, 2027, results)!;
    for (const kind of ["play-in", "playoff"] as const) {
      const next = classicNow(CLASSIC_CARRY, 2027, [...results, game(HAWKS, CELTICS, 99, 90, { kind })])!;
      expect(next[HAWKS]).toBeGreaterThan(after[HAWKS]);
    }
    const pending = [
      game(HAWKS, CELTICS, null, null, { status: "scheduled" }),
      game(HAWKS, CELTICS, null, null, { status: "postponed" }),
      game(HAWKS, CELTICS, 60, 41, { status: "in-progress" }),
      game(HAWKS, CELTICS, 130, 90, { season: 2026 }),
    ];
    expect(classicNow(CLASSIC_CARRY, 2027, [...results, ...pending])).toEqual(after);
  });

  it("does not change the ratings it is given", () => {
    const before = structuredClone(CLASSIC_CARRY);
    classicNow(CLASSIC_CARRY, 2027, results);
    replayClassic(CLASSIC_CARRY, results);
    expect(CLASSIC_CARRY).toEqual(before);
  });

  it("is null, not wrong, when it cannot be right", () => {
    // A new season before its stored ratings exist, or one already past.
    expect(classicNow(CLASSIC_CARRY, 2028, [])).toBeNull();
    expect(classicNow(CLASSIC_CARRY, 2026, [])).toBeNull();
    const without = (change: (ratings: Record<string, number>) => void): ClassicState => {
      const ratings = { ...CLASSIC_CARRY.ratings };
      change(ratings);
      return { season: 2026, ratings };
    };
    expect(classicNow(without((ratings) => void delete ratings[HAWKS]), 2027, [])).toBeNull();
    expect(classicNow(without((ratings) => void (ratings[HAWKS] = NaN)), 2027, [])).toBeNull();
    expect(classicNow(without((ratings) => void (ratings["31"] = 1500)), 2027, [])).toBeNull();
    // A final the formula cannot read.
    expect(classicNow(CLASSIC_CARRY, 2027, [...results, game(HAWKS, CELTICS, 100, 100)])).toBeNull();
    expect(classicNow(CLASSIC_CARRY, 2027, [...results, game(HAWKS, "99", 101, 100)])).toBeNull();
    // One it cannot put in order.
    expect(classicNow(CLASSIC_CARRY, 2027, [...results, game(HAWKS, CELTICS, 101, 100, { tipUtc: "" })])).toBeNull();
  });

  it("a replay stops on a game it cannot place", () => {
    expect(() => replayClassic(CLASSIC_CARRY, [game(HAWKS, CELTICS, 101, 100, { season: 2025 })])).toThrow(/before 2026/);
    expect(() => replayClassic(CLASSIC_CARRY, [game(HAWKS, "99", 101, 100)])).toThrow(/two rated teams/);
  });
});
