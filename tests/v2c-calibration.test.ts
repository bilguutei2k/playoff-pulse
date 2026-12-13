// Gate C4 of candidate `live-2026.27-v2c` (protocol A, docs/live/registration-v2c.md): properties of the
// calibrated scale, and the accuracy of the inverse normal CDF it rests on.

import { describe, expect, it } from "vitest";
import { calibratedProbability, inverseNormalCdf } from "@/lib/season/calibration";
import { clampProbability, normalCdf } from "@/lib/season/math";
import { V2C_K } from "@/lib/season/params-v2c";

const grid = (step: number) => {
  const out: number[] = [];
  for (let p = step; p < 1 - step / 2; p += step) out.push(Number(p.toFixed(10)));
  return out;
};
const KS = [V2C_K, 0.5, 0.75, 0.9, 0.99, 1];

describe("inverseNormalCdf", () => {
  it("inverts the repository's normalCdf to 1e-12 on (0, 1)", () => {
    let worst = 0;
    for (let i = 1; i < 100_000; i += 1) {
      const p = i / 100_000;
      const z = inverseNormalCdf(p);
      const back = p > 0.5 ? 1 - normalCdf(-z) : normalCdf(z);
      worst = Math.max(worst, Math.abs(back - p));
    }
    expect(worst).toBeLessThan(1e-12);
  });

  it("matches published quantiles (AS241, Python statistics.NormalDist)", () => {
    expect(inverseNormalCdf(0.975)).toBeCloseTo(1.9599639845400534, 12);
    expect(inverseNormalCdf(0.9)).toBeCloseTo(1.2815515655446006, 12);
    expect(inverseNormalCdf(0.01)).toBeCloseTo(-2.3263478740408408, 12);
    expect(inverseNormalCdf(0.999)).toBeCloseTo(3.090232306167813, 12);
    expect(inverseNormalCdf(0.5)).toBe(0);
  });

  it("holds in the tails the clamp allows and refuses 0 and 1", () => {
    for (const p of [1e-6, 1e-4, 1 - 1e-4, 1 - 1e-6]) {
      const z = inverseNormalCdf(p);
      const back = p > 0.5 ? 1 - normalCdf(-z) : normalCdf(z);
      expect(Math.abs(back - p) / Math.min(p, 1 - p)).toBeLessThan(1e-9);
    }
    expect(() => inverseNormalCdf(0)).toThrow();
    expect(() => inverseNormalCdf(1)).toThrow();
  });
});

describe("calibratedProbability (gate C4)", () => {
  it("stays in (0, 1)", () => {
    for (const k of KS) {
      for (const p of [0, 1e-9, 1e-6, ...grid(0.001), 1 - 1e-6, 1 - 1e-9, 1]) {
        const pc = calibratedProbability(p, k);
        expect(pc).toBeGreaterThan(0);
        expect(pc).toBeLessThan(1);
      }
    }
  });

  it("is symmetric: p_c(1 - p) = 1 - p_c(p)", () => {
    for (const k of KS) for (const p of grid(0.0005)) expect(Math.abs(calibratedProbability(1 - p, k) - (1 - calibratedProbability(p, k)))).toBeLessThan(1e-12);
  });

  it("is monotone in p", () => {
    for (const k of KS) {
      let previous = -Infinity;
      for (const p of grid(0.0005)) {
        const pc = calibratedProbability(p, k);
        expect(pc).toBeGreaterThan(previous);
        previous = pc;
      }
    }
  });

  it("returns p when k = 1", () => {
    for (const p of [1e-6, ...grid(0.0005), 1 - 1e-6]) expect(Math.abs(calibratedProbability(p, 1) - clampProbability(p))).toBeLessThan(1e-12);
  });

  it("moves no forecast away from 50%: |p_c - 0.5| <= |p - 0.5|", () => {
    for (const k of KS) for (const p of [1e-6, ...grid(0.0005), 1 - 1e-6]) expect(Math.abs(calibratedProbability(p, k) - 0.5)).toBeLessThanOrEqual(Math.abs(p - 0.5) + 1e-15);
  });

  it("is exactly Phi(k * Phi^-1(p)) at the registered k", () => {
    expect(calibratedProbability(0.5, V2C_K)).toBe(0.5);
    expect(calibratedProbability(0.8, V2C_K)).toBeCloseTo(normalCdf(0.85 * 0.8416212335729143), 12);
  });

  it("refuses k outside (0, 1] and non-numbers", () => {
    expect(() => calibratedProbability(0.6, 0)).toThrow();
    expect(() => calibratedProbability(0.6, 1.01)).toThrow();
    expect(() => calibratedProbability(Number.NaN, 0.85)).toThrow();
  });
});
