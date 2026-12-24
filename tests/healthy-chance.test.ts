import { describe, expect, it } from "vitest";
import { healthyHomeChance } from "@/lib/season/healthy-chance";
import { LIVE_PARAMS } from "@/lib/season/params";
import type { GameProjection } from "@/lib/season/projections";
import { createFilterState, predictGame } from "@/lib/season/ratings";
import { HCA_INDEX, teamIndex } from "@/lib/season/teams";
import type { LiveState } from "@/lib/season/types";

const HOME = "9";
const AWAY = "6";

const filter = createFilterState(LIVE_PARAMS);
filter.mean[HCA_INDEX] = 2.5;
filter.mean[teamIndex(HOME)] = 3;
filter.mean[teamIndex(AWAY)] = -1;
const state = { ratings: { mean: [...filter.mean], cov: [...filter.cov] }, params: LIVE_PARAMS } as unknown as Pick<LiveState, "ratings" | "params">;

/** A projection as the pipeline prices one: the ratings' margin, less the home side's absences, plus the visitors'. */
function priced(home: number, away: number, extra: Partial<GameProjection> = {}): GameProjection {
  const context = { homeId: HOME, awayId: AWAY, neutral: false, playoff: false, homeOnBackToBack: false, awayOnBackToBack: false, ...extra };
  const prediction = predictGame(filter, context, LIVE_PARAMS, away - home);
  return {
    gameId: "g",
    kind: "regular",
    ...context,
    absencePoints: { home, away },
    expectedMargin: Math.round(prediction.expectedMargin * 1e4) / 1e4,
    homeWinProbability: prediction.homeWinProbability,
  } as unknown as GameProjection;
}

describe("the chance with nobody missing", () => {
  it("is the projection itself when nobody is missing", () => {
    const game = priced(0, 0);
    expect(healthyHomeChance(game, state)).toBeCloseTo(game.homeWinProbability, 12);
  });
  it("is the same number whatever the two sides miss", () => {
    const whole = priced(0, 0).homeWinProbability;
    for (const [home, away] of [[8.7, 5.1], [0, 12.9], [12.9, 0], [3.3333, 3.3333]]) {
      expect(healthyHomeChance(priced(home, away), state)).toBeCloseTo(whole, 12);
    }
  });
  it("rises for the side that misses more", () => {
    const game = priced(6, 1);
    expect(healthyHomeChance(game, state)!).toBeGreaterThan(game.homeWinProbability);
    const other = priced(1, 6);
    expect(healthyHomeChance(other, state)!).toBeLessThan(other.homeWinProbability);
  });
  it("keeps the projection's own rest and floor", () => {
    // Home court is really in these ratings, or the neutral case below would prove nothing.
    expect(priced(0, 0).expectedMargin).toBeCloseTo(priced(0, 0, { neutral: true }).expectedMargin + 2.5, 3);
    for (const extra of [{ homeOnBackToBack: true }, { awayOnBackToBack: true }, { neutral: true }]) {
      const game = priced(4, 2, extra);
      expect(healthyHomeChance(game, state)).toBeCloseTo(priced(0, 0, extra).homeWinProbability, 12);
    }
  });
  it("is null when the state's ratings are not the ones the projection used", () => {
    const game = priced(4, 2);
    const moved = { ...state, ratings: { ...state.ratings, mean: state.ratings.mean.map((value, index) => (index === teamIndex(HOME) ? value + 0.01 : value)) } };
    expect(healthyHomeChance(game, moved)).toBeNull();
  });
});
