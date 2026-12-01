// The 548 Top 20's engine (src/lib/rankings/): evidence weights, the age curve, shrinkage,
// family averaging with a missing family, credit share, the availability factor with the
// 30-game cap, the exact additivity of the score, and the folder's isolation.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { readCriteria, type Criteria } from "@/lib/rankings/criteria";
import { rankPlayers, redistribute, standardize } from "@/lib/rankings/engine";
import {
  ageAdjusted,
  ageBandAdjustment,
  ageInSeason,
  availabilityFactor,
  availabilityShare,
  evidenceWeight,
  shrink,
  weightedMean,
} from "@/lib/rankings/evidence";
import { absences, adjustedGameNet, cappedMissed, creditShares, deriveSeries, trueShooting } from "@/lib/rankings/inhouse";
import { referencePool, weightedMinutes } from "@/lib/rankings/pool";
import type { InhouseDataset, InhousePlayer, SeasonLine } from "@/lib/rankings/types";

const ROOT = path.join(__dirname, "..");
const criteria: Criteria = readCriteria(JSON.parse(fs.readFileSync(path.join(ROOT, "data/rankings/2026-12/criteria.json"), "utf-8")));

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
    const { results, rawStats } = standardize(raws, new Set(["a", "b"]), 1500);
    expect(rawStats.mean).toBe(2);
    expect(results.get("a")?.shrunk).toBe(3);
    expect(results.get("b")?.shrunk).toBe(1);
    expect(results.get("a")?.score).toBeCloseTo(1, 10);
    expect(results.get("b")?.score).toBeCloseTo(-1, 10);
    expect(results.get("c")?.shrunk).toBe(51);
    expect(results.get("d")?.score).toBeNull();
  });
});

