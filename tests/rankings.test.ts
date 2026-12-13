// The 548 Top 20's engine (src/lib/rankings/): evidence weights, the age curve, shrinkage,
// seasonal and running metrics, weighted families, credit share over the top 8 by product,
// the anchored scale, playoff lift, awards eligibility, the media formula, panel points, the
// availability factor with the 30-game cap, the exact additivity of the score, c, the Opus
// variant and the folder's isolation. These run on criteria v1 (tests/fixtures/top20-criteria-v1.json,
// the Dec 9 parameters). The criteria v2 parameters (data/rankings/2026-12/criteria.json: team-centred
// credit share, the scaled age curve, availability off, panel off, targetTop) have their own block.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { readCriteria, withVariant, type Criteria } from "@/lib/rankings/criteria";
import {
  ageOn,
  anchored,
  loadFactor,
  awardsValue,
  cForTopScore,
  mediaValue,
  panelPoints,
  playoffLift,
  rankPlayers,
  redistribute,
  seasonalValue,
  standardize,
} from "@/lib/rankings/engine";
import {
  ageAdjusted,
  ageBandAdjustment,
  ageInSeason,
  availabilityFactor,
  availabilityShare,
  evidenceWeight,
  fitLine,
  poolStats,
  shrink,
  weightedMean,
} from "@/lib/rankings/evidence";
import { absences, adjustedGameNet, cappedMissed, creditShares, deriveSeries, teamCentred, trueShooting } from "@/lib/rankings/inhouse";
import { referencePool, weightedMinutes } from "@/lib/rankings/pool";
import { readStatus } from "../scripts/rankings/ranking-inputs";
import type { ExternalInputs, InhouseDataset, InhousePlayer, SeasonLine } from "@/lib/rankings/types";

