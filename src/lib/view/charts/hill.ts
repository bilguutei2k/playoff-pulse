// The hill: every margin a game can land on, drawn from a forecast's expected margin and its
// spread. Each side of even is one team's color, so a color's area is that team's chance.
// The two numbers come from the stored forecast (`impliedSpread` in lib/season/spread.ts);
// this file only draws the bell they already imply. No React, no browser: the calculation
// page can call it on the client as well.

import { bands, noEdge, pageEdge, spanOf, type Band, type Spot } from "@/lib/view/charts/place";
import type { ChartPair, ChartTeam } from "@/lib/view/charts/team";
import { textWidth, type LabelWeight } from "@/lib/view/charts/text";

/** "Celtics by 4.5", "Celtics by 12", "Even": a home margin in words, whole points for a score. */
export function byText(margin: number, pair: ChartPair, whole = false, form: "name" | "code" = "name"): string {
  if (Math.abs(margin) < (whole ? 0.5 : 0.05)) return "Even";
  const team = margin > 0 ? pair.home : pair.away;
  return `${team[form]} by ${whole ? Math.abs(Math.round(margin)) : Math.abs(margin).toFixed(1)}`;
}

/** One bell for every hill: 100 units a standard deviation, base at 0, peak at -1000. The chart moves and stretches it. */
export const BELL = (() => {
  const points = Array.from({ length: 141 }, (_, i) => {
    const z = -7 + i / 10;
    return `${Math.round(z * 100)} ${(-1000 * Math.exp((-z * z) / 2)).toFixed(1)}`;
  });
  return `M-700 0L${points.join("L")}L700 0Z`;
})();

/** The bell's CSS transform in a 1000 x 1000 box that shows `reach` points either side of even. */
export function bellTransform(expectedMargin: number, spread: number, reach: number, peak = 1): string {
  const x = ((expectedMargin + reach) / (2 * reach)) * 1000;
  const scale = ((spread / (2 * reach)) * 1000) / 100;
  return `translate(${x.toFixed(2)}px, 1000px) scale(${scale.toFixed(4)}, ${peak})`;
}

/** The hill's height over a margin, as a share of its peak. */
export function bellHeight(margin: number, expectedMargin: number, spread: number): number {
  return Math.exp(-((margin - expectedMargin) ** 2) / (2 * spread * spread));
}

/** Points shown either side of even: 40, or more when the game landed farther out. */
export function hillReach(landed: number | null, least = 40): number {
  return landed === null || Math.abs(landed) + 4 <= least ? least : Math.ceil((Math.abs(landed) + 4) / 10) * 10;
}

/** `page` runs to the window's edges with its words on the content column; `column` fills a column. */
export type HillPlace = "page" | "column";
/** `calculation` is /how-it-works: a little lower, with more air above for the steps that stand on it. */
export type HillSize = "regular" | "calculation";

type Text = { size: number; line: number; weight: LabelWeight };
type HillSpec = {
  height: number;
  /** Above the peak: the expected margin's row, and one more for where the game landed. */
  room: number;
  landed: number;
  expected: Text;
  name: Text;
  tick: number;
  /** A name's distance from the even line. */
  gap: number;
};

const PHONE = { room: 26, landed: 22, expected: { size: 15, line: 20, weight: 800 }, name: { size: 14, line: 18, weight: 700 }, tick: 8, gap: 9 } as const;
const DESK = { room: 36, landed: 28, expected: { size: 18, line: 24, weight: 800 }, name: { size: 18, line: 24, weight: 700 }, tick: 10, gap: 16 } as const;
const HEIGHTS: Record<HillPlace, Record<HillSize, number[]>> = {
  page: { regular: [128, 128, 140, 176, 208, 228, 228, 228], calculation: [106, 106, 120, 160, 196, 220, 220, 220] },
  column: { regular: [110, 120, 130, 160, 180, 200], calculation: [106, 106, 120, 150, 180, 200] },
};
const BANDS: Record<HillPlace, readonly Band[]> = {
  page: bands([0, 375, 480, 640, 1024, 1280, 1340, 1930], 320),
  column: bands([0, 375, 480, 640, 1024, 1280], 280, 1312),
};

export type HillWord = { text: string; spot: Spot; top: number; ink: string; size: number; line: number; percent: number | null; tail: boolean };

export type HillLayer = {
  band: Band;
  height: number;
  /** Everything above the hill's peak. */
  above: number;
  tick: number;
  names: HillWord[];
  expected: { text: string; spot: Spot; top: number; size: number; line: number };
  landed: { text: string; spot: Spot; size: number; line: number } | null;
  ticks: Array<{ pct: number; text: string }>;
  /** Where 548 expects two of three games to land, under the ticks. */
  within: { text: string; spot: Spot };
};

export type HillInput = {
  pair: ChartPair;
  /** Points for the home side. */
  expectedMargin: number;
  /** Standard deviation of the margin, in points. */
  spread: number;
  /** The final home margin, or null. */
  landed?: number | null;
  /** Prints each side's chance on its color ("79% Grizzlies win"). */
  percents?: { away: number; home: number } | null;
  place?: HillPlace;
  size?: HillSize;
};

