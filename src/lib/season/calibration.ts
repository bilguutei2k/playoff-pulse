// The calibrated probability scale of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md):
// p_c = Phi(k * Phi^-1(p)) for a sealed v2 home win probability p. On the probit scale this is v2's
// predictive spread divided by k; v2's expected margin, ratings and injury adjustment are untouched.
// Pure: no clock, files or network.

import { clampProbability, normalCdf } from "@/lib/season/math";

const SQRT_2PI = Math.sqrt(2 * Math.PI);

// Acklam's rational approximation (relative error below 1.15e-9) ...
const A = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
const B = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
const C = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
const D = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
const P_LOW = 0.02425;

/**
 * The inverse of the repository's `normalCdf`: Acklam's approximation refined by one Halley step
 * against `normalCdf` itself, so `normalCdf(inverseNormalCdf(p))` returns p to about 1e-15 relative
 * (tests/v2c-calibration.test.ts). Throws outside (0, 1).
 */
export function inverseNormalCdf(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error(`inverseNormalCdf: ${p} is outside (0, 1).`);
  let x: number;
  if (p < P_LOW) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((D[0] * q + D[1]) * q + D[2]) * q + D[3]) * q + 1);
  } else if (p <= 1 - P_LOW) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) * q) / (((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((D[0] * q + D[1]) * q + D[2]) * q + D[3]) * q + 1);
  }
  // ... and one Halley step; above 0.5 the error is taken in the upper tail to avoid cancellation.
  const error = p > 0.5 ? (1 - p) - normalCdf(-x) : normalCdf(x) - p;
  const u = error * SQRT_2PI * Math.exp(0.5 * x * x);
  return x - u / (1 + 0.5 * x * u);
}

/**
 * v2c's home win probability from a sealed v2 one: `Phi(k * Phi^-1(p))`, with p and the result
 * bounded as `clampProbability` bounds them. `k` must be in (0, 1].
 */
export function calibratedProbability(p: number, k: number): number {
  if (!(k > 0 && k <= 1)) throw new Error(`calibratedProbability: k = ${k} is outside (0, 1].`);
  if (!Number.isFinite(p)) throw new Error(`calibratedProbability: p = ${p} is not a number.`);
  return clampProbability(normalCdf(k * inverseNormalCdf(clampProbability(p))));
}
