import { describe, expect, it } from "vitest";
import { normalCdf } from "@/lib/season/math";
import { impliedSpread, TYPICAL_SPREAD } from "@/lib/season/spread";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { BELL, bellHeight, bellTransform, byText, hillChart, hillReach, hillSteps, hillSummary, type HillInput } from "@/lib/view/charts/hill";
import { overlap, pageEdge, spanOf, type Band, type Box, type Spot } from "@/lib/view/charts/place";
import { chartPair } from "@/lib/view/charts/team";
import { whyChart, whyInput, whyLines, type WhyInput, type WhyStep } from "@/lib/view/charts/why";
import type { DayGame } from "@/lib/view/day";
import type { GameDetail } from "@/lib/view/game";
import type { MarginBreakdown } from "@/lib/view/margin";

const pair = chartPair("22", "16"); // Trail Blazers at Timberwolves, the two longest names.
const at = <T extends { band: Band }>(layers: T[], width: number) =>
  layers.find(({ band }) => width >= band.from && (band.below === null || width < band.below)) as T;

describe("the spread a forecast implies", () => {
  it("gives back the model's own spread", () => {
    for (const [margin, sigma] of [[4.5, 10.9], [-12, 11.2], [20.5, 10.6], [0.3, 10.9]]) {
      expect(impliedSpread(margin, normalCdf(margin / sigma))).toBeCloseTo(sigma, 3);
    }
  });

  it("falls back near even, and when the two numbers disagree or are missing", () => {
    expect(impliedSpread(0, 0.5)).toBe(TYPICAL_SPREAD);
    expect(impliedSpread(0.05, 0.5)).toBe(TYPICAL_SPREAD);
    expect(impliedSpread(0.1, 0.51)).toBe(TYPICAL_SPREAD);
    expect(impliedSpread(3, 0.4)).toBe(TYPICAL_SPREAD);
    expect(impliedSpread(Number.NaN, 0.6)).toBe(TYPICAL_SPREAD);
    expect(impliedSpread(8, 1)).toBe(TYPICAL_SPREAD);
  });
});