/** One step of a sum on the hill's own scale: its bar, its points, and the line down from where it ends. */
export type HillStep = {
  bar: { left: number; width: number; color: string };
  /** Where the sum stands after this step, in percent. */
  end: number;
  value: Array<{ band: Band; text: string; spot: Spot }>;
  zero: boolean;
};

const STEP_BANDS = bands([0, 640, 1024, 1280, 1930], 320);
/** What a step's label takes at the left of the column from 640 px on, where it stands beside the bars. */
const STEP_LABEL = 230;

/** The steps of a sum, each starting where the last one ended, on a scale of `reach` points either side of even. */
export function hillSteps(points: readonly number[], pair: ChartPair, reach = hillReach(null)): HillStep[] {
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const pct = (margin: number) => round(((Math.max(-reach, Math.min(reach, margin)) + reach) / (2 * reach)) * 100);
  let sum = 0;
  return points.map((value) => {
    const from = sum;
    const to = (sum += value);
    const zero = Math.abs(value) < 0.05;
    const ahead = zero || value > 0;
    const text = zero ? "0" : `${(value > 0 ? pair.home : pair.away).code} ${Math.abs(value).toFixed(1)}`;
    const width = textWidth(text, 15, 700);
    // Beside the end that moved, or beside the other one when the window ends there or the label stands there.
    const spots: Spot[] = [
      { pct: pct(to), px: ahead ? 10 : -10, width, align: ahead ? "left" : "right", free: true },
      { pct: pct(from), px: ahead ? -10 : 10, width, align: ahead ? "right" : "left", free: true },
    ];
    return {
      bar: { left: Math.min(pct(from), pct(to)), width: round(Math.abs(pct(to) - pct(from))), color: (value > 0 ? pair.home : pair.away).color },
      end: pct(to),
      value: STEP_BANDS.map((band) => ({
        band,
        text,
        spot:
          spots.find((spot) =>
            band.widths.every((w) => {
              const [x0, x1] = spanOf(spot, w, pageEdge(w));
              const at = (spot.pct / 100) * w;
              if (band.from > 0 && x0 < pageEdge(w) + STEP_LABEL) return false;
              return spot.align === "left" ? x0 >= at + 9 : x1 <= at - 9;
            }),
          ) ?? spots[0],
      })),
      zero,
    };
  });
}

export type HillChart = { reach: number; transform: string; landedPct: number | null; layers: HillLayer[] };

