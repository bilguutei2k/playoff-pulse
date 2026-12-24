// The sum on /how-it-works must be the model's: the same numbers as `predictGame` on the
// published state, and as the projections the job published from that state.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { howInputs, howSum, shownPoints, type HowChoice, type HowInputs } from "@/lib/season/how-sum";
import { predictGame } from "@/lib/season/ratings";
import { teamIndex } from "@/lib/season/teams";
import type { LiveState } from "@/lib/season/types";

type Projection = {
  gameId: string;
  tipUtc: string;
  awayId: string;
  homeId: string;
  neutral: boolean;
  expectedMargin: number;
  homeWinProbability: number;
  awayOnBackToBack: boolean;
  homeOnBackToBack: boolean;
  basis: "report" | "current-absences";
  absencePoints: { home: number; away: number };
};
const state = JSON.parse(readFileSync(new URL("./fixtures/how-sum-2026-12-21.json", import.meta.url), "utf8")) as Pick<
  LiveState,
  "ratings" | "params" | "teamOrder" | "absencePoints"
> & { projections: Projection[] };

const ALL = { court: true, rest: true, injuries: true };
const [TOR, MEM] = ["28", "29"];

/** The inputs for one real game: who played the night before, and the absences its projection counted. */
function inputsFor(game: Projection): HowInputs {
  const tired = [game.awayOnBackToBack && game.awayId, game.homeOnBackToBack && game.homeId].filter((id): id is string => id !== false);
  const inputs = howInputs(state, tired);
  inputs.out[teamIndex(game.awayId)] = game.absencePoints.away;
  inputs.out[teamIndex(game.homeId)] = game.absencePoints.home;
  return inputs;
}

describe("the sum against the published projections", () => {
  it("gives every projected game its margin and chance", () => {
    expect(state.projections).toHaveLength(44);
    for (const game of state.projections) {
      const sum = howSum(inputsFor(game), { ...ALL, awayId: game.awayId, homeId: game.homeId, court: !game.neutral });
      // The file has the margin to four decimals and the chance to six; the page's ratings covariance has four.
      expect(sum.expectedMargin, game.gameId).toBeCloseTo(game.expectedMargin, 3);
      expect(sum.homeWinProbability, game.gameId).toBeCloseTo(game.homeWinProbability, 4);
    }
  });

  it("counts the absences the job counted, when the next game goes by current absences", () => {
    const seen = new Set<string>();
    let compared = 0;
    for (const game of [...state.projections].sort((a, b) => a.tipUtc.localeCompare(b.tipUtc))) {
      for (const side of ["away", "home"] as const) {
        const teamId = game[`${side}Id`];
        if (!seen.has(teamId) && game.basis === "current-absences") {
          expect(game.absencePoints[side], `${game.gameId} ${side}`).toBeCloseTo(howInputs(state, []).out[teamIndex(teamId)], 3);
          compared += 1;
        }
        seen.add(teamId);
      }
    }
    expect(compared).toBe(22);
  });
});

describe("whose absences it counts", () => {
  const nextGame = { gameId: "1", etDate: "2026-12-22", tipUtc: "2026-12-23T00:00:00Z", opponentId: MEM, home: false };

  it("takes each team's injury list for its next game, so a coming game reads as its projection does", () => {
    const { out } = howInputs(state, [], [{ teamId: TOR, nextGame, absencePoints: 7.7 }]);
    expect(out[teamIndex(TOR)]).toBe(7.7);
    expect(out[teamIndex(MEM)]).toBe(state.absencePoints[MEM]);
  });

  it("counts the season odds' current absences for a team with no next game", () => {
    const { out } = howInputs(state, [], [{ teamId: TOR, nextGame: null, absencePoints: 0 }]);
    expect(out[teamIndex(TOR)]).toBe(state.absencePoints[TOR]);
  });
});