describe("the hill", () => {
  const input = (rest: Partial<HillInput>): HillInput => ({ pair, expectedMargin: 4.5, spread: 11, ...rest });

  it("is one bell, moved and stretched", () => {
    expect(BELL.startsWith("M-700 0L-700 ")).toBe(true);
    expect(BELL).toContain("L0 -1000.0L");
    expect(bellTransform(0, 10, 40)).toBe("translate(500.00px, 1000px) scale(1.2500, 1)");
    expect(bellHeight(4.5, 4.5, 11)).toBe(1);
    expect(bellHeight(15.5, 4.5, 11)).toBeCloseTo(Math.exp(-0.5), 10);
  });

  it("shows 40 points either way, and farther when the game landed farther", () => {
    expect(hillReach(null)).toBe(40);
    expect(hillReach(-31)).toBe(40);
    expect(hillReach(52)).toBe(60);
    expect(hillChart(input({ landed: -52 })).landedPct).toBeCloseTo((8 / 120) * 100, 5);
  });

  it("says a margin with a decimal for a forecast and whole for a score", () => {
    expect(byText(-9.34, pair)).toBe("Trail Blazers by 9.3");
    expect(byText(0.04, pair)).toBe("Even");
    expect(byText(12, pair, true)).toBe("Timberwolves by 12");
    expect(byText(12, pair, true, "code")).toBe("MIN by 12");
  });

  it("keeps the names on their own side, off the landed mark and off each other", () => {
    const wrong: string[] = [];
    for (const place of ["page", "column"] as const) {
      for (const expectedMargin of [-20.5, -9.3, -2.8, 0, 0.2, 6, 13, 22]) {
        for (const landed of [null, -52, -12, -1, 3, 9, 31]) {
          const { layers, landedPct, reach } = hillChart(input({ place, expectedMargin, landed }));
          for (let width = place === "page" ? 320 : 280; width <= (place === "page" ? 2560 : 1312); width += 41) {
            const layer = at(layers, width);
            const edge = place === "page" ? pageEdge(width) : 0;
            const box = (spot: Spot, y0: number, y1: number): Box => {
              const [x0, x1] = spanOf(spot, width, edge);
              return { x0, x1, y0, y1 };
            };
            const say = (what: string) => wrong.push(`${place} ${expectedMargin} landed ${landed} at ${width}: ${what}`);
            const mark = landedPct === null ? null : (landedPct / 100) * width;
            const names = layer.names.map((word) => ({ ...word, ...box(word.spot, word.top, word.top + word.line) }));
            for (const word of names) {
              const home = word.text.startsWith("Timberwolves") || word.text.startsWith("MIN");
              if (home ? word.x0 < width / 2 : word.x1 > width / 2) say(`${word.text} across even`);
              if (mark !== null && mark > word.x0 && mark < word.x1) say(`${word.text} on the mark`);
              if (word.x0 < 0 || word.x1 > width) say(`${word.text} leaves the chart`);
              for (let x = word.x0; x <= word.x1; x += 4) {
                const top = layer.height * (1 - bellHeight((x / width) * 2 * reach - reach, expectedMargin, 11));
                if (word.tail ? top < word.y1 : top > word.y0) say(`${word.text} ${word.tail ? "in" : "out of"} the color`);
              }
            }
            if (names.length === 2 && overlap(names[0], names[1], 2)) say("two names touch");
            // The landed label and the expected margin stand in two rows, each clear of the mark.
            if (layer.landed && mark !== null) {
              const label = box(layer.landed.spot, 0, 1);
              if (mark > label.x0 && mark < label.x1) say("the landed label on its mark");
              if (label.x0 < 0 || label.x1 > width) say("the landed label leaves the chart");
              expect(layer.expected.top).toBeGreaterThanOrEqual(layer.landed.line);
            }
          }
        }
      }
    }
    expect([...new Set(wrong)].slice(0, 5)).toEqual([]);
  });

  it("names both teams of an even game on a phone, by code when the names are long", () => {
    expect(hillChart(input({ expectedMargin: 0 })).layers[0].names.map((word) => word.text)).toEqual(["POR win", "MIN win"]);
    expect(hillChart(input({ expectedMargin: 0 })).layers.at(-1)?.names.map((word) => word.text)).toEqual(["Trail Blazers win", "Timberwolves win"]);
  });

  it("stands the steps of a sum on the same scale, their points beside the end that moved", () => {
    const steps = hillSteps([-8, 0, 12], pair);
    expect(steps.map(({ bar, end }) => [bar.left, bar.width, end])).toEqual([[40, 10, 40], [40, 0, 40], [40, 15, 55]]);
    expect(steps.map(({ value }) => [value[0].text, value[0].spot.align])).toEqual([["POR 8.0", "right"], ["0", "left"], ["MIN 12.0", "left"]]);
    // At the window's end the points stand at the bar's other side instead of on it.
    for (const { band, spot } of hillSteps([31, 5], pair)[1].value) {
      for (const width of band.widths) {
        const [x0, x1] = spanOf(spot, width, pageEdge(width));
        expect(x1 <= (71 / 80) * width || x0 >= (76 / 80) * width).toBe(true);
      }
    }
  });

  it("puts the hill in words", () => {
    expect(hillSummary(input({ percents: { away: 34, home: 66 }, landed: -3 }))).toBe(
      "Every margin the game can land on. Expected: Timberwolves by 4.5, and 548 expects two of three games to land within 11 points of that. Trail Blazers win 34%, Timberwolves win 66%. It landed on Trail Blazers by 3.",
    );
  });
});