export function hillChart(input: HillInput): HillChart {
  const { pair, expectedMargin: mu, spread, landed = null, percents = null, place = "page", size = "regular" } = input;
  const reach = hillReach(landed);
  const pct = (margin: number) => ((margin + reach) / (2 * reach)) * 100;
  const edgeOf = place === "page" ? pageEdge : noEdge;
  const landedPct = landed === null ? null : pct(landed);

  const layers = BANDS[place].map((band, index): HillLayer => {
    const phone = band.from < 640;
    const spec: HillSpec = {
      ...(phone ? PHONE : DESK),
      ...(size === "calculation" ? { room: phone ? 30 : 44 } : {}),
      height: HEIGHTS[place][size][index],
    };
    const { height } = spec;
    const spans = (spot: Spot) => band.widths.map((width) => ({ width, span: spanOf(spot, width, edgeOf(width)) }));
    /** No nearer than `air` to where the game landed, at any width. */
    const clear = (spot: Spot, air: number) =>
      landedPct === null || spans(spot).every(({ width, span }) => (landedPct / 100) * width < span[0] - air || (landedPct / 100) * width > span[1] + air);
    /** The color's least and greatest height over a label, in px, at any width. */
    const tall = (spot: Spot): [number, number] => {
      const heights = spans(spot).flatMap(({ width, span }) =>
        Array.from({ length: 17 }, (_, i) => {
          const x = span[0] + ((span[1] - span[0]) * i) / 16;
          return height * bellHeight((x / width) * 2 * reach - reach, mu, spread);
        }),
      );
      return [Math.min(...heights), Math.max(...heights)];
    };
    const onSide = (spot: Spot, side: 1 | -1) =>
      spans(spot).every(({ width, span }) => (side > 0 ? span[0] >= width / 2 + 6 : span[1] <= width / 2 - 6));

    // A side's name: in its color by the even line, else past the mark of where the game landed,
    // else under the peak, else in ink over its tail. A phone may only have room for its code.
    const nameOf = (team: ChartTeam, side: 1 | -1): HillWord | null => {
      if (percents && band.from < 640) return null; // Printed under the hill instead.
      return wordOf(`${team.name} win`, team, side) ?? (band.from < 640 ? wordOf(`${team.code} win`, team, side) : null);
    };
    const wordOf = (text: string, team: ChartTeam, side: 1 | -1): HillWord | null => {
      const percent = percents ? percents[side > 0 ? "home" : "away"] : null;
      const line = percent === null ? spec.name.line : 30;
      const width = textWidth(text, spec.name.size, 700) + (percent === null ? 0 : textWidth(`${percent}%`, 28, 800) + 9);
      const word = (spot: Spot, top: number, ink: string, tail = false): HillWord => ({ text, spot, top, ink, size: spec.name.size, line, percent, tail });
      const inside: Spot[] = [
        { pct: 50, px: side * (percent === null ? spec.gap : 18), width, align: side > 0 ? "left" : "right" },
        ...(landedPct === null ? [] : [{ pct: landedPct, px: side * 14, width, align: side > 0 ? "left" : "right" } satisfies Spot]),
        { pct: pct(mu), px: 0, width, align: "center" },
      ];
      for (const spot of inside) {
        if (onSide(spot, side) && tall(spot)[0] > line + (percent === null ? 12 : 6) && clear(spot, 10)) return word(spot, height - line - (percent === null ? 12 : 7), team.ink);
      }
      const tail: Spot = { pct: side > 0 ? 100 : 0, px: 0, width, align: side > 0 ? "right" : "left" };
      const top = height - tall(tail)[1] - line - 8;
      return top >= 0 && clear(tail, 10) && onSide(tail, side) ? word(tail, Math.round(top), "#111111", true) : null;
    };

    // The landed mark's label stands on the side toward even, or on the other when it must.
    const landedText = ((): HillLayer["landed"] => {
      if (landed === null || landedPct === null) return null;
      const [size_, line] = phone ? [14, 18] : [18, 24];
      const places = (["name", "code"] as const).flatMap((form) => {
        const text = byText(landed, pair, true, form);
        const width = textWidth(text, size_, 700) + 5 + textWidth("final", size_);
        const toward = landed > 0 ? "right" : "left";
        return [toward, toward === "right" ? "left" : "right"].map((align) => ({
          text,
          size: size_,
          line,
          spot: { pct: landedPct, px: align === "right" ? -10 : 10, width, align: align as "left" | "right", free: true },
        }));
      });
      return places.find((one) => clear(one.spot, 6)) ?? places[0];
    })();

    // The expected margin over its peak, stepping aside for the landed mark.
    const top = landed === null ? 2 : spec.landed + 2;
    const text = byText(mu, pair);
    const width = textWidth(text, spec.expected.size, 800) + (band.from < 640 ? 12 : 20);
    const spots: Spot[] = [{ pct: pct(mu), px: 0, width, align: "center", free: true }];
    if (landed !== null && landedPct !== null) {
      const away = mu <= landed ? -1 : 1;
      for (const side of [away, -away]) spots.push({ pct: landedPct, px: side * (width / 2 + 4), width, align: "center", free: true });
    }
    const expectedSpot = spots.find((spot) => clear(spot, 2)) ?? spots[0];

    const step = reach > 50 && band.from < 640 ? 20 : 10;
    const ticks = [{ pct: 50, text: "Even" }];
    for (let value = step; value < reach; value += step) {
      const last = value + step >= reach;
      const text = last && band.from >= 640 ? `by ${value}` : String(value);
      ticks.push({ pct: pct(-value), text }, { pct: pct(value), text });
    }
    const points = `${Math.round(spread)} points`;
    // The model's own spread, not a count of games: real margins this season scatter wider.
    const within = [`548 expects two of three games within ${points} of that`, `548 expects two of three within ${points}`, `Two of three expected within ${points}`]
      .map((text) => ({ text, spot: { pct: pct(mu), px: 0, width: textWidth(text, band.from < 640 ? 13 : 15), align: "center" } satisfies Spot }))
      .find(({ spot }, i) => i === 2 || band.widths.every((width) => spot.width <= width - 2 * edgeOf(width))) as HillLayer["within"];
    // Two names out over the tails stand on one line when they nearly do anyway.
    const names = [nameOf(pair.away, -1), nameOf(pair.home, 1)].filter((word) => word !== null);
    const tops = names.map((word) => word.top);
    if (names.length === 2 && names.every((word) => word.tail) && Math.abs(tops[0] - tops[1]) < 24) {
      names.forEach((word) => (word.top = Math.min(...tops)));
    }
    return {
      band,
      height,
      above: spec.room + (landed === null ? 0 : spec.landed),
      tick: spec.tick,
      names,
      expected: { text, spot: expectedSpot, top, size: spec.expected.size, line: spec.expected.line },
      landed: landedText,
      ticks,
      within,
    };
  });
  return { reach, transform: bellTransform(mu, spread, reach), landedPct, layers };
}

/** The hill in words. */
export function hillSummary(input: HillInput): string {
  const { pair, expectedMargin, spread, landed = null, percents } = input;
  const parts = [`Every margin the game can land on. Expected: ${byText(expectedMargin, pair)}, and 548 expects two of three games to land within ${Math.round(spread)} points of that.`];
  if (percents) parts.push(`${pair.away.name} win ${percents.away}%, ${pair.home.name} win ${percents.home}%.`);
  if (landed !== null) parts.push(`It landed on ${byText(landed, pair, true)}.`);
  return parts.join(" ");
}
