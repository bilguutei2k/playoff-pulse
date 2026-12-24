// The sum behind one forecast, for any two teams: what /how-it-works adds up while a reader
// changes teams and turns steps off. It is `predictGame` itself, on the published ratings and
// parameters, with the points each team's injury list counts for its next game (the same ones that
// game's projection counts), so the page cannot drift from the model. Pure, and small enough for the browser: `howInputs` cuts the published
// state down to what the sum reads. Display only: never sealed, scored or stored.
// Tests: tests/how-sum.test.ts.

import type { TeamInjuryList } from "@/lib/season/projections";
import { predictGame } from "@/lib/season/ratings";
import { HCA_INDEX, STATE_SIZE, teamIndex } from "@/lib/season/teams";
import type { LiveState, ModelParams } from "@/lib/season/types";

export type HowInputs = {
  params: ModelParams;
  /** Points per game for each team in state order, then home court. */
  mean: number[];
  /** The ratings' covariance, row by row up to its diagonal, to four decimals. */
  cov: number[];
  /** Points each team gives up to absences in its next game, in state order. */
  out: number[];
  /** IDs of the teams that played the night before. */
  tired: string[];
};

/** Two teams and which steps count. Court off is a neutral floor. */
export type HowChoice = { awayId: string; homeId: string; court: boolean; rest: boolean; injuries: boolean };

export type HowStep = "ratings" | "court" | "rest" | "injuries";

export type HowSum = {
  /** Points for the home side, in the order they are added; together they are `expectedMargin`. */
  points: Record<HowStep, number>;
  expectedMargin: number;
  homeWinProbability: number;
  /** Standard deviation of the final margin: the game's own randomness and how unsure the ratings are. */
  spread: number;
};

/**
 * The published state cut down to what the sum reads. `tired` are the teams that played the night
 * before. `lists` are the published team injury lists; a team without a next game, or a state
 * published without lists, counts the season odds' current absences.
 */
export function howInputs(
  state: Pick<LiveState, "ratings" | "params" | "teamOrder" | "absencePoints">,
  tired: readonly string[],
  lists: ReadonlyArray<Pick<TeamInjuryList, "teamId" | "nextGame" | "absencePoints">> = [],
): HowInputs {
  const next = new Map(lists.filter((list) => list.nextGame !== null).map((list) => [list.teamId, list.absencePoints]));
  const { mean, cov } = state.ratings;
  const packed: number[] = [];
  for (let row = 0; row < STATE_SIZE; row += 1) {
    for (let column = 0; column <= row; column += 1) packed.push(Math.round(cov[row * STATE_SIZE + column] * 1e4) / 1e4);
  }
  return {
    params: state.params,
    mean: Array.from(mean),
    cov: packed,
    out: state.teamOrder.map((teamId) => next.get(teamId) ?? state.absencePoints[teamId] ?? 0),
    tired: [...tired],
  };
}

function unpack(packed: readonly number[]): Float64Array {
  const cov = new Float64Array(STATE_SIZE * STATE_SIZE);
  let at = 0;
  for (let row = 0; row < STATE_SIZE; row += 1) {
    for (let column = 0; column <= row; column += 1) {
      cov[row * STATE_SIZE + column] = cov[column * STATE_SIZE + row] = packed[at];
      at += 1;
    }
  }
  return cov;
}

/** A regular-season game between the two teams, step by step, as a seal adds it up. */
export function howSum(inputs: HowInputs, { awayId, homeId, court, rest, injuries }: HowChoice): HowSum {
  const { params, mean, out, tired } = inputs;
  const [away, home] = [teamIndex(awayId), teamIndex(homeId)];
  const played = (teamId: string) => rest && tired.includes(teamId);
  const absences = injuries ? out[away] - out[home] : 0;
  const { expectedMargin, homeWinProbability, ratingVariance } = predictGame(
    { mean, cov: unpack(inputs.cov) },
    { awayId, homeId, neutral: !court, playoff: false, awayOnBackToBack: played(awayId), homeOnBackToBack: played(homeId) },
    params,
    absences,
  );
  return {
    points: {
      ratings: mean[home] - mean[away],
      court: court ? mean[HCA_INDEX] : 0,
      rest: (played(awayId) ? params.b2b : 0) - (played(homeId) ? params.b2b : 0),
      injuries: absences,
    },
    expectedMargin,
    homeWinProbability,
    spread: Math.sqrt(params.sigma ** 2 + ratingVariance),
  };
}

/** Tenths of a point, rounded the way `toFixed(1)` prints them. */
const tenths = (value: number) => Math.round(Number(value.toFixed(1)) * 10);

/**
 * The steps as the page prints them, to a tenth of a point, so that a reader who adds them up
 * gets the printed margin. Injuries are the difference of the two printed figures beside them;
 * the ratings step takes what rounding leaves, as on a game's page (src/lib/view/margin.ts).
 */
export function shownPoints(sum: Pick<HowSum, "points" | "expectedMargin">, { out }: Pick<HowInputs, "out">, { awayId, homeId, injuries }: HowChoice): Record<HowStep, number> {
  const court = tenths(sum.points.court);
  const rest = tenths(sum.points.rest);
  const missing = injuries ? tenths(out[teamIndex(awayId)]) - tenths(out[teamIndex(homeId)]) : 0;
  const ratings = tenths(sum.expectedMargin) - court - rest - missing;
  return { ratings: ratings / 10, court: court / 10, rest: rest / 10, injuries: missing / 10 };
}