describe("credit share", () => {
  it("is (rating + 2) × minutes over the team's top 8, positives only", () => {
    const players = [
      { athleteId: "1", minutes: 2000, rating: 8 },
      { athleteId: "2", minutes: 1900, rating: 0 },
      { athleteId: "3", minutes: 1800, rating: -4 },
      ...Array.from({ length: 6 }, (_, i) => ({ athleteId: String(10 + i), minutes: 1000 - i, rating: -2 })),
      { athleteId: "99", minutes: 100, rating: 10 },
      { athleteId: "98", minutes: 50, rating: null },
    ];
    const shares = creditShares(players, 8, 2);
    const top = 10 * 2000 + 2 * 1900;
    expect(shares.get("1")).toBeCloseTo(20000 / top, 12);
    expect(shares.get("2")).toBeCloseTo(3800 / top, 12);
    expect(shares.get("3")).toBe(0);
    // Ninth by minutes: added to his own denominator.
    expect(shares.get("99")).toBeCloseTo(1200 / (top + 1200), 12);
    expect(shares.get("98")).toBeNull();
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

  it("is 0.75 + 0.25 A, times 0.95 when out for more than six weeks", () => {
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
  return {
    athleteId: String(1000 + i),
    name: `Player ${i}`,
    position: null,
    teamId,
    seasons: {
      "2026": { regular: line(minutes * 3, minutes * 1.5 + i, minutes / 5 + i, minutes / 15), ...(i % 3 === 0 ? { playoff: line(200) } : {}) },
      "2027": { regular: line(minutes, minutes / 2 + i, minutes / 8, minutes / 25) },
    },
    onOff: { "2026": { regular: { games: 50, onPossessions: 4000, onNet: (i % 9) - 3, offPossessions: 1500, offNet: (i % 4) - 2 } } },
    teamSeasons: [
      { season: 2026, phase: "regular", teamId, teamGames: 82, gamesPlayed: 60, minutes: minutes * 3, adjustedNet: (i % 11) - 5, rating548: rating, creditShare548: 0.05 + (i % 10) / 40, minutesRank: 1 },
      { season: 2027, phase: "regular", teamId, teamGames: 20, gamesPlayed: 18, minutes, adjustedNet: (i % 7) - 3, rating548: rating, creditShare548: 0.04 + (i % 8) / 40, minutesRank: 1 },
      ...(i % 3 === 0 ? [{ season: 2026, phase: "playoff" as const, teamId, teamGames: 10, gamesPlayed: 10, minutes: 200, adjustedNet: 1, rating548: rating, creditShare548: 0.2, minutesRank: 1 }] : []),
    ],
    availability: { "2026": { teamGames: 82, gamesPlayed: 82 - (absencesList[0]?.games ?? 0), absences: absencesList }, "2027": { teamGames: 20, gamesPlayed: 18, absences: [{ start: "2026-11-01", end: "2026-11-03", games: 2 }] } },
    series: i % 3 === 0 ? [{ season: 2026, teamId, round: "first-round", opponentId: "9", won: true, wins: 4, losses: 2, minutes: 200, runMinutesRank: 1 }] : [],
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

describe("the engine", () => {
  const dataset = syntheticDataset();
  const result = rankPlayers({ dataset, criteria });

  it("pools each team's top 8 by weighted minutes", () => {
    expect(referencePool(dataset.players, criteria).size).toBe(32);
    expect(result.poolSize).toBe(32);
  });

  it("adds up exactly: score = 50 + Σ pillar points − availability cost, in hundredths", () => {
    for (const card of result.cards) {
      const sum = 5000 + Object.values(card.pillars).reduce((total, pillar) => total + Math.round(pillar.points * 100), 0) - Math.round(card.availability.cost * 100);
      expect(Math.round(card.score * 100)).toBe(sum);
      expect(Math.round(card.rawTotal * 100) - Math.round(card.availability.cost * 100)).toBe(Math.round(card.score * 100));
      for (const pillar of Object.values(card.pillars)) expect(Number.isInteger(Math.round(pillar.points * 100))).toBe(true);
    }
  });

  it("charges availability only on the part above 50", () => {
    for (const card of result.cards) {
      if (card.rawTotal <= 50) expect(card.availability.cost).toBe(0);
      else expect(card.availability.cost).toBeCloseTo((card.rawTotal - 50) * (1 - card.availability.factor), 1);
    }
    const capped = result.cards.find((card) => card.athleteId === "1005");
    // 2026: 42 played, one 40-game absence counted as 30; 2027: 18 played, 2 missed.
    expect(capped?.availability.share).toBeCloseTo((1 * 42 + 2 * 18) / (1 * (42 + 30) + 2 * 20), 12);
  });

  it("splits a missing family's third between the others, per player", () => {
    // No hybrid metric anywhere: box and plus-minus take half of Impact each.
    const card = result.cards[0];
    const impact = result.pillarWeights.impact;
    expect(card.families.hybrid.score).toBeNull();
    expect(card.pillars.impact.weights.hybrid).toBe(0);
    expect(card.pillars.impact.weights.box).toBeCloseTo(impact / 2, 10);
    expect(card.pillars.impact.weights.plusMinus).toBeCloseTo(impact / 2, 10);
    // The plus-minus family is the mean z of its available metrics.
    const z = [card.components["impact.onCourt548"].score, card.components["impact.onOff"].score] as number[];
    expect(card.families.plusMinus.score).toBeCloseTo((z[0] + z[1]) / 2, 12);
    expect(card.pillars.impact.parts.box).toBeCloseTo(result.c * (impact / 2) * (card.families.box.score as number), 10);
  });

  it("redistributes a missing component within its pillar and rescales a missing pillar", () => {
    const card = result.cards[0];
    // Playoff lift (8) has no input: team success 14 and resume 6 take it in proportion.
    expect(card.pillars.winning.weights.playoffLift).toBe(0);
    expect(card.pillars.winning.weights.teamSuccess / card.pillars.winning.weights.playoffResume).toBeCloseTo(14 / 6, 10);
    expect(card.pillars.eyeTest.missing).toBe(true);
    expect(result.pillarWeights.eyeTest).toBe(0);
    expect(result.pillarWeights.impact + result.pillarWeights.production + result.pillarWeights.winning).toBeCloseTo(100, 10);
    expect(result.complete).toBe(false);
  });

  it("uses the panel and outside metrics when given, and lists players out for the season separately", () => {
    const top = result.cards[0].athleteId;
    const withPanel = rankPlayers({
      dataset,
      criteria,
      panel: { [top]: { graders: { a: { scalability: 9, playoffTranslatability: 8, defensiveVersatility: 7 }, b: { scalability: 10, playoffTranslatability: 10, defensiveVersatility: 10 } } } },
      external: { outForSeason: ["1001"], metrics: { epm: { [top]: [{ season: 2027, phase: "regular", value: 5, minutes: 500 }] } } },
    });
    const card = withPanel.cards.find((entry) => entry.athleteId === top);
    // Mean trait 9: (9 − 6) × 2 = 6, bounded at 4.
    expect(card?.components["eyeTest.panel"].shrunk).toBe(4);
    expect(card?.families.hybrid.score).not.toBeNull();
    expect(withPanel.outForSeason.map((entry) => entry.athleteId)).toEqual(["1001"]);
    expect(withPanel.cards.some((entry) => entry.athleteId === "1001")).toBe(false);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(rankPlayers({ dataset: syntheticDataset(), criteria }))).toBe(JSON.stringify(result));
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
