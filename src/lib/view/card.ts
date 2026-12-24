// A game's two whole percents. Formatting only: every probability comes from a seal, a
// provisional number, a projection or the in-game estimate already computed upstream.

export type Tone = "good" | "warn" | "bad" | "quiet";

/** Whole percents for the two sides that always add to 100. */
export function splitPercents(homeProbability: number): { home: number; away: number } {
  const home = Math.min(99, Math.max(1, Math.round(homeProbability * 100)));
  return { home, away: 100 - home };
}

/**
 * The side a chance favors, and its whole percent. Null only at exactly one half: a chance of 50.3%
 * prints as 50% and still names its side, because the record counts it as that side's.
 */
export function favoriteIn(homeProbability: number): { side: "home" | "away"; percent: number } | null {
  if (homeProbability === 0.5) return null;
  const side = homeProbability > 0.5 ? "home" : "away";
  return { side, percent: splitPercents(homeProbability)[side] };
}
