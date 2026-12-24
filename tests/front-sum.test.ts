// The worked example's drawing: bars that start where the last one ended, a scale that holds
// them, and words that stay on the plot and on their own color at every width it can have.
import { describe, expect, it } from "vitest";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { bellHeight } from "@/lib/view/charts/hill";
import { spanOf } from "@/lib/view/charts/place";
import { chartPair } from "@/lib/view/charts/team";
import { sumChart } from "@/lib/view/front-sum";

const pair = chartPair("28", "27"); // Raptors at Wizards
/** Plot widths each layout serves, as v-front.css shows them. */
const WIDTHS = { 0: [284, 324, 339], 340: [340, 354, 384, 430, 479], 480: [480, 510, 539], 540: [540, 544, 620, 760] };
const drawn = {
  pair,
  parts: [
    { key: "rating", points: -8.3 },
    { key: "home", points: 1.5 },
    { key: "rest", points: -0.6 },
    { key: "absences", points: 5.6 },
  ],
  margin: -1.8,
  spread: 10.9,
  percents: { away: 57, home: 43 },
};
/** One game of a given margin, its chance from the spread. */
const game = (margin: number, home = "27", away = "28") => {
  const chance = 1 / (1 + Math.exp(-margin * 0.155));
  const percent = Math.min(99, Math.max(1, Math.round(chance * 100)));
  return { pair: chartPair(away, home), parts: [{ key: "rating", points: margin }], margin, spread: 10.9, percents: { away: 100 - percent, home: percent } };
};

describe("the worked example", () => {
  it("starts each part where the last one ended", () => {
    const { reach, rows, total, ticks } = sumChart(drawn);
    expect(reach).toBe(30);
    expect(rows.map(({ from }) => from)).toEqual([null, 36.17, 38.67, 37.67]);
    expect(rows.map(({ bar }) => [bar.left, bar.width])).toEqual([[36.17, 13.83], [36.17, 2.5], [37.67, 1], [37.67, 9.33]]);
    expect(rows.map(({ bar }) => bar.color)).toEqual([pair.away.color, pair.home.color, pair.away.color, pair.home.color]);
    expect(rows.map(({ values }) => values[0].text)).toEqual(["TOR 8.3", "WAS 1.5", "TOR 0.6", "WAS 5.6"]);
    expect(total).toMatchObject({ at: 47, text: "Raptors by 1.8" });
    expect(ticks.map(({ text }) => text)).toEqual(["by 30", "20", "10", "Even", "10", "20", "by 30"]);
  });

  it("names both sides by the even line, in codes where the plot is narrow", () => {
    const { sides } = sumChart(drawn);
    const wide = sides.at(-1)!.words;
    expect(wide.map(({ percent, text, over }) => [percent, text, over])).toEqual([[57, "Raptors win", null], [43, "Wizards win", null]]);
    expect(sides[0].words.map(({ text }) => text)).toEqual(["TOR", "WAS"]);
  });

  it("widens the scale by tens before a part leaves it", () => {
    expect(sumChart(game(20)).reach).toBe(30);
    const far = sumChart(game(20.1));
    expect(far.reach).toBe(40);
    expect(far.ticks.map(({ text }) => text)).toEqual(["40", "30", "20", "10", "Even", "10", "20", "30", "40"]);
    // A step on the way counts too, though it needs less air than the hill's peak.
    expect(sumChart({ ...drawn, parts: [{ key: "rating", points: 28 }, { key: "absences", points: -26.2 }], margin: 1.8 }).reach).toBe(30);
    expect(sumChart({ ...drawn, parts: [{ key: "rating", points: 33 }, { key: "absences", points: -31.2 }], margin: 1.8 }).reach).toBe(40);
  });

  it("calls a part and a sum of nothing even", () => {
    const { rows, total } = sumChart({ ...drawn, parts: [{ key: "rating", points: 0 }], margin: 0, percents: { away: 50, home: 50 } });
    expect(rows[0].values[0].text).toBe("Even");
    expect(rows[0].bar.width).toBe(0);
    expect(total.text).toBe("Even");
  });

  it("keeps every word on the plot, whatever the margin, the names and the width", () => {
    for (const [away, home] of [["28", "27"], ["22", "16"], ["16", "22"]]) {
      for (let margin = -32; margin <= 32; margin += 1.25) {
        const { rows, total, sides, reach } = sumChart(game(margin, home, away));
        for (const { spot, band } of [...rows.flatMap(({ values }) => values), ...sides.flatMap(({ band, words }) => words.map(({ spot }) => ({ spot, band })))]) {
          for (const width of WIDTHS[band]) {
            const [x0, x1] = spanOf(spot, width, 0);
            expect(x0, `${margin} at ${width}`).toBeGreaterThanOrEqual(-0.01);
            expect(x1, `${margin} at ${width}`).toBeLessThanOrEqual(width + 0.01);
          }
        }
        for (const width of [284, 376, 760]) expect(spanOf(total.spot, width, 0)[0]).toBeGreaterThanOrEqual(-0.01);
        for (const { band, words } of sides) {
          for (const { side, spot, over } of words) {
            const height = band >= 480 ? 150 : 120;
            for (const width of WIDTHS[band]) {
              const heights = spanOf(spot, width, 0).map((x) => 0.92 * height * bellHeight((x / width) * 2 * reach - reach, margin, 10.9));
              if (over === null) expect(Math.min(...heights), `${side} at ${margin}, ${width}`).toBeGreaterThanOrEqual(22.7);
              // In ink, over the tail of its own color, and under the box's top.
              else {
                expect(over * height, `${side} at ${margin}, ${width}`).toBeGreaterThanOrEqual(Math.max(...heights) - 0.01);
                expect(over * height + 6 + 24, `${side} at ${margin}, ${width}`).toBeLessThanOrEqual(height);
              }
            }
          }
          // Both sides in names, or both in codes.
          expect(new Set(words.map(({ text }) => text.endsWith(" win"))).size, `${margin} at ${band}`).toBe(1);
          const [awaySpan, homeSpan] = words.map(({ spot }) => WIDTHS[band].map((width) => spanOf(spot, width, 0)));
          awaySpan.forEach((span, i) => expect(span[1], `${margin}`).toBeLessThanOrEqual(homeSpan[i][0]));
        }
      }
    }
  });

  it("keeps the favorite's words on its own color for all 870 pairs of names", () => {
    const ids = SEASON_TEAMS.map(({ id }) => id);
    for (const away of ids) {
      for (const home of ids) {
        if (away === home) continue;
        for (const margin of [0.5, 4.5, 12]) {
          const { sides } = sumChart(game(margin, home, away));
          for (const { words } of sides) expect(words[1].over).toBeNull();
        }
      }
    }
  });
});
