// Evidence weighting of criteria v1: recency × minutes weights, the age curve, shrinkage
// toward the reference pool, pool statistics and the availability factor. Pure.

import type { AgeBand, Criteria } from "@/lib/rankings/criteria";
import type { Absence, Phase } from "@/lib/rankings/types";
import { cappedMissed } from "@/lib/rankings/inhouse";

/** A season's recency factor; 0 for a season outside the window. */
export function recencyFactor(recency: Readonly<Record<string, number>>, season: number): number {
  return recency[String(season)] ?? 0;
}

/** Weight of a season phase's evidence: recency × minutes, a playoff minute counted `playoffFactor` times. */
export function evidenceWeight(input: {
  recency: Readonly<Record<string, number>>;
  season: number;
  phase: Phase;
  minutes: number;
  playoffFactor: number;
}): number {
  return recencyFactor(input.recency, input.season) * input.minutes * (input.phase === "playoff" ? input.playoffFactor : 1);
}

/** His whole-year age on `ageDate` (MM-DD) of the season's ending year; null with no birth date. */
export function ageInSeason(birthDate: string | null | undefined, season: number, ageDate: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}/.test(birthDate) || !/^\d{2}-\d{2}$/.test(ageDate)) return null;
  const [year, month, day] = birthDate.slice(0, 10).split("-").map(Number);
  const [refMonth, refDay] = ageDate.split("-").map(Number);
  let age = season - year;
  if (refMonth < month || (refMonth === month && refDay < day)) age -= 1;
  return age;
}

/** The curve's adjustment per season of gap for a player of `age`. */
export function ageBandAdjustment(age: number, bands: readonly AgeBand[]): number {
  for (const band of bands) if (band.maxAge === null || age <= band.maxAge) return band.adjustment;
  return 0;
}

/**
 * A value from an older season moved to today's age: value + gap × strength × the
 * adjustment for his age in that older season (criteria v1: "adding, per season of gap,
 * the adjustment for the player's age in that older season"). Gap 0 or an unknown age
 * leaves the value unchanged.
 */
export function ageAdjusted(value: number, age: number | null, gap: number, curve: { strength: number; bands: readonly AgeBand[] }): number {
  if (age === null || gap <= 0) return value;
  return value + gap * curve.strength * ageBandAdjustment(age, curve.bands);
}

export type Weighted = { value: number; weight: number };

/** Weighted mean of entries with positive weight; null when none has weight. */
export function weightedMean(entries: ReadonlyArray<Weighted>): Weighted | null {
  let sum = 0;
  let weight = 0;
  for (const entry of entries) {
    if (!(entry.weight > 0) || !Number.isFinite(entry.value)) continue;
    sum += entry.value * entry.weight;
    weight += entry.weight;
  }
  return weight > 0 ? { value: sum / weight, weight } : null;
}

/** shrunk = mean + (value − mean) × W / (W + k). */
export function shrink(value: number, weight: number, mean: number, k: number): number {
  return mean + ((value - mean) * weight) / (weight + k);
}

export type PoolStats = { n: number; mean: number; sd: number };

/** Mean and population SD of the values. */
export function poolStats(values: readonly number[]): PoolStats {
  const n = values.length;
  if (n === 0) return { n: 0, mean: 0, sd: 0 };
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
  return { n, mean, sd: Math.sqrt(variance) };
}

export const zScore = (value: number, stats: PoolStats): number => (stats.sd > 0 ? (value - stats.mean) / stats.sd : 0);

/** A bounded direct score: value / scale, clipped to [−cap, cap]. */
export const boundedScore = (value: number, scale: number, cap: number): number => Math.max(-cap, Math.min(cap, value / scale));

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

export type AvailabilitySeason = { season: number; gamesPlayed: number; absences: readonly Absence[]; teamGames: number };

export type AvailabilityResult = {
  /** Recency-weighted share of team games played, absences capped; null with no team games. */
  share: number | null;
  /** Per season: played, capped missed, uncapped missed. */
  seasons: Array<{ season: number; played: number; missedCapped: number; missed: number }>;
};

/**
 * A = Σ r_s played_s / Σ r_s (played_s + capped missed_s), where each continuous absence
 * counts as at most `cap` missed games and r_s is the season's availability weight.
 */
export function availabilityShare(seasons: readonly AvailabilitySeason[], weights: Readonly<Record<string, number>>, cap: number): AvailabilityResult {
  let numerator = 0;
  let denominator = 0;
  const rows: AvailabilityResult["seasons"] = [];
  for (const season of seasons) {
    const r = weights[String(season.season)] ?? 0;
    const missedCapped = cappedMissed(season.absences, cap);
    const missed = season.absences.reduce((sum, run) => sum + run.games, 0);
    rows.push({ season: season.season, played: season.gamesPlayed, missedCapped, missed });
    numerator += r * season.gamesPlayed;
    denominator += r * (season.gamesPlayed + missedCapped);
  }
  return { share: denominator > 0 ? numerator / denominator : null, seasons: rows };
}

/** The factor on the part of the score above the base: (base + slope × A) × (outLong ? outLongFactor : 1). */
export function availabilityFactor(share: number | null, outLong: boolean, params: Criteria["availability"]): number {
  const a = share ?? 1;
  return (params.base + params.slope * a) * (outLong ? params.outLongFactor : 1);
}

/** Weighted least squares line y = a + b x. */
export function fitLine(points: ReadonlyArray<{ x: number; y: number; weight: number }>): { a: number; b: number } {
  const total = points.reduce((sum, point) => sum + point.weight, 0);
  const mx = points.reduce((sum, point) => sum + point.weight * point.x, 0) / total;
  const my = points.reduce((sum, point) => sum + point.weight * point.y, 0) / total;
  const sxy = points.reduce((sum, point) => sum + point.weight * (point.x - mx) * (point.y - my), 0);
  const sxx = points.reduce((sum, point) => sum + point.weight * (point.x - mx) ** 2, 0);
  const b = sxy / sxx;
  return { a: my - b * mx, b };
}
