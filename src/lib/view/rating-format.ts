// The 548 rating in print: the Elo-scale number first, then the same rating in points per
// game, as in "1665 (+7.5)". Display only; the conversion is src/lib/elo/scale.ts, and
// formatRating (odds.ts) stays the points formatter. Tests: tests/elo-scale.test.ts.

import { eloRounded } from "@/lib/elo/scale";
import { formatRating } from "@/lib/view/odds";

/** "1665", from a rating in points per game. */
export function formatElo(points: number): string {
  return String(eloRounded(points));
}

/** "+12", "−8" or "0": a whole change on the Elo scale. */
export function formatEloChange(delta: number): string {
  const whole = Math.round(delta);
  if (whole === 0) return "0";
  return `${whole > 0 ? "+" : "−"}${Math.abs(whole)}`;
}

/** "1665 (+7.5)", from a rating in points per game. */
export function formatRatingInline(points: number): string {
  return `${formatElo(points)} (${formatRating(points)})`;
}
