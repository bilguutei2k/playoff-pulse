// The 548 rating in print, on the Elo scale. Display only; the conversion is
// src/lib/elo/scale.ts, and formatRating (odds.ts) prints the same rating in points per game.
// Tests: tests/elo-scale.test.ts.

import { eloRounded } from "@/lib/elo/scale";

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