const step = (label: string, points: number, notes: string[] = []): WhyStep => ({ key: label, label, notes, points });
const why = (points: number[], rest: Partial<WhyInput> = {}): WhyInput => {
  const labels = points.length === 4 ? ["Ratings", "Home court", "Rest", "Absences"] : ["Ratings and home court", "Rest", "Absences"];
  const notes: Record<string, string[]> = { Rest: ["Trail Blazers played Wednesday", "POR played Wednesday"], Absences: ["12 players on the report"] };
  return {
    pair,
    steps: points.map((value, i) => step(labels[i], value, notes[labels[i]] ?? [])),
    total: points.reduce((sum, value) => sum + value, 0),
    spread: 11,
    landed: null,
    market: null,
    hill: true,
    ...rest,
  };
};

describe("why", () => {
  it("lets each step start where the last one ended", () => {
    const { layers, reach } = whyChart(why([-8.7, -1.5, 13]));
    const wide = layers[layers.length - 1];
    const points = (share: number) => Math.round(((share / 100) * 2 * reach - reach) * 10) / 10;
    expect(wide.rows.map(({ bar }) => [points(bar.left), points(bar.left + bar.width)])).toEqual([[-8.7, 0], [-10.2, -8.7], [-10.2, 2.8]]);
    expect(wide.rows.map(({ value }) => value.text)).toEqual(["POR 8.7", "POR 1.5", "MIN 13.0"]);
    expect(wide.rows.map(({ bar }) => bar.color)).toEqual([pair.away.color, pair.away.color, pair.home.color]);
    expect(wide.hill?.total.text).toBe("Timberwolves by 2.8");
  });

  it("stays readable for tiny steps, steps across even and margins past 30", () => {
    const wrong: string[] = [];
    const cases: WhyInput[] = [
      why([0.1, 0, -0.1]),
      why([-3.2, 2.9, 1.5, -1.1], { landed: -6, market: 8.5 }),
      why([24.2, 2.9, 1.5, 9.1], { landed: 52, market: 21.5 }),
      why([-24.2, 2.9, 1.5, -13.1], { landed: 6, market: -18.5 }),
      why([18.7, -0.4, 0.2], { landed: 19, market: 18.5 }),
      why([-12.9, 0, -0.4], { hill: false }),
      why([1.7, 0, -2.3], { hill: false }),
    ];
    for (const [index, input] of cases.entries()) {
      const { layers, reach } = whyChart(input);
      expect(layers[0].mode).toBe("stacked");
      for (let width = 280; width <= 1312; width += 13) {
        const layer = at(layers, width);
        const say = (what: string) => wrong.push(`case ${index} at ${width}: ${what}`);
        for (const row of layer.rows) {
          if (row.bar.left < 0 || row.bar.left + row.bar.width > 100) say(`${row.label} leaves the scale`);
          if (layer.mode === "stacked" && row.bar.top < row.top + 20) say(`${row.label} on its bar`);
          if (!row.value.spot) continue;
          const [x0, x1] = spanOf(row.value.spot, width, 0);
          const [b0, b1] = [(row.bar.left / 100) * width, ((row.bar.left + row.bar.width) / 100) * width];
          if (row.value.ink ? x0 < b0 || x1 > b1 : x0 < b1 && x1 > b0) say(`${row.label}: the points half on the bar`);
          if (x0 < 0 || x1 > width) say(`${row.label}: the points leave the chart`);
        }
        if (!layer.hill) continue;
        const { landed, total, ticks, market } = layer.hill;
        if (landed) {
          const mark = (landed.pct / 100) * width;
          for (const [what, spot] of [["landed", landed.spot], ["total", total.spot]] as const) {
            const [x0, x1] = spanOf(spot, width, 0);
            if (mark > x0 + 5 && mark < x1 - 5) say(`${what} on the mark`);
          }
          expect(total.top).toBeGreaterThanOrEqual(landed.top + 20);
        }
        const spots = ticks.map(({ pct }) => (pct / 100) * width).sort((a, b) => a - b);
        spots.forEach((x, i) => i > 0 && x - spots[i - 1] < 20 && say("two ticks touch"));
        if (market && spots.some((x) => Math.abs(x - (market.pct / 100) * width) < 14)) say("a tick on the market's mark");
      }
      expect(reach).toBeGreaterThanOrEqual(25);
    }
    expect([...new Set(wrong)].slice(0, 5)).toEqual([]);
  });

  it("finds room for every pair of teams", () => {
    for (const away of SEASON_TEAMS) {
      for (const home of SEASON_TEAMS) {
        if (away.id === home.id) continue;
        expect(() => whyChart({ ...why([-21.7, -1.5, -10.4], { hill: false }), pair: chartPair(away.id, home.id) })).not.toThrow();
      }
    }
  });

  it("says the steps in words", () => {
    expect(whyLines(why([-8.7, 0, 1.2], { landed: 17, market: -9.5 }))).toEqual([
      "Ratings and home court: Trail Blazers by 8.7",
      "Rest (Trail Blazers played Wednesday): 0",
      "Absences (12 players on the report): Timberwolves by 1.2",
      "Together: Trail Blazers by 7.5",
      "Final: Timberwolves by 17",
      "Market: Trail Blazers by 9.5",
    ]);
  });
});

