// The front page's worked example as geometry: the parts of one game's expected margin on a
// scale of points either side of even, their sum, and the hill that turns the sum into a chance.
// The parts are the game page's own breakdown and the hill the forecast's own two numbers;
// this file only finds room for them and their words, once for each band of the plot's widths,
// as charts/place.ts does it. Pure; tests in tests/front-sum.test.ts.

import { bellHeight, bellTransform, byText } from "@/lib/view/charts/hill";
import { spanOf, type Spot } from "@/lib/view/charts/place";
import type { ChartPair, ChartTeam } from "@/lib/view/charts/team";
import { textWidth } from "@/lib/view/charts/text";

/**
 * One layout of the plot's words, for plots `from` this many px wide. v-front.css shows the one
 * that belongs to the width. The plot is 284px on the narrowest phone, 544 on a desktop and 760
 * at most, on a tablet; the names have room from 540.
 */
export type SumBand = 0 | 340 | 480 | 540;
type Band = {
  from: SumBand;
  widths: number[];
  /** Type sizes of a chance on the hill, its number and its words, and how far they stand from the even line. */
  size: number;
  small: number;
  gap: number;
};
const spread9 = (least: number, most: number) => Array.from({ length: 9 }, (_, i) => least + ((most - least) * i) / 8);
const BANDS: readonly Band[] = [
  { from: 0, widths: spread9(284, 340), size: 18, small: 14, gap: 10 },
  { from: 340, widths: spread9(340, 480), size: 20, small: 14, gap: 10 },
  { from: 480, widths: spread9(480, 540), size: 24, small: 15, gap: 14 },
  { from: 540, widths: spread9(540, 760), size: 24, small: 15, gap: 14 },
];
/** Points shown either side of even, and what a sum on the way and the peak of the hill keep from the end. */
const REACH = 30;
const AIR = { sum: 2, peak: 10 };
/** The hill's height, in v-front.css: at least 120px, and 150 wherever the plot is 480 wide. */
const hillHeight = (band: Band) => (band.from >= 480 ? 150 : 120);
/** The peak stands a little under the box's top, where the line from the sum comes down. */
const PEAK = 0.92;
/** How high the color has to stand at the hill's foot over a number, a code's capitals, and the last letter of "win". */
const NEEDS = { number: (size: number) => 16 + 0.7 * size, code: (size: number) => 15 + 0.7 * size, name: (size: number) => 15 + 0.55 * size };

export type SumPart = { key: string; /** Points for the home side. */ points: number };

type Word = { band: SumBand; text: string; spot: Spot };

export type SumRow = {
  key: string;
  bar: { left: number; width: number; color: string };
  /** Where the part starts, in percent: the rule down from the one before it. Null for the first. */
  from: number | null;
  values: Word[];
};

export type SideWord = {
  side: "away" | "home";
  percent: number;
  /** Type sizes: the number's and the words'. */
  size: number;
  small: number;
  /** "Raptors win", or the code where the name has no room. */
  text: string;
  spot: Spot;
  ink: string;
  /** Over the hill's tail, this share of the box up; null at the foot of its color. */
  over: number | null;
};

