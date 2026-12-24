// What a projection would say with nobody missing on either side: the same published ratings,
// home court and rest, priced by the same formula (`predictGame`) without the injury term.
// Display only: it shows what the term is worth in chance, it is never sealed or scored, and
// nothing in the model reads it.

import type { GameProjection } from "@/lib/season/projections";
import { predictGame } from "@/lib/season/ratings";
import type { GameContext, LiveState } from "@/lib/season/types";

/** How far the two margins may differ, in points: the file prints four decimals. */
const TOLERANCE = 0.001;

/** The game as the projection priced it: home court and rest are its own, not worked out again. */
function contextOf(projection: GameProjection): GameContext {
  return {
    homeId: projection.homeId,
    awayId: projection.awayId,
    neutral: projection.neutral,
    playoff: projection.kind === "playoff",
    homeOnBackToBack: projection.homeOnBackToBack,
    awayOnBackToBack: projection.awayOnBackToBack,
  };
}

/**
 * The home side's chance from the projection's own margin with its absence term taken out.
 * Null when the state's ratings are not the ones the projection was priced on, so the two
 * numbers can never come from different ratings.
 */
export function healthyHomeChance(
  projection: GameProjection,
  state: Pick<LiveState, "ratings" | "params">,
): number | null {
  const healthy = predictGame(state.ratings, contextOf(projection), state.params);
  const { home, away } = projection.absencePoints;
  // A projection's margin is the healthy one less what the home side misses, plus what the visitors do.
  if (Math.abs(healthy.expectedMargin - (projection.expectedMargin + home - away)) > TOLERANCE) return null;
  return healthy.homeWinProbability;
}
