import { describe, expect, it } from "vitest";
import { bandPath, depth, lineDays, linePath, lineScale } from "@/lib/view/team-lines";

describe("a line chart's scale", () => {
  it("takes the smallest step that covers the values in few enough intervals", () => {
    expect(lineScale([1423, 1662], [50, 100, 200], { most: 5 })).toEqual({ low: 1400, high: 1700, ticks: [1400, 1500, 1600, 1700] });
    expect(lineScale([0.004, 0.03], [0.01, 0.02, 0.05], { most: 3, least: [0, 0.02], floor: 0, ceiling: 1 }).ticks).toEqual([0, 0.01, 0.02, 0.03]);
  });
  it("does not add a step for a value a hair over a whole one, and never comes out flat", () => {
    expect(lineScale([0, 0.15], [0.05], { most: 3 }).ticks).toEqual([0, 0.05, 0.1, 0.15]);
    expect(lineScale([41, 41], [1, 2], { most: 3 }).ticks).toEqual([41, 42]);
    expect(lineScale([0, 0], [0.01], { least: [0, 0.02] }).ticks).toEqual([0, 0.01, 0.02]);
  });
  it("stays between its floor and its ceiling, and uses the last step when none is enough", () => {
    expect(lineScale([0.4, 1], [0.25, 0.5], { most: 3, floor: 0, ceiling: 1 })).toMatchObject({ low: 0.25, high: 1 });
    expect(lineScale([0, 100], [10, 20], { most: 3 }).ticks).toHaveLength(6);
  });
  it("measures from the top and keeps a value inside", () => {
    const scale = { low: 0, high: 50, ticks: [] };
    expect([50, 25, 0, 80, -5].map((value) => depth(value, scale))).toEqual([0, 0.5, 1, 0, 1]);
  });
});

describe("a line over days", () => {
  const scale = { low: 0, high: 10, ticks: [0, 10] };
  it("spaces days by date and lifts over a hole in the data", () => {
    expect(linePath(["2026-12-01", "2026-12-02", "2026-12-05"], [0, 10, 5], scale)).toBe("M0 1000L250 0L1000 500");
    expect(linePath(["2026-12-01", "2026-12-02", "2026-12-10", "2026-12-11"], [0, 10, 5, 5], scale).match(/M/g)).toHaveLength(2);
  });
  it("closes the ground between two lines", () => {
    expect(bandPath(["2026-12-01", "2026-12-02"], [0, 0], [10, 5], scale)).toBe("M0 0L1000 500L1000 1000L0 1000Z");
    expect(bandPath(["2026-12-01"], [0], [10], scale)).toBe("");
  });
});

describe("the days under a line", () => {
  const range = (from: string, count: number) =>
    Array.from({ length: count }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
  it("names the ends, and a month between them where there is room", () => {
    expect(lineDays(range("2026-10-31", 52)).map((day) => day.text)).toEqual(["Oct 31", "Dec", "Dec 21"]);
    expect(lineDays(range("2026-10-20", 180)).map((day) => day.text)).toEqual(["Oct 20", "Dec", "Feb", "Apr 17"]);
  });
  it("prints a first day alone, and nothing for no days", () => {
    expect(lineDays(["2026-10-31"])).toEqual([{ text: "Oct 31", at: 0 }]);
    expect(lineDays([])).toEqual([]);
  });
});
