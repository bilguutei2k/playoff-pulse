import { describe, expect, it } from "vitest";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { AREA_BANDS, areaChart, areaSummary } from "@/lib/view/charts/area";
import { moveBar, moveScale, moveText, seedBars, sparkPath, sparkSpan } from "@/lib/view/charts/bars";
import { dayRuns, dayShares, dayTicks, formatWeekdayLong } from "@/lib/view/charts/days";
import { bands, noEdge, pageEdge, spanOf } from "@/lib/view/charts/place";
import { ribbonChart } from "@/lib/view/charts/ribbon";
import type { ChartSeries } from "@/lib/view/odds-chart";

const days = (from: string, count: number, skip: number[] = []) =>
  Array.from({ length: count }, (_, i) => i)
    .filter((i) => !skip.includes(i))
    .map((i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
const teamIds = SEASON_TEAMS.map((team) => team.id);
/** Title odds that add up to 1 on every date, the first teams ahead. */
const race = (dates: string[]): ChartSeries => ({
  dates,
  teamIds,
  values: dates.map((_, day) => {
    const raw = teamIds.map((_, i) => Math.exp(-i / 4) * (1.2 + Math.sin(day / 5 + i)));
    const sum = raw.reduce((a, b) => a + b, 0);
    return raw.map((value) => value / sum);
  }),
});

describe("days on an axis", () => {
  it("places dates by the calendar and leaves a gap only for a long wait", () => {
    expect(dayShares(["2026-11-01", "2026-11-02", "2026-11-05"])).toEqual([0, 0.25, 1]);
    expect(dayShares(["2026-11-01"])).toEqual([0]);
    expect(dayRuns(["2026-11-01", "2026-11-02", "2026-11-05", "2026-11-09"])).toEqual([[0, 2], [3, 3]]);
    // Across the end of daylight time a day is still one day.
    expect(dayShares(["2026-10-31", "2026-11-01", "2026-11-02"])).toEqual([0, 0.5, 1]);
    expect(formatWeekdayLong("2026-12-20")).toBe("Sunday");
  });

  it("names the first and last day and what fits between", () => {
    const [phone, wide] = bands([0, 640], 280, 1312);
    const options = { spotOf: (share: number, width: number, align: "left" | "center" | "right") => ({ pct: share * 100, px: 0, width, align }), edge: noEdge };
    const dates = days("2026-10-31", 53);
    expect(dayTicks(dates, wide, options).map((tick) => tick.text)).toEqual(["Oct 31", "Nov 15", "Dec 1", "Dec 15", "Dec 22"]);
    const few = dayTicks(dates, phone, options);
    few.slice(1).forEach((tick, i) => {
      for (const width of phone.widths) expect(spanOf(tick.spot, width, 0)[0] - spanOf(few[i].spot, width, 0)[1]).toBeGreaterThanOrEqual(24);
    });
    expect(dayTicks(["2026-11-01"], wide, options)).toHaveLength(1);
    expect(dayTicks([], wide, options)).toEqual([]);
  });
});

describe("the ribbon", () => {
  const series = race(days("2026-10-31", 40));

  it("stacks to 100 percent every day, leaders by today's odds, everyone else last", () => {
    for (const place of ["column", "page"] as const) {
      const chart = ribbonChart(series, { place });
      if (!chart) throw new Error("no chart");
      expect(chart.bands).toHaveLength(9);
      expect(chart.others).toBe(22);
      expect(chart.bands.at(-1)).toMatchObject({ teamId: null, name: "22 others" });
      series.dates.forEach((_, day) => expect(chart.bands.reduce((sum, band) => sum + band.values[day], 0)).toBeCloseTo(1, 10));
      const today = chart.bands.slice(0, 8).map((band) => band.values.at(-1) as number);
      expect([...today].sort((a, b) => b - a)).toEqual(today);
    }
  });

  it("gives every end label its own row, in the bands' order, inside the chart", () => {
    // One team far ahead crushes the other bands into the last few pixels.
    const steep: ChartSeries = { ...series, values: series.dates.map(() => teamIds.map((_, i) => (i === 0 ? 0.92 : 0.08 / 29))) };
    for (const data of [series, steep, race(["2026-11-01"])]) {
      for (const place of ["column", "page"] as const) {
        for (const layer of ribbonChart(data, { place, least: 0 })?.layers ?? []) {
          layer.ends.slice(1).forEach(({ to }, i) => expect(to - layer.ends[i].to).toBeGreaterThanOrEqual(29.9));
          expect(layer.ends[0].to).toBeGreaterThanOrEqual(13);
          expect(layer.ends[layer.ends.length - 1].to).toBeLessThanOrEqual(layer.height - 13);
        }
      }
    }
  });

  it("leaves out teams without a chance and says nothing without a date", () => {
    const two: ChartSeries = { ...series, values: series.dates.map(() => teamIds.map((_, i) => (i < 2 ? 0.5 : 0))) };
    expect(ribbonChart(two)?.bands.map((band) => band.teamId)).toEqual([teamIds[0], teamIds[1], null]);
    expect(ribbonChart({ ...series, dates: [], values: [] })).toBeNull();
  });

  it("does not draw across a week without data", () => {
    const gap = days("2026-10-31", 40, [10, 11, 12, 13, 14, 15, 16]);
    expect(ribbonChart(race(gap))?.bands[0].path.match(/M/g)).toHaveLength(2);
    expect(ribbonChart(series)?.bands[0].path.match(/M/g)).toHaveLength(1);
  });
});

describe("one chance over time", () => {
  const dates = days("2026-10-31", 53);
  const shapes: Record<string, number[]> = {
    wave: dates.map((_, i) => 0.5 + 0.3 * Math.sin(i / 8)),
    favorite: dates.map((_, i) => 0.97 - 0.06 * Math.abs(Math.sin(i / 6))),
    hopeless: dates.map((_, i) => 0.004 + 0.1 * Math.max(0, Math.sin(i / 7))),
    falling: dates.map((_, i) => 0.95 - i / 60),
  };

  it("keeps its words off the edge of the color, the 50% line and each other", () => {
    const wrong: string[] = [];
    for (const [shape, values] of Object.entries(shapes)) {
      const chart = areaChart(dates.map((date, i) => ({ date, value: values[i] })), "#ffffff");
      for (const layer of chart?.layers ?? []) {
        for (const width of [320, 390, 768, 1024, 1100, 1440, 1920, 2560].filter((w) => w >= layer.band.from && (layer.band.below === null || w < layer.band.below))) {
          const inner = width - 2 * pageEdge(width);
          for (const word of layer.words) {
            const [x0, x1] = spanOf(word.spot, inner, 0);
            if (x0 < 0 || x1 > inner) wrong.push(`${shape} ${width} ${word.value} leaves the column`);
            if (word.top < 0 || word.top + layer.line > layer.height) wrong.push(`${shape} ${width} ${word.value} leaves the chart`);
            if (word.top < layer.height / 2 && word.top + layer.line > layer.height / 2) wrong.push(`${shape} ${width} ${word.value} on the 50% line`);
            for (let x = x0; x <= x1; x += 3) {
              const place = (x / inner) * (values.length - 1);
              const i = Math.min(values.length - 2, Math.max(0, Math.floor(place)));
              const y = (1 - (values[i] + (values[i + 1] - values[i]) * (place - i))) * layer.height;
              if (word.ink === "#ffffff" ? y > word.top : y < word.top + layer.line) wrong.push(`${shape} ${width} ${word.value} on the edge`);
            }
          }
          if (layer.words.length === 2) {
            const [a, b] = layer.words.map((word) => ({ span: spanOf(word.spot, inner, 0), top: word.top }));
            if (a.span[0] < b.span[1] && b.span[0] < a.span[1] && Math.abs(a.top - b.top) < layer.line) wrong.push(`${shape} ${width}: the two words touch`);
          }
        }
      }
    }
    expect([...new Set(wrong)].slice(0, 5)).toEqual([]);
  });

  it("names the high and the low with the site's own words for a chance", () => {
    const chart = areaChart(dates.map((date, i) => ({ date, value: shapes.hopeless[i] })), "#ffffff");
    expect(chart?.layers.at(-1)?.words.map((word) => word.value)).toEqual(["10%", "<1%"]);
  });

  it("holds for one day, two days and a gap", () => {
    const one = areaChart([{ date: "2026-11-01", value: 0.4 }], "#ffffff");
    expect(one?.runs).toHaveLength(1);
    expect(one?.layers).toHaveLength(AREA_BANDS.length);
    expect(areaChart([], "#ffffff")).toBeNull();
    const gap = days("2026-10-31", 30, [10, 11, 12, 13, 14, 15]);
    expect(areaChart(gap.map((date) => ({ date, value: 0.4 })), "#ffffff")?.runs).toHaveLength(2);
    expect(areaSummary([{ date: "2026-11-01", value: 0.4 }, { date: "2026-11-02", value: 0.996 }], "Chance to make the playoffs")).toBe(
      "Chance to make the playoffs: from 40% on Nov 1 to >99% on Nov 2. Highest >99% on Nov 2, lowest 40% on Nov 1.",
    );
    expect(areaSummary([], "x")).toBe("");
  });
});

describe("small charts", () => {
  it("shares one scale and one middle line among all changes", () => {
    const changes = [0.07, 0.05, -0.11, 0];
    const scale = moveScale(changes);
    const bars = changes.map((change) => moveBar(change, scale));
    expect(bars[0].left).toBeCloseTo(scale.zero, 10);
    expect(bars[2].left + bars[2].width).toBeCloseTo(scale.zero, 10);
    expect(bars[0].width / bars[1].width).toBeCloseTo(7 / 5, 10);
    expect(Math.min(...bars.map((bar) => bar.left))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...bars.map((bar) => bar.left + bar.width))).toBeLessThanOrEqual(1);
    expect(moveBar(0.01, moveScale([0.01, -0.01])).width).toBeLessThan(0.15);
    expect(moveScale([])).toEqual({ zero: 0.5, per: 10 });
  });

  it("writes a change in whole points with a sign", () => {
    expect([0.07, -0.114, 0.004, 0.035, 0.034999999999999996].map(moveText)).toEqual(["+7", "−11", "0", "+4", "+4"]);
  });

  it("draws seeds on a scale that never flatters a flat team", () => {
    const flat = seedBars(Array.from({ length: 15 }, () => 1 / 15));
    expect(Math.max(...flat.map((bar) => bar.height))).toBeCloseTo(1 / 3, 10);
    const sure = seedBars([0.9, 0.08, 0.016, 0.004, ...Array.from({ length: 11 }, () => 0)]);
    expect(sure.slice(0, 4).map(({ seed, height, percent, top }) => [seed, Math.round(height * 100), percent, top])).toEqual([[1, 100, 90, true], [2, 9, 8, false], [3, 2, 2, false], [4, 0, 0, false]]);
  });

  it("draws rows of lines whose slopes compare", () => {
    const span = sparkSpan([[1500, 1520], [1400, 1410], []], 10);
    expect(span).toBe(20);
    expect(sparkPath([1500, 1520], [0, 1], span)).toBe("M0 100L100 0");
    expect(sparkPath([1400, 1410], [0, 1], span)).toBe("M0 75L100 25");
    expect(sparkPath([1500], [0], span)).toBe("M0 50L100 50");
    expect(sparkPath([], [], span)).toBe("");
  });
});
