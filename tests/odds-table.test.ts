import { describe, expect, it } from "vitest";
import { seedGroups, winsAxis, winsPlace } from "@/lib/view/odds-table";

describe("the wins axis", () => {
  it("is the drawn one for a usual season", () => {
    expect(winsAxis([{ projectedWinsP10: 13, projectedWinsP90: 64 }])).toEqual({ from: 8, to: 70, ticks: [20, 40, 60] });
    expect(winsAxis([])).toEqual({ from: 8, to: 70, ticks: [20, 40, 60] });
  });

  it("widens for a team outside it, and never below zero", () => {
    expect(winsAxis([{ projectedWinsP10: 5, projectedWinsP90: 73 }])).toMatchObject({ from: 4, to: 74 });
    expect(winsAxis([{ projectedWinsP10: 0, projectedWinsP90: 20 }])).toMatchObject({ from: 0, to: 70 });
  });

  it("places wins in percent, held inside", () => {
    const axis = winsAxis([]);
    expect(winsPlace(8, axis)).toBe(0);
    expect(winsPlace(39, axis)).toBe(50);
    expect(winsPlace(70, axis)).toBe(100);
    expect(winsPlace(82, axis)).toBe(100);
    expect(winsPlace(2, axis)).toBe(0);
  });
});

describe("the three ends of a season", () => {
  const seeds = (from: number, values: number[]) => Array.from({ length: 15 }, (_, i) => values[i - from] ?? 0);

  it("adds up the seeds from eleventh down", () => {
    expect(seedGroups({ topSix: 0.1, playIn: 0.5, seeds: seeds(10, [0.2, 0.1, 0.06, 0.03, 0.01]) })).toEqual([0.1, 0.5, 0.4]);
  });

  it("is a clean 0 or 1 at the ends", () => {
    expect(seedGroups({ topSix: 1, playIn: 0, seeds: seeds(0, [1]) })).toEqual([1, 0, 0]);
    expect(seedGroups({ topSix: 0, playIn: 0, seeds: seeds(10, [0.1, 0.2, 0.3, 0.3, 0.1]) })).toEqual([0, 0, 1]);
  });
});
