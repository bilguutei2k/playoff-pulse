// How far a game's final margin spreads around the expected one, read back from a forecast's
// own two numbers. The pregame model is `chance = Phi(margin / spread)` (ratings.ts,
// predictGame), so the spread is the margin over the inverse normal of the chance. Display
// only: it draws the shape a stored forecast already implies and feeds nothing back.

import { inverseNormalCdf } from "@/lib/season/calibration";

/**
 * Used where the two numbers cannot say: a game even to the last digit, or a margin and a
 * chance that disagree. The published models' spread on the 2026-27 ledger ran from 10.5 to
 * 11.2 points, 10.9 in the middle (2,053 rows read 2026-12-23).
 */
export const TYPICAL_SPREAD = 10.9;
/** A spread outside this range is rounding noise near even, not a forecast's. */
const PLAUSIBLE = { min: 8, max: 16 };

/** The standard deviation of the home margin implied by an expected margin and a home chance. */
export function impliedSpread(expectedMargin: number, homeChance: number): number {
  if (!Number.isFinite(expectedMargin) || !(homeChance > 0 && homeChance < 1)) return TYPICAL_SPREAD;
  const z = inverseNormalCdf(homeChance);
  if (z === 0) return TYPICAL_SPREAD;
  const spread = expectedMargin / z;
  return spread >= PLAUSIBLE.min && spread <= PLAUSIBLE.max ? spread : TYPICAL_SPREAD;
}