export type SumChart = {
  reach: number;
  rows: SumRow[];
  /** The expected margin: where it stands, and its words. */
  total: { at: number; text: string; spot: Spot };
  transform: string;
  sides: Array<{ band: SumBand; words: SideWord[] }>;
  ticks: Array<{ at: number; text: string }>;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function sumChart({
  pair,
  parts,
  margin,
  spread,
  percents,
}: {
  pair: ChartPair;
  parts: readonly SumPart[];
  /** The forecast's expected home margin, to one decimal as the page prints it. */
  margin: number;
  /** The standard deviation of the final margin, in points. */
  spread: number;
  percents: { away: number; home: number };
}): SumChart {
  const sums = parts.reduce<number[]>((all, { points }) => [...all, (all.at(-1) ?? 0) + points], []);
  const needed = Math.max(Math.abs(margin) + AIR.peak, ...sums.map((sum) => Math.abs(sum) + AIR.sum));
  const reach = Math.max(REACH, Math.ceil(needed / 10) * 10);
  const pct = (points: number) => round(((points + reach) / (2 * reach)) * 100);
  /** Whether a word stands where it is meant to at every width, not pushed back by the plot's end. */
  const whole = (spot: Spot, { widths }: Band) =>
    widths.every((width) => {
      const lead = spot.align === "left" ? 0 : spot.width;
      return Math.abs(spanOf(spot, width, 0)[0] - ((spot.pct / 100) * width + spot.px - lead)) < 0.5;
    });

  const rows = parts.map(({ key, points }, i): SumRow => {
    const start = i === 0 ? 0 : sums[i - 1];
    const [low, high] = [Math.min(start, sums[i]), Math.max(start, sums[i])];
    const team = points < 0 ? pair.away : pair.home;
    const text = Math.abs(points) < 0.05 ? "Even" : `${team.code} ${Math.abs(points).toFixed(1)}`;
    const width = textWidth(text, 15, 700);
    // Past the end the part reaches; where the plot stops there, past the end it starts from.
    const left: Spot = { pct: pct(low), px: -8, width, align: "right" };
    const right: Spot = { pct: pct(high), px: 8, width, align: "left" };
    const [first, second] = points < 0 ? [left, right] : [right, left];
    return {
      key,
      bar: { left: pct(low), width: round(pct(high) - pct(low)), color: team.color },
      from: i === 0 ? null : pct(start),
      values: BANDS.map((band) => ({ band: band.from, text, spot: whole(first, band) ? first : second })),
    };
  });

  const total = byText(margin, pair);
  return {
    reach,
    rows,
    total: { at: pct(margin), text: total, spot: { pct: pct(margin), px: 0, width: textWidth(total, 18, 800) + 16, align: "center" } },
    transform: bellTransform(margin, spread, reach, PEAK),
    sides: BANDS.map((band) => ({ band: band.from, words: sideWords(band) })),
    ticks: Array.from({ length: (2 * reach) / 10 + 1 }, (_, i) => i * 10 - reach).map((points) => ({
      at: pct(points),
      text: points === 0 ? "Even" : Math.abs(points) === reach && reach === REACH ? `by ${reach}` : String(Math.abs(points)),
    })),
  };

  /**
   * The two chances, each on its own color: by the even line, else under the peak, in names or
   * in codes, the same for both sides. An underdog whose color is too low for words has them
   * over its tail, in ink.
   */
  function sideWords(band: Band): SideWord[] {
    const height = hillHeight(band);
    const { size, small, gap } = band;
    type Form = { say: (team: ChartTeam) => string; needs: number };
    const forms: Form[] = [
      { say: (team) => `${team.name} win`, needs: NEEDS.name(small) },
      { say: (team) => team.code, needs: NEEDS.code(small) },
    ];
    /** The color's height in px, `x` px into a plot this wide. */
    const tall = (x: number, width: number) => PEAK * height * bellHeight((x / width) * 2 * reach - reach, margin, spread);

    const inside = (side: 1 | -1, form: Form): SideWord | null => {
      const team = side < 0 ? pair.away : pair.home;
      const percent = percents[side < 0 ? "away" : "home"];
      const text = form.say(team);
      const number = textWidth(`${percent}%`, size, 800) + 6;
      const width = number + textWidth(text, small, 700);
      const spots: Spot[] = [
        { pct: 50, px: side * gap, width, align: side < 0 ? "right" : "left" },
        { pct: pct(margin), px: 0, width, align: "center" },
      ];
      const spot = spots.find((one) =>
        band.widths.every((plot) => {
          const [x0, x1] = spanOf(one, plot, 0);
          const own = side < 0 ? x1 <= plot / 2 - gap + 2 : x0 >= plot / 2 + gap - 2;
          const low = (from: number, to: number) => Math.min(tall(from, plot), tall((from + to) / 2, plot), tall(to, plot));
          return own && low(x0, x0 + number) >= NEEDS.number(size) && low(x0 + number, x1) >= form.needs;
        }),
      );
      return spot ? { side: side < 0 ? "away" : "home", percent, size, small, text, spot, ink: team.ink, over: null } : null;
    };

    const tail = (side: 1 | -1, form: Form): SideWord => {
      const team = side < 0 ? pair.away : pair.home;
      const percent = percents[side < 0 ? "away" : "home"];
      const width = textWidth(`${percent}%`, size, 800) + 6 + textWidth(form.say(team), small, 700);
      // Where the row's name stands left of the plot, the words keep clear of it.
      const spot: Spot = side < 0 ? { pct: 0, px: band.from >= 480 ? 16 : 0, width, align: "left" } : { pct: 100, px: 0, width, align: "right" };
      const over = Math.max(...band.widths.flatMap((plot) => spanOf(spot, plot, 0).map((x) => tall(x, plot)))) / height;
      return { side: side < 0 ? "away" : "home", percent, size, small, text: form.say(team), spot, ink: "#111111", over: Math.ceil(over * 100) / 100 };
    };

    /** A tail this high still leaves the words clear of the box's top. */
    const low = ({ over }: SideWord) => (over ?? 0) <= 0.25;
    for (const form of forms) {
      const both = [inside(-1, form), inside(1, form)];
      const words = both.map((word, i) => word ?? tail(i === 0 ? -1 : 1, form));
      // Names if one side at least stands on its color, and the other there or low over its tail; else codes.
      if (form === forms.at(-1) || (both.some((word) => word !== null) && words.every(low))) return words;
    }
    return [];
  }
}
