import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ELO_AVERAGE, ELO_PER_POINT, eloRounded, meanPairSd, relativeSds, toElo } from "@/lib/elo/scale";
import { formatElo, formatEloChange, formatRatingInline } from "@/lib/view/rating-format";

/** The published state of 2026-12-21, cut to the fields the ratings page reads. */
const state = JSON.parse(readFileSync(new URL("./fixtures/ratings-state-2026-12-21.json", import.meta.url), "utf8")) as {
  teamOrder: string[];
  ratings: { mean: number[]; cov: number[] };
  forecast: { teams: Array<{ teamId: string; rating: number }> };
};

/** Three teams and the home-court state, row-major. */
const COV = [
  4, 1, 2, 0.5, //
  1, 5, 1, 0.25,
  2, 1, 6, 0.75,
  0.5, 0.25, 0.75, 9,
];

describe("the Elo scale", () => {
  it("puts an average team at 1500 and a point per game at 22", () => {
    expect(ELO_AVERAGE).toBe(1500);
    expect(ELO_PER_POINT).toBe(22);
    expect(toElo(0)).toBe(1500);
    expect(toElo(7.5)).toBe(1665);
    expect(toElo(-9.441)).toBeCloseTo(1292.298, 9);
    expect(eloRounded(-9.441)).toBe(1292);
  });

  it("rejects a value that is not a number", () => {
    for (const bad of [NaN, Infinity, -Infinity]) expect(() => toElo(bad)).toThrow(/Not a rating/);
  });

  it("averages 1500 over the league", () => {
    const elos = state.forecast.teams.map((team) => toElo(team.rating));
    expect(elos).toHaveLength(30);
    expect(elos.reduce((sum, elo) => sum + elo, 0) / 30).toBeCloseTo(1500, 1);
  });
});

describe("the likely range", () => {
  it("is the SD against the league average, over the team block only", () => {
    // Row means 7/3, 7/3, 3; grand mean 23/9.
    const expected = [4 - 14 / 3 + 23 / 9, 5 - 14 / 3 + 23 / 9, 6 - 6 + 23 / 9].map(Math.sqrt);
    const sds = relativeSds(COV, 4, 3)!;
    expect(sds).toHaveLength(3);
    sds.forEach((sd, index) => expect(sd).toBeCloseTo(expected[index], 12));
  });

  it("ignores uncertainty every team shares", () => {
    const shared = COV.map((value, index) => (index % 4 < 3 && index < 12 ? value + 7 : value));
    relativeSds(shared, 4, 3)!.forEach((sd, index) => expect(sd).toBeCloseTo(relativeSds(COV, 4, 3)![index], 12));
    expect(meanPairSd(shared, 4, 3)).toBeCloseTo(meanPairSd(COV, 4, 3)!, 12);
  });

  it("averages the difference SD over every pair", () => {
    expect(meanPairSd(COV, 4, 3)).toBeCloseTo((Math.sqrt(7) + Math.sqrt(6) + Math.sqrt(9)) / 3, 12);
  });

  it("is null, never a wrong number, when the matrix is not usable", () => {
    const withHole = COV.map((value, index) => (index === 5 ? NaN : value));
    // An impossible correlation gives a negative variance.
    const impossible = COV.map((value, index) => (index === 1 || index === 4 ? 40 : value));
    for (const [cov, size] of [
      [COV.slice(1), 4],
      [[], 4],
      [withHole, 4],
      [impossible, 4],
    ] as const) {
      expect(relativeSds(cov, size, 3)).toBeNull();
      expect(meanPairSd(cov, size, 3)).toBeNull();
    }
    expect(relativeSds(COV, 4, 5)).toBeNull();
    expect(meanPairSd([4], 1, 1)).toBeNull();
  });

  it("is 42 to 45 on the published state of Dec 21, and 63 between two teams", () => {
    const { cov } = state.ratings;
    const bands = relativeSds(cov, state.teamOrder.length + 1, state.teamOrder.length)!.map((sd) => Math.round(ELO_PER_POINT * sd));
    expect(Math.min(...bands)).toBe(42);
    expect(Math.max(...bands)).toBe(45);
    expect(ELO_PER_POINT * meanPairSd(cov, 31, 30)!).toBeCloseTo(63.21, 2);
  });
});

describe("rating format", () => {
  it("prints the Elo-scale number, then points per game", () => {
    expect(formatElo(7.486)).toBe("1665");
    expect(formatRatingInline(7.486)).toBe("1665 (+7.5)");
    expect(formatRatingInline(-9.559)).toBe("1290 (−9.6)");
    expect(formatRatingInline(0)).toBe("1500 (0.0)");
  });

  it("signs a change with a true minus, and prints no sign on zero", () => {
    expect(formatEloChange(12)).toBe("+12");
    expect(formatEloChange(-8)).toBe("−8");
    expect(formatEloChange(0)).toBe("0");
    expect(formatEloChange(-0.4)).toBe("0");
  });
});