const ROOT = path.join(__dirname, "..");
const criteria: Criteria = readCriteria(JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/top20-criteria-v1.json"), "utf-8")));
const v2: Criteria = readCriteria(JSON.parse(fs.readFileSync(path.join(ROOT, "data/rankings/2026-12/criteria.json"), "utf-8")));

describe("evidence weights", () => {
  it("is recency × minutes, a playoff minute counted 1.5 times", () => {
    expect(evidenceWeight({ recency: criteria.recency, season: 2027, phase: "regular", minutes: 100, playoffFactor: 1.5 })).toBe(200);
    expect(evidenceWeight({ recency: criteria.recency, season: 2026, phase: "regular", minutes: 100, playoffFactor: 1.5 })).toBe(100);
    expect(evidenceWeight({ recency: criteria.recency, season: 2025, phase: "playoff", minutes: 100, playoffFactor: 1.5 })).toBeCloseTo(82.5, 10);
    expect(evidenceWeight({ recency: criteria.recency, season: 2024, phase: "regular", minutes: 100, playoffFactor: 1.5 })).toBeCloseTo(30, 10);
    expect(evidenceWeight({ recency: criteria.recency, season: 2023, phase: "regular", minutes: 100, playoffFactor: 1.5 })).toBe(0);
  });

  it("weights season values by that weight", () => {
    const value = weightedMean([
      { value: 10, weight: 200 },
      { value: 4, weight: 100 },
    ]);
    expect(value).toEqual({ value: 8, weight: 300 });
    expect(weightedMean([{ value: 3, weight: 0 }])).toBeNull();
  });

  it("weighted minutes sum recency × minutes with the playoff factor", () => {
    const player = { seasons: { "2027": { regular: line(500) }, "2026": { regular: line(2000), playoff: line(400) }, "2023": { regular: line(3000) } } };
    expect(weightedMinutes(player, criteria)).toBeCloseTo(2 * 500 + 2000 + 1.5 * 400, 10);
  });
});

describe("age curve", () => {
  it("reads the age on 1 February of the season's ending year", () => {
    expect(ageInSeason("2000-01-31", 2026, "02-01")).toBe(26);
    expect(ageInSeason("2000-02-02", 2026, "02-01")).toBe(25);
    expect(ageInSeason(null, 2026, "02-01")).toBeNull();
  });

  it("uses the bands of criteria v1", () => {
    expect([20, 22, 23, 24, 25, 30, 31, 33, 34, 38].map((age) => ageBandAdjustment(age, criteria.ageCurve.bands))).toEqual([
      1, 1, 0.5, 0.5, 0, 0, -0.5, -0.5, -1, -1,
    ]);
  });

  it("adds gap × the adjustment for his age in the older season", () => {
    expect(ageAdjusted(5, 21, 2, criteria.ageCurve)).toBe(7);
    expect(ageAdjusted(5, 34, 3, criteria.ageCurve)).toBe(2);
    expect(ageAdjusted(5, 27, 3, criteria.ageCurve)).toBe(5);
    expect(ageAdjusted(5, null, 3, criteria.ageCurve)).toBe(5);
    expect(ageAdjusted(5, 21, 0, criteria.ageCurve)).toBe(5);
    expect(ageAdjusted(5, 21, 2, { ...criteria.ageCurve, strength: 0.5 })).toBe(6);
  });
});

describe("shrinkage", () => {
  it("pulls toward the mean by W / (W + k)", () => {
    expect(shrink(10, 1500, 2, 1500)).toBe(6);
    expect(shrink(10, 0, 2, 1500)).toBe(2);
    expect(shrink(10, 1e12, 2, 1500)).toBeCloseTo(10, 6);
  });

  it("standardizes against the pool's shrunk values; players outside the pool do not move the mean", () => {
    const raws = new Map([
      ["a", { value: 4, weight: 1500 }],
      ["b", { value: 0, weight: 1500 }],
      ["c", { value: 100, weight: 1500 }],
      ["d", null],
    ]);
    const results = standardize(raws, new Set(["a", "b"]), 1500);
    expect(results.get("a")?.shrunk).toBe(3);
    expect(results.get("b")?.shrunk).toBe(1);
    expect(results.get("a")?.score).toBeCloseTo(1, 10);
    expect(results.get("b")?.score).toBeCloseTo(-1, 10);
    expect(results.get("c")?.shrunk).toBe(51);
    expect(results.get("d")?.score).toBeNull();
  });

  it("does not shrink running metrics (k null): today's value as it is", () => {
    const results = standardize(
      new Map([
        ["a", { value: 4, weight: 0 }],
        ["b", { value: 0, weight: 0 }],
      ]),
      new Set(["a", "b"]),
      null,
    );
    expect(results.get("a")?.shrunk).toBe(4);
    expect(results.get("a")?.score).toBeCloseTo(1, 10);
  });
});

describe("seasonal metrics", () => {
  it("weight by recency × minutes (playoff × 1.5) and move older seasons to today's age", () => {
    const entries = [
      { season: 2027, phase: "regular" as const, value: 4, minutes: 500 },
      { season: 2026, phase: "regular" as const, value: 2, minutes: 2000 },
      { season: 2026, phase: "playoff" as const, value: 6, minutes: 400 },
      { season: 2023, phase: "regular" as const, value: 100, minutes: 3000 },
    ];
    // Born 2004-06-01: 21 on 1 Feb 2026 (+1 per season of gap).
    const value = seasonalValue(entries, { criteria, phases: ["regular", "playoff"], ageAdjust: true, birthDate: "2004-06-01" });
    expect(value?.weight).toBeCloseTo(1000 + 2000 + 600, 10);
    expect(value?.value).toBeCloseTo((4 * 1000 + 3 * 2000 + 7 * 600) / 3600, 10);
    const regularOnly = seasonalValue(entries, { criteria, phases: ["regular"], ageAdjust: false, birthDate: null });
    expect(regularOnly?.value).toBeCloseTo((4 * 1000 + 2 * 2000) / 3000, 10);
  });
});

describe("credit share", () => {
  it("is (rating + 2) × minutes over the team's top 8 by that product, positives only", () => {
    const players = [
      { athleteId: "1", minutes: 2000, rating: 8 },
      { athleteId: "2", minutes: 1900, rating: 0 },
      { athleteId: "3", minutes: 1800, rating: -4 },
      ...Array.from({ length: 6 }, (_, i) => ({ athleteId: String(10 + i), minutes: 1000 - i, rating: -2 })),
      { athleteId: "99", minutes: 100, rating: 10 },
      { athleteId: "98", minutes: 50, rating: null },
    ];
    const shares = creditShares(players, 8, 2);
    // The low-minute, high-rating player is in the top 8 by product.
    const top = 10 * 2000 + 2 * 1900 + 12 * 100;
    expect(shares.get("1")).toBeCloseTo(20000 / top, 12);
    expect(shares.get("2")).toBeCloseTo(3800 / top, 12);
    expect(shares.get("99")).toBeCloseTo(1200 / top, 12);
    expect(shares.get("3")).toBe(0);
    expect(shares.get("98")).toBeNull();
  });

  it("adds a player outside the top 8 by product to his own denominator", () => {
    const players = Array.from({ length: 9 }, (_, i) => ({ athleteId: String(i), minutes: 1000, rating: 9 - i }));
    const shares = creditShares(players, 8, 2);
    const top = [11, 10, 9, 8, 7, 6, 5, 4].reduce((sum, value) => sum + value * 1000, 0);
    expect(shares.get("0")).toBeCloseTo(11000 / top, 12);
    expect(shares.get("8")).toBeCloseTo(3000 / (top + 3000), 12);
  });
});

describe("in-house pieces", () => {
  it("true shooting and the adjusted game net", () => {
    expect(trueShooting(30, 20, 10)).toBeCloseTo(30 / (2 * 24.4), 12);
    expect(trueShooting(0, 0, 0)).toBeNull();
    expect(adjustedGameNet({ points: 110, opponentPoints: 100, possessions: 100, opponentNet: 5, venue: "away", homeEdge: 2 })).toBe(17);
    expect(adjustedGameNet({ points: 110, opponentPoints: 100, possessions: 100, opponentNet: 5, venue: "home", homeEdge: 2 })).toBe(13);
    expect(adjustedGameNet({ points: 110, opponentPoints: 100, possessions: 100, opponentNet: 5, venue: "neutral", homeEdge: 2 })).toBe(15);
  });

  it("finds absences as maximal runs", () => {
    const runs = absences(["p", "m", "m", "p", "m", "p", "m", "m", "m"].map((kind, i) => ({ etDate: `2026-01-${String(i + 10)}`, played: kind === "p" })));
    expect(runs).toEqual([
      { start: "2026-01-11", end: "2026-01-12", games: 2 },
      { start: "2026-01-14", end: "2026-01-14", games: 1 },
      { start: "2026-01-16", end: "2026-01-18", games: 3 },
    ]);
  });

  it("derives series winners from four wins", () => {
    const game = (id: string, round: string, home: string, away: string, homeScore: number, awayScore: number) => ({ id, etDate: `2026-04-${id}`, round, homeId: home, awayId: away, homeScore, awayScore });
    const series = deriveSeries([
      game("10", "first-round", "A", "B", 100, 90),
      game("11", "first-round", "A", "B", 100, 90),
      game("12", "first-round", "B", "A", 100, 90),
      game("13", "first-round", "B", "A", 80, 90),
      game("14", "first-round", "A", "B", 100, 90),
      game("20", "finals", "A", "C", 100, 90),
    ]);
    expect(series[0]).toMatchObject({ round: "first-round", winner: "A", wins: { A: 4, B: 1 } });
    expect(series[1]).toMatchObject({ round: "finals", winner: null });
  });
});

describe("availability factor", () => {
  it("caps each continuous absence at 30 games", () => {
    const runs = [
      { start: "a", end: "b", games: 50 },
      { start: "c", end: "d", games: 5 },
    ];
    expect(cappedMissed(runs, 30)).toBe(35);
    const result = availabilityShare(
      [
        { season: 2027, gamesPlayed: 20, absences: [], teamGames: 20 },
        { season: 2026, gamesPlayed: 27, absences: runs, teamGames: 82 },
      ],
      criteria.availability.seasons,
      30,
    );
    // (2 × 20 + 1 × 27) / (2 × 20 + 1 × (27 + 35))
    expect(result.share).toBeCloseTo(67 / 102, 12);
  });

  it("is 0.75 + 0.25 A, times 0.95 only when the lead lists him as out for more than six weeks", () => {
    expect(availabilityFactor(1, false, criteria.availability)).toBe(1);
    expect(availabilityFactor(0.6, false, criteria.availability)).toBeCloseTo(0.9, 12);
    expect(availabilityFactor(0.6, true, criteria.availability)).toBeCloseTo(0.855, 12);
  });
});

describe("weight redistribution", () => {
  it("splits a missing key's weight in proportion between the others", () => {
    expect(redistribute({ a: 14, b: 6, c: 8 }, new Set(["a", "b"]))).toEqual({ a: 19.6, b: 8.4, c: 0 });
    expect(redistribute({ a: 1, b: 1, c: 1 }, new Set(["b"]))).toEqual({ a: 0, b: 3, c: 0 });
  });
});

describe("the anchored scale", () => {
  it("is top × raw / pool max minus the pool mean of that, capped when asked", () => {
    const raws = new Map<string, number | null>([
      ["a", 2],
      ["b", 1],
      ["c", 0],
      ["d", 0],
      ["x", 4],
      ["m", null],
    ]);
    const results = anchored(raws, new Set(["a", "b", "c", "d"]), 4);
    // Scaled: 4, 2, 0, 0; mean 1.5.
    expect(results.get("a")?.score).toBeCloseTo(2.5, 12);
    expect(results.get("c")?.score).toBeCloseTo(-1.5, 12);
    // Outside the pool, above its max: not capped by default, capped with a cap.
    expect(results.get("x")?.score).toBeCloseTo(6.5, 12);
    expect(anchored(raws, new Set(["a", "b", "c", "d"]), 4, 4).get("x")?.score).toBe(4);
    expect(results.get("m")?.score).toBeNull();
  });
});

describe("playoff lift", () => {
  const entries = [
    { season: 2026, phase: "regular" as const, value: 5, minutes: 2500 },
    { season: 2026, phase: "playoff" as const, value: 8, minutes: 300 },
    { season: 2025, phase: "regular" as const, value: 4, minutes: 2400 },
    { season: 2025, phase: "playoff" as const, value: 2, minutes: 200 },
    { season: 2024, phase: "playoff" as const, value: 9, minutes: 0 },
  ];

  it("with a = 0, b = 1 is the plain recency × playoff-minute weighted difference × M / (M + 500)", () => {
    const lift = playoffLift(entries, criteria.recency, 500, { a: 0, b: 1 });
    const mean = (3 * 300 + -2 * 0.55 * 200) / (300 + 0.55 * 200);
    expect(lift.minutes).toBe(500);
    expect(lift.value).toBeCloseTo((mean * 500) / 1000, 12);
    expect(playoffLift(entries.filter((entry) => entry.phase === "regular"), criteria.recency, 500, { a: 0, b: 1 })).toEqual({ value: 0, minutes: 0, runs: [] });
  });

  it("measures each run against the frozen expectation a + b × regular-season BPM and carries the runs", () => {
    const { a, b } = criteria.winning.playoffLift.expectation;
    expect(a).toBe(0.471);
    expect(b).toBe(0.749);
    const lift = playoffLift(entries, criteria.recency, 500, { a, b });
    const l26 = 8 - (a + b * 5);
    const l25 = 2 - (a + b * 4);
    expect(lift.runs).toEqual([
      { season: 2025, regularBpm: 4, expected: a + b * 4, actual: 2, minutes: 200, lift: l25 },
      { season: 2026, regularBpm: 5, expected: a + b * 5, actual: 8, minutes: 300, lift: l26 },
    ]);
    expect(lift.value).toBeCloseTo((((l26 * 300 + l25 * 0.55 * 200) / (300 + 0.55 * 200)) * 500) / 1000, 12);
    // A +11.5 regular season is expected near +9.1: matching it is no longer a drop.
    const star = playoffLift(
      [
        { season: 2026, phase: "regular", value: 11.5, minutes: 2500 },
        { season: 2026, phase: "playoff", value: 9.1, minutes: 500 },
      ],
      criteria.recency,
      500,
      { a, b },
    );
    expect(star.runs[0].expected).toBeCloseTo(9.0845, 10);
    expect(Math.abs(star.value)).toBeLessThan(0.01);
  });

  it("the fit is weighted least squares", () => {
    const points = [
      { x: 0, y: 1, weight: 1 },
      { x: 2, y: 5, weight: 1 },
      { x: 1, y: 100, weight: 0 },
    ];
    expect(fitLine(points)).toEqual({ a: 1, b: 2 });
    const weighted = fitLine([
      { x: 0, y: 0, weight: 3 },
      { x: 1, y: 1, weight: 1 },
      { x: 1, y: 3, weight: 1 },
    ]);
    expect(weighted.b).toBeCloseTo(2, 12);
    expect(weighted.a).toBeCloseTo(0, 12);
  });
});

describe("load factor", () => {
  it("is min(1, Σ recency × minutes / Σ recency × games played / loadMinutes), playoff runs from the team rows", () => {
    const player = {
      seasons: {
        "2027": { regular: { ...line(400), games: 20 } },
        "2026": { regular: { ...line(1500), games: 60 }, playoff: { ...line(100), games: 5 } },
        "2023": { regular: { ...line(3000), games: 80 } },
      },
      teamSeasons: [{ season: 2026, phase: "playoff" as const, teamId: "1", teamGames: 10, gamesPlayed: 8, minutes: 160, minutesSource: "bbref" as const, adjustedNet: null, rating548: null, bpm: null, creditShare548: null, creditShareBpm: null, minutesRank: 5 }],
    };
    const m = (2 * 400 + 1500 + 160) / (2 * 20 + 60 + 8);
    const load = loadFactor(player, criteria);
    expect(load.minutesPerGame).toBeCloseTo(m, 12);
    expect(load.factor).toBeCloseTo(m / 30, 12);
    expect(loadFactor(player, { ...criteria, loadMinutes: 20 }).factor).toBe(1);
    expect(loadFactor({ seasons: {}, teamSeasons: [] }, criteria)).toEqual({ minutesPerGame: null, factor: 1 });
  });
});

describe("awards and media", () => {
  const params = criteria.eyeTest.awards;
  it("weights 2025-26 at 0.65 and 2024-25 at 0.35, 0.6 All-NBA + 0.4 MVP", () => {
    const seasons = { "2026": { allNba: 1, mvp: 0.5, anyVotes: true, games: 70 }, "2025": { allNba: 0.5, mvp: 0, anyVotes: true, games: 70 } };
    expect(awardsValue(seasons, params)).toBeCloseTo(0.65 * 0.8 + 0.35 * 0.3, 12);
  });

  it("skips a season with under 65 games and no votes, moving its weight; both skipped is missing", () => {
    const skipped = { "2026": { allNba: 0, mvp: 0, anyVotes: false, games: 40 }, "2025": { allNba: 0.5, mvp: 0, anyVotes: true, games: 70 } };
    expect(awardsValue(skipped, params)).toBeCloseTo(0.3, 12);
    // 64 games with a vote counts.
    const voted = { "2026": { allNba: 0.1, mvp: 0, anyVotes: true, games: 64 }, "2025": { allNba: 0, mvp: 0, anyVotes: false, games: 10 } };
    expect(awardsValue(voted, params)).toBeCloseTo(0.06, 12);
    const none = { "2026": { allNba: 0, mvp: 0, anyVotes: false, games: 40 }, "2025": { allNba: 0, mvp: 0, anyVotes: false, games: 30 } };
    expect(awardsValue(none, params)).toBeNull();
    expect(awardsValue(undefined, params)).toBeNull();
  });

  it("media score is 1 − ln(mean rank) / ln(101), absent = 101", () => {
    expect(mediaValue([1, 1, 1, 1, 1, 1], 101)).toBe(1);
    expect(mediaValue([undefined, undefined, undefined, undefined, undefined, undefined], 101)).toBeCloseTo(0, 12);
    expect(mediaValue([5, 7, undefined, 9, 3, 6], 101)).toBeCloseTo(1 - Math.log(131 / 6) / Math.log(101), 12);
  });

  it("panel points are (mean of the three trait means − 6) × 2, bounded at ±4", () => {
    const panel = criteria.eyeTest.panel;
    expect(panelPoints({ a: { scalability: 7, playoffTranslatability: 7, defensiveVersatility: 7 }, b: { scalability: 8, playoffTranslatability: 6, defensiveVersatility: 7 } }, panel)).toBeCloseTo(2, 12);
    expect(panelPoints({ a: { scalability: 10, playoffTranslatability: 10, defensiveVersatility: 10 } }, panel)).toBe(4);
    expect(panelPoints({ a: { scalability: 0, playoffTranslatability: 0, defensiveVersatility: 0 } }, panel)).toBe(-4);
    expect(panelPoints(undefined, panel)).toBeNull();
  });

  it("age today in whole years", () => {
    expect(ageOn("1995-02-26", "2026-11-30")).toBe(31);
    expect(ageOn("1995-12-01", "2026-11-30")).toBe(30);
    expect(ageOn(null, "2026-11-30")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The engine on a synthetic league
// ---------------------------------------------------------------------------

function line(minutes: number, points = minutes / 2, assists = minutes / 10, turnovers = minutes / 20): SeasonLine {
  const games = Math.max(1, Math.round(minutes / 30));
  const possessions = minutes * 2;
  return {
    teamIds: ["1"],
    games,
    starts: games,
    minutes,
    possessions,
    possessionGames: { stints: games, estimate: 0 },
    totals: {
      points,
      offensiveRebounds: 0,
      defensiveRebounds: 0,
      rebounds: 0,
      assists,
      steals: 0,
      blocks: 0,
      turnovers,
      fouls: 0,
      fieldGoalsMade: 0,
      fieldGoalsAttempted: points / 1.1,
      threePointersMade: 0,
      threePointersAttempted: 0,
      freeThrowsMade: 0,
      freeThrowsAttempted: 0,
    },
    perGame: { minutes: minutes / games, points: points / games, rebounds: 0, assists: assists / games, steals: 0, blocks: 0, turnovers: turnovers / games },
    per75: { points: (75 * points) / possessions, rebounds: 0, assists: (75 * assists) / possessions, steals: 0, blocks: 0, turnovers: (75 * turnovers) / possessions },
    ts: 0.55,
    rts: 1 + (points % 7) / 100,
  };
}

function syntheticPlayer(i: number, teamId: string): InhousePlayer {
  const minutes = 600 + 37 * i;
  const rating = ((i * 7) % 13) - 4;
  const absencesList = i % 5 === 0 ? [{ start: "2026-01-01", end: "2026-02-20", games: 40 }] : [];
  const playoffs = i % 3 === 0;
  const team = (season: number, phase: "regular" | "playoff", games: number, played: number, mins: number, net: number, s548: number, sBpm: number) => ({
    season,
    phase,
    teamId,
    teamGames: games,
    gamesPlayed: played,
    minutes: mins,
    minutesSource: "in-house" as const,
    adjustedNet: net,
    rating548: rating,
    bpm: rating,
    creditShare548: s548,
    creditShareBpm: sBpm,
    creditShare548Centred: s548 / 2 + ((i % 5) - 2) / 100,
    creditShareBpmCentred: sBpm / 3,
    minutesRank: 1,
  });
  return {
    athleteId: String(1000 + i),
    name: `Player ${i}`,
    position: null,
    teamId,
    seasons: {
      "2026": { regular: line(minutes * 3, minutes * 1.5 + i, minutes / 5 + i, minutes / 15), ...(playoffs ? { playoff: line(200) } : {}) },
      "2027": { regular: line(minutes, minutes / 2 + i, minutes / 8, minutes / 25) },
    },
    onOff: { "2026": { regular: { games: 50, onPossessions: 4000, onNet: (i % 9) - 3, offPossessions: 1500, offNet: (i % 4) - 2 } } },
    teamSeasons: [
      team(2026, "regular", 82, 60, minutes * 3, (i % 11) - 5, 0.05 + (i % 10) / 40, 0.06 + (i % 9) / 40),
      team(2027, "regular", 20, 18, minutes, (i % 7) - 3, 0.04 + (i % 8) / 40, 0.05 + (i % 6) / 40),
      ...(playoffs ? [team(2026, "playoff", 10, 10, 200, 1, 0.2, 0.3)] : []),
    ],
    playoffMinutes: playoffs ? { "2026": 200 } : {},
    availability: {
      "2026": { teamGames: 82, gamesPlayed: 82 - (absencesList[0]?.games ?? 0), absences: absencesList },
      "2027": { teamGames: 20, gamesPlayed: 18, absences: [{ start: "2026-11-01", end: "2026-11-03", games: 2 }] },
    },
    series: playoffs
      ? [
          { season: 2026, teamId, round: "first-round", opponentId: "9", won: true, wins: 4, losses: 2, minutes: 120, played: true, missingGames: 0, runMinutesRank: 1 },
          { season: 2026, teamId, round: "conference-semifinal", opponentId: "8", won: true, wins: 4, losses: 3, minutes: 0, played: i % 2 === 0, missingGames: 1, runMinutesRank: 1 },
          { season: 2026, teamId, round: "conference-final", opponentId: "7", won: false, wins: 1, losses: 4, minutes: 80, played: true, missingGames: 0, runMinutesRank: 1 },
        ]
      : [],
    score: {
      box: { "2026": rating, "2027": rating + ((i % 3) - 1) },
      pieces: [],
      onCourtEnd2026: 0,
      end2026: null,
      published: { score: rating, scoreBox: rating, scoreOnCourt: ((i % 5) - 2) / 2, scoreShare: 0.4, impact: 1 },
    },
    weightedMinutes: 0,
    inPool: false,
    injury: null,
    missing: {},
  };
}

function syntheticDataset(): InhouseDataset {
  const players: InhousePlayer[] = [];
  for (let i = 0; i < 40; i += 1) players.push(syntheticPlayer(i, String((i % 4) + 1)));
  return { version: 1, throughEtDate: "2026-11-30", sources: {}, notes: [], league: {}, players };
}

function syntheticExternal(dataset: InhouseDataset): ExternalInputs {
  const external: ExternalInputs = { running: {}, seasonal: { bpm: {}, lebron: {} }, birthDates: {}, awards: {}, mediaLists: {} };
  for (const id of ["epm", "darko", "xrapm", "rapmTimeDecay", "rapm3y"]) external.running![id] = {};
  for (const list of criteria.eyeTest.media.lists) external.mediaLists![list] = {};
  dataset.players.forEach((player, i) => {
    const id = player.athleteId;
    external.running!.epm[id] = (i % 7) - 2;
    external.running!.darko[id] = (i % 5) - 1;
    if (id !== "1002") external.running!.xrapm[id] = (i % 6) - 2;
    external.running!.rapmTimeDecay[id] = (i % 8) - 3;
    external.running!.rapm3y[id] = (i % 9) - 3;
    external.seasonal!.lebron[id] = [{ season: 2026, phase: "regular", value: (i % 4) - 1, minutes: 2000 }];
    external.seasonal!.bpm[id] = [
      { season: 2026, phase: "regular", value: (i % 10) - 3, minutes: 2000 },
      { season: 2027, phase: "regular", value: (i % 6) - 2, minutes: 500 },
      ...(i % 3 === 0 ? [{ season: 2026, phase: "playoff" as const, value: (i % 10) - 3 + ((i % 4) - 1.5), minutes: 200 }] : []),
    ];
    external.birthDates![id] = `${1995 + (i % 10)}-03-15`;
    // Player 1001: both award seasons skipped (missing); others eligible.
    external.awards![id] =
      id === "1001"
        ? { "2026": { allNba: 0, mvp: 0, anyVotes: false, games: 30 }, "2025": { allNba: 0, mvp: 0, anyVotes: false, games: 20 } }
        : { "2026": { allNba: i % 4 === 0 ? i / 40 : 0, mvp: i === 36 ? 0.8 : 0, anyVotes: i % 4 === 0, games: 70 }, "2025": { allNba: 0, mvp: 0, anyVotes: false, games: 70 } };
    criteria.eyeTest.media.lists.forEach((list, k) => {
      if (i >= 20) external.mediaLists![list][id] = 1 + ((i + k) % 30);
    });
  });
  return external;
}

describe("the engine", () => {
  const dataset = syntheticDataset();
  const external = syntheticExternal(dataset);
  const result = rankPlayers({ dataset, criteria, external });
  const card = (id: string) => result.cards.find((entry) => entry.athleteId === id) as (typeof result.cards)[number];

  it("pools each team's top 8 by weighted minutes", () => {
    expect(referencePool(dataset.players, criteria).size).toBe(32);
    expect(result.poolSize).toBe(32);
    expect(result.missing).toEqual(["eyeTest.panel: no panel.json (0 points for everyone)"]);
  });

  it("adds up exactly: score = 50 + Σ pillar points − availability cost, in hundredths", () => {
    for (const entry of result.cards) {
      const sum = 5000 + Object.values(entry.pillars).reduce((total, pillar) => total + Math.round(pillar.points * 100), 0) - Math.round(entry.availability.cost * 100);
      expect(Math.round(entry.score * 100)).toBe(sum - Math.round(entry.availability.outLongCost * 100));
      expect(Math.round(entry.rawTotal * 100) - Math.round(entry.availability.cost * 100)).toBe(Math.round(entry.score * 100));
      expect(entry.scorePrePanel).toBe(entry.score);
    }
  });

  it("charges availability only on the part above 50, with no six-week rule unless listed", () => {
    for (const entry of result.cards) {
      if (entry.rawTotal <= 50) expect(entry.availability.cost).toBe(0);
      else expect(entry.availability.cost).toBeCloseTo((entry.rawTotal - 50) * (1 - entry.availability.factor), 1);
      expect(entry.availability.factor).toBeCloseTo(0.75 + 0.25 * (entry.availability.share as number), 12);
    }
    // 2026: 42 played, one 40-game absence counted as 30; 2027: 18 played, 2 missed.
    expect(card("1005").availability.share).toBeCloseTo((1 * 42 + 2 * 18) / (1 * (42 + 30) + 2 * 20), 12);
  });

  it("averages the plus-minus family with on/off at half weight, and Impact as the mean of the families", () => {
    const entry = card("1004");
    const z = (metric: string) => entry.components[`impact.${metric}`].score as number;
    expect(entry.families.plusMinus.z).toBeCloseTo((z("onCourt548") + z("rapmTimeDecay") + z("rapm3y") + 0.5 * z("onOff")) / 3.5, 12);
    expect(entry.families.box.z).toBeCloseTo((z("box548") + z("bpm")) / 2, 12);
    expect(entry.impactZ).toBeCloseTo(((entry.families.box.z as number) + (entry.families.plusMinus.z as number) + (entry.families.hybrid.z as number)) / 3, 12);
    expect(entry.pillars.impact.points).toBeCloseTo(result.c * criteria.impact.weight * (entry.impactZ as number), 1);
    // A metric missing for him: the family averages the rest.
    const missing = card("1002");
    expect(missing.families.hybrid.available).toEqual(["epm", "darko", "lebron"]);
    expect(missing.families.hybrid.z).toBeCloseTo(
      ((missing.components["impact.epm"].score as number) + (missing.components["impact.darko"].score as number) + (missing.components["impact.lebron"].score as number)) / 3,
      12,
    );
  });

  it("running metrics are not shrunk; seasonal ones are", () => {
    const entry = card("1004");
    expect(entry.components["impact.epm"].shrunk).toBe(entry.components["impact.epm"].raw);
    expect(entry.components["impact.bpm"].shrunk).not.toBe(entry.components["impact.bpm"].raw);
  });

  it("splits a missing family's weight between the others", () => {
    const inhouseOnly = rankPlayers({ dataset, criteria });
    const entry = inhouseOnly.cards[0];
    expect(entry.families.hybrid.z).toBeNull();
    expect(entry.families.box.available).toEqual(["box548"]);
    expect(entry.pillars.impact.weights.hybrid).toBe(0);
    expect(entry.pillars.impact.weights.box).toBeCloseTo(criteria.impact.weight / 2, 10);
    expect(entry.pillars.impact.weights.plusMinus).toBeCloseTo(criteria.impact.weight / 2, 10);
  });

  it("team success credits the mean of the two credit shares, shrunk with k = 40 weighted games", () => {
    const entry = card("1004");
    const player = dataset.players.find((candidate) => candidate.athleteId === "1004") as InhousePlayer;
    const rows = player.teamSeasons.filter((team) => team.phase === "regular");
    const weight = rows.reduce((sum, team) => sum + criteria.recency[String(team.season)] * team.gamesPlayed, 0);
    const raw =
      rows.reduce((sum, team) => sum + criteria.recency[String(team.season)] * team.gamesPlayed * ((team.adjustedNet as number) + 10) * (((team.creditShare548 as number) + (team.creditShareBpm as number)) / 2), 0) /
      weight;
    expect(entry.components["winning.teamSuccess"].raw).toBeCloseTo(raw, 12);
    expect(entry.components["winning.teamSuccess"].weight).toBeCloseTo(weight, 12);
    const poolRaws = result.cards.filter((candidate) => candidate.inPool).map((candidate) => candidate.components["winning.teamSuccess"].raw as number);
    const mean = poolRaws.reduce((sum, value) => sum + value, 0) / poolRaws.length;
    expect(entry.components["winning.teamSuccess"].shrunk).toBeCloseTo(shrink(raw, weight, mean, 40), 12);
  });

  it("playoff resume counts series won and played, by round value × playoff credit share × recency, anchored", () => {
    // i = 6 (even): played both won series; i = 3 (odd): not the second.
    const even = card("1006").components["winning.playoffResume"].raw as number;
    const odd = card("1003").components["winning.playoffResume"].raw as number;
    expect(even).toBeCloseTo((1 + 1.25) * 0.25, 12);
    expect(odd).toBeCloseTo(1 * 0.25, 12);
    expect(card("1001").components["winning.playoffResume"].raw).toBe(0);
    const scores = result.cards.filter((entry) => entry.inPool).map((entry) => entry.components["winning.playoffResume"].score as number);
    expect(Math.max(...scores) - Math.min(...scores)).toBeCloseTo(4, 10);
  });

  it("playoff lift is 0 without playoff minutes and centred there", () => {
    expect(card("1001").components["winning.playoffLift"].score).toBe(0);
    expect(card("1003").components["winning.playoffLift"].score).not.toBe(0);
  });

  it("moves the awards weight to media when both award seasons are skipped", () => {
    const entry = card("1001");
    expect(entry.components["eyeTest.awards"].score).toBeNull();
    expect(entry.pillars.eyeTest.weights.awards).toBe(0);
    expect(entry.pillars.eyeTest.weights.media).toBe(13);
    expect(card("1004").pillars.eyeTest.weights.awards).toBe(7);
    expect(card("1004").components["eyeTest.awards"].score).toBeLessThanOrEqual(4);
  });

  it("adds panel points directly and leaves the pre-panel score alone; lists out-for-season players separately", () => {
    const top = result.cards[0].athleteId;
    const withPanel = rankPlayers({
      dataset,
      criteria,
      external: {
        ...external,
        outForSeason: ["1001"],
        panel: { [top]: { a: { scalability: 9, playoffTranslatability: 8, defensiveVersatility: 7 }, b: { scalability: 10, playoffTranslatability: 10, defensiveVersatility: 10 } } },
      },
    });
    const entry = withPanel.cards.find((candidate) => candidate.athleteId === top) as (typeof result.cards)[number];
    // Mean trait 9: (9 − 6) × 2 = 6, bounded at 4.
    expect(entry.panelPoints).toBe(4);
    expect(entry.pillars.eyeTest.points).toBeCloseTo(result.cards[0].pillars.eyeTest.points + 4, 10);
    expect(entry.scorePrePanel).toBe(result.cards[0].score);
    expect(withPanel.outForSeason.map((candidate) => candidate.athleteId)).toEqual(["1001"]);
    expect(withPanel.cards.some((candidate) => candidate.athleteId === "1001")).toBe(false);
  });

  it("c puts the top pre-panel score at the target", () => {
    const atUnit = rankPlayers({ dataset, criteria: { ...criteria, scale: { ...criteria.scale, c: 1 } }, external });
    const c = cForTopScore(atUnit, 50, 96);
    const frozen = rankPlayers({ dataset, criteria: { ...criteria, scale: { ...criteria.scale, c } }, external });
    expect(Math.max(...frozen.cards.map((entry) => entry.scorePrePanel))).toBeCloseTo(96, 1);
  });

  it("the Opus variant sets Impact 39 and playoff resume 4, Winning following", () => {
    const opus = withVariant(criteria, "opus");
    expect(opus.impact.weight).toBe(39);
    expect(opus.winning.components.playoffResume).toBe(4);
    expect(opus.winning.weight).toBe(26);
    expect(opus.impact.weight + opus.production.weight + opus.winning.weight + opus.eyeTest.weight).toBe(100);
    expect(opus.scale.c).toBe(criteria.scale.c);
  });

  it("scales positive Impact and Production points by L, leaves negative ones and the other pillars alone", () => {
    const tight = rankPlayers({ dataset, criteria: { ...criteria, loadMinutes: 60 }, external });
    let positives = 0;
    for (const entry of tight.cards) {
      const L = entry.load.factor;
      expect(L).toBeLessThan(1);
      for (const id of ["impact", "production"] as const) {
        const pillar = entry.pillars[id];
        if (pillar.pointsBeforeLoad > 0) {
          positives += 1;
          expect(pillar.points).toBeCloseTo(pillar.pointsBeforeLoad * L, 1);
        } else expect(pillar.points).toBe(pillar.pointsBeforeLoad);
      }
      expect(entry.pillars.winning.points).toBe(entry.pillars.winning.pointsBeforeLoad);
      expect(entry.pillars.eyeTest.points).toBe(entry.pillars.eyeTest.pointsBeforeLoad);
      const sum = 5000 + Object.values(entry.pillars).reduce((total, pillar) => total + Math.round(pillar.points * 100), 0) - Math.round(entry.availability.cost * 100);
      expect(Math.round(entry.score * 100)).toBe(sum);
      const same = result.cards.find((candidate) => candidate.athleteId === entry.athleteId) as (typeof result.cards)[number];
      expect(same.pillars.impact.pointsBeforeLoad).toBe(entry.pillars.impact.pointsBeforeLoad);
    }
    expect(positives).toBeGreaterThan(10);
  });

  it("charges out-long as its own line after availability and keeps the sum exact", () => {
    const top = result.cards[0];
    const listed = rankPlayers({ dataset, criteria, external: { ...external, outLong: [top.athleteId] } });
    const entry = listed.cards.find((candidate) => candidate.athleteId === top.athleteId) as (typeof result.cards)[number];
    expect(entry.availability.outLong).toBe(true);
    expect(entry.availability.cost).toBe(top.availability.cost);
    const aboveAfterAvailability = top.rawTotal - 50 - top.availability.cost;
    expect(entry.availability.outLongCost).toBeCloseTo(aboveAfterAvailability * 0.05, 2);
    expect(entry.score).toBeCloseTo(50 + aboveAfterAvailability * 0.95, 2);
    expect(Math.round(entry.rawTotal * 100) - Math.round(entry.availability.cost * 100) - Math.round(entry.availability.outLongCost * 100)).toBe(Math.round(entry.score * 100));
    expect(entry.scorePrePanel).toBe(entry.score);
  });

  it("reads status.json and rejects a malformed one", () => {
    const status = readStatus({
      outForSeason: [{ athleteId: "1001", name: "Player 1", reason: "ACL", source: "team", sourceDate: "2026-12-01" }],
      outLong: [{ athleteId: "1004", name: "Player 4", injury: "knee", expectedReturn: "2027-01-15", source: "team", sourceDate: "2026-12-01" }],
    });
    expect(status.outLong[0].athleteId).toBe("1004");
    expect(() => readStatus({ outForSeason: [] })).toThrow();
    expect(() => readStatus({ outForSeason: [{ name: "x" }], outLong: [] })).toThrow();
  });

  it("is deterministic", () => {
    expect(JSON.stringify(rankPlayers({ dataset: syntheticDataset(), criteria, external: syntheticExternal(syntheticDataset()) }))).toBe(JSON.stringify(result));
  });
});

describe("criteria v2 parameters", () => {
  const dataset = syntheticDataset();
  const external = syntheticExternal(dataset);
  const v1Result = rankPlayers({ dataset, criteria, external });
  const card = (result: ReturnType<typeof rankPlayers>, id: string) => result.cards.find((entry) => entry.athleteId === id) as (typeof result.cards)[number];

  it("criteria.json holds the D8 rulings", () => {
    expect(v2.impact.weight).toBe(41);
    expect(v2.production.components).toEqual({ scoring: 11, playmaking: 5 });
    expect(v2.winning.components).toEqual({ teamSuccess: 13, playoffResume: 6, playoffLift: 4 });
    expect(v2.winning.playoffLift.shrinkMinutes).toBe(1000);
    expect(v2.eyeTest.components).toEqual({ awards: 9, media: 11 });
    expect(v2.eyeTest.panel.weight).toBe(0);
    expect(v2.impact.weight + v2.production.weight + v2.winning.weight + v2.eyeTest.weight).toBe(100);
    expect(v2.winning.teamSuccess.creditCentring).toBe("teamMean");
    expect(v2.ageCurve.scaling).toBe("poolSd");
    expect(v2.ageCurve.scaleReference).toBe("box548");
    expect(v2.availability.apply).toBe(false);
    expect(v2.loadMinutes).toBe(30);
    expect(v2.scale.targetTop).toBe(98);
  });

  it("setting the named parameters back gives criteria v1 exactly (apart from c, which each design freezes)", () => {
    const back: Criteria = {
      ...v2,
      name: criteria.name,
      ageCurve: { ...v2.ageCurve, scaling: "none" },
      scale: { ...v2.scale, c: criteria.scale.c, targetTop: 96 },
      impact: { ...v2.impact, weight: 37 },
      production: { ...v2.production, weight: 10, components: { scoring: 6, playmaking: 4 } },
      winning: {
        ...v2.winning,
        weight: 28,
        components: { teamSuccess: 14, playoffResume: 6, playoffLift: 8 },
        teamSuccess: { ...v2.winning.teamSuccess, creditCentring: "none" },
        playoffLift: { ...v2.winning.playoffLift, shrinkMinutes: 500 },
      },
      eyeTest: { ...v2.eyeTest, weight: 25, components: { awards: 7, media: 6 }, panel: { ...v2.eyeTest.panel, weight: 12 } },
      availability: { ...v2.availability, apply: true },
      variants: { opus: { impactWeight: 39, playoffResumeWeight: 4 } },
    };
    expect(back).toEqual(criteria);
  });

  it("rejects an unknown centring or scaling, a missing apply flag and pillar weights that do not add up to 100", () => {
    const clone = () => JSON.parse(JSON.stringify(v2)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const a = clone();
    a.winning.teamSuccess.creditCentring = "league";
    expect(() => readCriteria(a)).toThrow(/creditCentring/);
    const b = clone();
    b.ageCurve.scaling = "sd";
    expect(() => readCriteria(b)).toThrow(/scaling/);
    const c = clone();
    delete c.availability.apply;
    expect(() => readCriteria(c)).toThrow(/apply/);
    const d = clone();
    d.impact.weight = 40;
    expect(() => readCriteria(d)).toThrow(/100/);
    const e = clone();
    delete e.scale.targetTop;
    expect(() => readCriteria(e)).toThrow(/targetTop/);
  });

  it("team-centres ratings on the minutes-weighted team mean before credit share; nulls stay out", () => {
    const players = [
      { athleteId: "a", minutes: 2000, rating: 6 },
      { athleteId: "b", minutes: 1000, rating: 2 },
      { athleteId: "c", minutes: 1000, rating: -1 },
      { athleteId: "d", minutes: 500, rating: null },
    ];
    // Mean = (6 × 2000 + 2 × 1000 − 1 × 1000) / 4000 = 3.25.
    expect(teamCentred(players).map((player) => player.rating)).toEqual([2.75, -1.25, -4.25, null]);
    const shares = creditShares(teamCentred(players), 8, 2);
    expect(shares.get("a")).toBeCloseTo(9500 / 10250, 12);
    expect(shares.get("b")).toBeCloseTo(750 / 10250, 12);
    expect(shares.get("c")).toBe(0);
    expect(shares.get("d")).toBeNull();
    // A better team (every rating + 5) changes the plain shares but not the centred ones.
    const better = players.map((player) => ({ ...player, rating: player.rating === null ? null : player.rating + 5 }));
    expect(creditShares(better, 8, 2).get("a")).not.toBeCloseTo(shares.get("a") as number, 6);
    expect(creditShares(teamCentred(better), 8, 2).get("a")).toBeCloseTo(shares.get("a") as number, 12);
  });

  it("creditCentring teamMean uses the centred shares in team success and playoff resume", () => {
    const centred = rankPlayers({ dataset, criteria: { ...criteria, winning: { ...criteria.winning, teamSuccess: { ...criteria.winning.teamSuccess, creditCentring: "teamMean" } } }, external });
    const player = dataset.players.find((candidate) => candidate.athleteId === "1006") as InhousePlayer;
    const rows = player.teamSeasons.filter((team) => team.phase === "regular");
    const weight = rows.reduce((sum, team) => sum + criteria.recency[String(team.season)] * team.gamesPlayed, 0);
    const raw =
      rows.reduce(
        (sum, team) => sum + criteria.recency[String(team.season)] * team.gamesPlayed * ((team.adjustedNet as number) + 10) * (((team.creditShare548Centred as number) + (team.creditShareBpmCentred as number)) / 2),
        0,
      ) / weight;
    expect(card(centred, "1006").components["winning.teamSuccess"].raw).toBeCloseTo(raw, 12);
    const run = player.teamSeasons.find((team) => team.phase === "playoff") as InhousePlayer["teamSeasons"][number];
    const share = ((run.creditShare548Centred as number) + (run.creditShareBpmCentred as number)) / 2;
    expect(card(centred, "1006").components["winning.playoffResume"].raw).toBeCloseTo((1 + 1.25) * share, 12);
    expect(card(v1Result, "1006").components["winning.playoffResume"].raw).toBeCloseTo((1 + 1.25) * 0.25, 12);
    // A dataset built before the centred fields existed is refused rather than read as v1.
    const old: InhouseDataset = {
      ...dataset,
      players: dataset.players.map((p) => ({ ...p, teamSeasons: p.teamSeasons.map(({ creditShare548Centred: _a, creditShareBpmCentred: _b, ...rest }) => rest) })), // eslint-disable-line @typescript-eslint/no-unused-vars
    };
    expect(() => rankPlayers({ dataset: old, criteria: v2, external })).toThrow(/creditCentring/);
    expect(() => rankPlayers({ dataset: old, criteria, external })).not.toThrow();
  });

  it("scales the age curve per metric by its pool SD over the 548 box rating's, from unadjusted values", () => {
    const scaled = rankPlayers({ dataset, criteria: { ...criteria, ageCurve: { ...criteria.ageCurve, scaling: "poolSd" } }, external });
    const pool = referencePool(dataset.players, criteria);
    const sd = (values: number[]) => poolStats(values).sd;
    const poolPlayers = dataset.players.filter((player) => pool.has(player.athleteId));
    const boxSd = sd(poolPlayers.map((player) => seasonalValue(Object.entries(player.score.box).map(([season, value]) => ({ season: Number(season), phase: "regular" as const, value, minutes: player.seasons[season].regular?.minutes ?? 0 })), { criteria, phases: ["regular"], ageAdjust: false, birthDate: null })?.value as number));
    const bpmSd = sd(poolPlayers.map((player) => seasonalValue(external.seasonal!.bpm[player.athleteId], { criteria, phases: ["regular", "playoff"], ageAdjust: false, birthDate: null })?.value as number));
    expect(scaled.ageScales.box548).toBe(1);
    expect(scaled.ageScales.bpm).toBeCloseTo(bpmSd / boxSd, 12);
    expect(v1Result.ageScales).toEqual({ box548: 1, bpm: 1, onOff: 1, lebron: 1 });
    // Band 0 (player 1000, born 1995-03-15, 30 in 2026): no change either way.
    expect(card(scaled, "1000").components["impact.bpm"].raw).toBeCloseTo(card(v1Result, "1000").components["impact.bpm"].raw as number, 12);
    const entries = external.seasonal!.bpm["1007"]; // born 2002-03-15 → 23 in 2026 (+0.5 per season of gap)
    const expected = seasonalValue(entries, { criteria, phases: ["regular", "playoff"], ageAdjust: true, birthDate: "2002-03-15", ageScale: scaled.ageScales.bpm });
    expect(card(scaled, "1007").components["impact.bpm"].raw).toBeCloseTo(expected?.value as number, 12);
    const plain = seasonalValue(entries, { criteria, phases: ["regular", "playoff"], ageAdjust: true, birthDate: "2002-03-15" });
    const none = seasonalValue(entries, { criteria, phases: ["regular", "playoff"], ageAdjust: false, birthDate: null });
    expect((expected?.value as number) - (none?.value as number)).toBeCloseTo(((plain?.value as number) - (none?.value as number)) * scaled.ageScales.bpm, 12);
  });

  it("availability.apply false charges nothing, even for a player listed out long", () => {
    const top = v1Result.cards[0].athleteId;
    const free = rankPlayers({ dataset, criteria: { ...criteria, availability: { ...criteria.availability, apply: false } }, external: { ...external, outLong: [top] } });
    for (const entry of free.cards) {
      expect(entry.availability.factor).toBe(1);
      expect(entry.availability.cost).toBe(0);
      expect(entry.availability.outLongCost).toBe(0);
      expect(entry.availability.outLong).toBe(false);
      expect(entry.score).toBe(entry.rawTotal);
    }
    // A is still reported.
    expect(card(free, "1005").availability.share).toBeCloseTo(card(v1Result, "1005").availability.share as number, 12);
    // The load factor stays.
    expect(card(free, "1005").load).toEqual(card(v1Result, "1005").load);
  });

  it("a panel weight of 0 gives no panel points whatever panel.json holds", () => {
    const top = v1Result.cards[0].athleteId;
    const panel = { [top]: { a: { scalability: 10, playoffTranslatability: 10, defensiveVersatility: 10 } } };
    const off = rankPlayers({ dataset, criteria: { ...criteria, eyeTest: { ...criteria.eyeTest, components: { awards: 9, media: 16 }, panel: { ...criteria.eyeTest.panel, weight: 0 } } }, external: { ...external, panel } });
    const entry = card(off, top);
    expect(entry.panelPoints).toBe(0);
    expect(entry.score).toBe(entry.scorePrePanel);
  });

  it("c from scale.targetTop puts the top score at 98 under criteria v2", () => {
    const atUnit = rankPlayers({ dataset, criteria: { ...v2, scale: { ...v2.scale, c: 1 } }, external });
    const c = cForTopScore(atUnit, v2.scale.base, v2.scale.targetTop);
    const frozen = rankPlayers({ dataset, criteria: { ...v2, scale: { ...v2.scale, c } }, external });
    expect(Math.max(...frozen.cards.map((entry) => entry.score))).toBeCloseTo(98, 1);
  });
});

describe("isolation", () => {
  it("nothing under season, model or score imports the rankings folder, and rankings touches no files, network or clock", () => {
    const files = (directory: string): string[] =>
      fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(directory, entry.name)) : [path.join(directory, entry.name)]));
    for (const folder of ["src/lib/season", "src/lib/model", "src/lib/score"]) {
      for (const file of files(path.join(ROOT, folder))) expect(fs.readFileSync(file, "utf-8")).not.toMatch(/lib\/rankings/);
    }
    for (const file of files(path.join(ROOT, "src/lib/rankings"))) {
      const text = fs.readFileSync(file, "utf-8");
      expect(text).not.toMatch(/from "node:|require\(|fetch\(|Date\.now|new Date\(/);
    }
  });
});