describe("the sum step by step", () => {
  const inputs = howInputs(state, [TOR]);
  const choice: HowChoice = { ...ALL, awayId: TOR, homeId: MEM };

  it("is predictGame on the state itself, to the fourth decimal", () => {
    const { mean, cov } = state.ratings;
    const absences = state.absencePoints[TOR] - state.absencePoints[MEM];
    const full = predictGame(
      { mean: Float64Array.from(mean), cov: Float64Array.from(cov) },
      { awayId: TOR, homeId: MEM, neutral: false, playoff: false, awayOnBackToBack: true, homeOnBackToBack: false },
      state.params,
      absences,
    );
    const sum = howSum(inputs, choice);
    expect(sum.expectedMargin).toBeCloseTo(full.expectedMargin, 9);
    expect(sum.homeWinProbability).toBeCloseTo(full.homeWinProbability, 4);
    expect(sum.spread).toBeCloseTo(Math.sqrt(state.params.sigma ** 2 + full.ratingVariance), 4);
  });

  it("adds up: the steps together are the expected margin, whatever is off", () => {
    for (const court of [true, false]) {
      for (const rest of [true, false]) {
        for (const injuries of [true, false]) {
          const { points, expectedMargin } = howSum(inputs, { ...choice, court, rest, injuries });
          expect(points.ratings + points.court + points.rest + points.injuries).toBeCloseTo(expectedMargin, 9);
          if (!court) expect(points.court).toBe(0);
          if (!rest) expect(points.rest).toBe(0);
          if (!injuries) expect(points.injuries).toBe(0);
        }
      }
    }
  });

  it("prints steps that add up to the printed margin, for every pair and switch", () => {
    let furthest = 0;
    for (const awayId of state.teamOrder) {
      for (const homeId of state.teamOrder) {
        if (awayId === homeId) continue;
        for (const off of [{}, { court: false }, { rest: false }, { injuries: false }]) {
          const picked = { awayId, homeId, ...ALL, ...off };
          const sum = howSum(inputs, picked);
          const shown = shownPoints(sum, inputs, picked);
          const added = shown.ratings + shown.court + shown.rest + shown.injuries;
          expect(added.toFixed(1).replace("-0.0", "0.0")).toBe(sum.expectedMargin.toFixed(1).replace("-0.0", "0.0"));
          const [away, home] = [awayId, homeId].map((id) => Number(inputs.out[teamIndex(id)].toFixed(1)));
          expect(shown.injuries).toBeCloseTo(picked.injuries ? away - home : 0, 9);
          furthest = Math.max(furthest, Math.abs(shown.ratings - sum.points.ratings));
        }
      }
    }
    // What rounding leaves is on the ratings step, and it stays under a quarter of a point.
    expect(furthest).toBeLessThan(0.25);
  });

  it("charges the tired side, and nobody when both are tired", () => {
    expect(howSum(inputs, choice).points.rest).toBe(state.params.b2b);
    expect(howSum(howInputs(state, [MEM]), choice).points.rest).toBe(-state.params.b2b);
    expect(howSum(howInputs(state, [TOR, MEM]), choice).points.rest).toBe(0);
    expect(howSum(howInputs(state, []), choice).points.rest).toBe(0);
  });

  it("mirrors on a neutral floor when the sides are swapped", () => {
    const one = howSum(inputs, { ...choice, court: false });
    const other = howSum(inputs, { ...choice, court: false, awayId: MEM, homeId: TOR });
    expect(other.expectedMargin).toBeCloseTo(-one.expectedMargin, 9);
    expect(other.homeWinProbability).toBeCloseTo(1 - one.homeWinProbability, 6);
  });

  it("counts a team without a published absence as whole", () => {
    expect(howInputs({ ...state, absencePoints: {} }, []).out).toEqual(state.teamOrder.map(() => 0));
  });

  it("stays small: what a page sends to the browser", () => {
    expect(JSON.stringify(inputs).length).toBeLessThan(6_000);
  });
});