describe("what the why chart is given", () => {
  const number = { homeWinProbability: 0.31, expectedMargin: -5.4 };
  const game = (rest: object): DayGame =>
    ({
      awayId: "22",
      homeId: "16",
      etDate: "2026-12-21",
      status: "scheduled",
      homeScore: null,
      awayScore: null,
      forecast: null,
      projection: number,
      marketLine: { homeSpread: 5.5 },
      ...rest,
    }) as unknown as DayGame;
  const breakdown: MarginBreakdown = {
    parts: [
      { key: "strength", points: -4.4, display: -4.4 },
      { key: "absences", points: -1, display: -1 },
    ],
    total: -5.4,
    separated: false,
  };
  const detail = { breakdown, awayOnBackToBack: false, homeOnBackToBack: false } as unknown as GameDetail;

  it("shows the market on a final with a seal and nowhere else", () => {
    const over = { status: "final", homeScore: 100, awayScore: 104 };
    expect(whyInput(game({}), detail, pair, "2026-12-21")).toMatchObject({ market: null, landed: null, hill: false });
    expect(whyInput(game({ forecast: number }), detail, pair, "2026-12-21")).toMatchObject({ market: null, landed: null, hill: true });
    expect(whyInput(game({ forecast: number, status: "live", homeScore: 50, awayScore: 52 }), detail, pair, "2026-12-21")).toMatchObject({ market: null, landed: null });
    expect(whyInput(game({ ...over, projection: number }), detail, pair, "2026-12-21")).toMatchObject({ market: null, landed: -4 });
    expect(whyInput(game({ ...over, forecast: number }), detail, pair, "2026-12-21")).toMatchObject({ market: -5.5, landed: -4 });
  });

  it("adds up to the breakdown's total, from the home side", () => {
    const input = whyInput(game({ forecast: number }), detail, pair, "2026-12-21");
    expect(input?.steps.reduce((sum, { points }) => sum + points, 0)).toBeCloseTo(-5.4, 10);
    expect(input?.steps.map(({ key }) => key)).toContain("rest");
    expect(input?.steps.find(({ key }) => key === "rest")).toMatchObject({ points: 0, notes: ["Neither played Sunday", "Neither played"] });
  });

  it("speaks of a night still to come as one", () => {
    const rest = (away: boolean, home: boolean, today: string) =>
      whyInput(game({ forecast: number }), { ...detail, awayOnBackToBack: away, homeOnBackToBack: home }, pair, today)?.steps.find(({ key }) => key === "rest")?.notes[0];
    // The game is on Monday the 21st: its eve is over on that day, not on the 20th.
    expect(rest(false, false, "2026-12-20")).toBe("Neither plays Sunday");
    expect(rest(true, true, "2026-12-20")).toBe("Both play Sunday");
    expect(rest(true, false, "2026-12-20")).toMatch(/ play Sunday$/);
    expect(rest(true, false, "2026-12-21")).toMatch(/ played Sunday$/);
  });

  it("has nothing to say without a breakdown", () => {
    expect(whyInput(game({}), { ...detail, breakdown: null }, pair, "2026-12-21")).toBeNull();
  });
});
