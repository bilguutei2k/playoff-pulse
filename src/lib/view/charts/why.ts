// Why a forecast says what it says: the points it added up, one step after another, standing
// on every margin the game could land on, with where it did land. One scale of points for all
// of it. The steps are the view's own breakdown (`marginBreakdown`, `waterfall`); this file
// turns their sign to the home side and finds room for the words.

import { impliedSpread } from "@/lib/season/spread";
import { formatWeekdayLong } from "@/lib/view/charts/days";
import { bellTransform, byText } from "@/lib/view/charts/hill";
import { bands, spanOf, type Band, type Spot } from "@/lib/view/charts/place";
import type { ChartPair } from "@/lib/view/charts/team";
import { textWidth } from "@/lib/view/charts/text";
import type { DayGame } from "@/lib/view/day";
import type { GameDetail } from "@/lib/view/game";
import { orientationTeam, waterfall } from "@/lib/view/game-page";

export type WhyStep = {
  key: string;
  label: string;
  /** Beside the label, longest first; the first that fits prints. */
  notes: string[];
  /** Points for the home side, to one decimal. */
  points: number;
};

export type WhyInput = {
  pair: ChartPair;
  steps: WhyStep[];
  /** The forecast's expected home margin. */
  total: number;
  spread: number;
  /** The final home margin, or null before the final. */
  landed: number | null;
  /** The home margin the market expected; only for a final. */
  market: number | null;
  /** False for a projection: the steps and their sum, without the hill. */
  hill: boolean;
};

const DAY = 86_400_000;
const previousDay = (etDate: string) => new Date(Date.parse(`${etDate}T12:00:00Z`) - DAY).toISOString().slice(0, 10);

/** The chart's input for a game, or null when it has no number to explain. */
export function whyInput(game: DayGame, detail: GameDetail, pair: ChartPair, todayEtDate: string): WhyInput | null {
  const { breakdown } = detail;
  const source = game.forecast ?? game.projection;
  if (!breakdown || !source) return null;
  const { sign } = orientationTeam(game);
  const eve = formatWeekdayLong(previousDay(game.etDate));
  // The night before a game two days off has not been played yet.
  const over = previousDay(game.etDate) < todayEtDate;
  const played = [detail.awayOnBackToBack ? pair.away : null, detail.homeOnBackToBack ? pair.home : null].filter((team) => team !== null);
  const rest =
    played.length === 2
      ? over
        ? [`Both played ${eve}`, "Both played"]
        : [`Both play ${eve}`, "Both play"]
      : played.length === 1
        ? [`${played[0].name} ${over ? "played" : "play"} ${eve}`, `${played[0].code} ${over ? "played" : "play"} ${eve}`]
        : over
          ? [`Neither played ${eve}`, "Neither played"]
          : [`Neither plays ${eve}`, "Neither plays"];
  const steps = waterfall(game, breakdown, detail).rows.map(
    (row): WhyStep => ({
      key: row.key,
      label: row.label,
      notes: row.key === "rest" ? rest : row.sub ? [row.sub] : [],
      points: row.value * sign || 0,
    }),
  );
  if (!steps.some((step) => step.key === "rest")) {
    const at = steps.findIndex((step) => step.key === "absences");
    steps.splice(at < 0 ? steps.length : at, 0, { key: "rest", label: "Rest", notes: rest, points: 0 });
  }
  const final = game.status === "final" && game.homeScore !== null && game.awayScore !== null;
  const spread = game.marketLine?.homeSpread ?? null;
  return {
    pair,
    steps,
    total: breakdown.total,
    spread: impliedSpread(source.expectedMargin, source.homeWinProbability),
    landed: final ? (game.homeScore as number) - (game.awayScore as number) : null,
    market: final && game.forecast && spread !== null ? -spread : null,
    hill: game.forecast !== null,
  };
}

/** `inline` prints a step's words beside its bar, `stacked` above it with the points at the right. */
type Mode = "inline" | "stacked";

export type WhyRow = {
  key: string;
  label: string;
  note: string;
  /** Pixels from the chart's top: the words' line and the bar. */
  top: number;
  bar: { left: number; width: number; top: number; height: number; color: string; zero: boolean };
  value: { text: string; spot: Spot | null; ink: string | null };
  /** The thin line down to where the next step starts. */
  joint: { pct: number; top: number; height: number } | null;
  strong: boolean;
};

export type WhyLayer = {
  band: Band;
  mode: Mode;
  height: number;
  rows: WhyRow[];
  /** The even line behind the steps. */
  even: { top: number; height: number };
  hill: {
    top: number;
    height: number;
    total: { text: string; spot: Spot; top: number };
    landed: { text: string; pct: number; spot: Spot; top: number; line: { top: number; height: number } } | null;
    ticks: Array<{ pct: number; text: string }>;
    tickTop: number;
    market: { text: string; pct: number; spot: Spot; top: number; mark: number } | null;
  } | null;
};

export type WhyChart = { reach: number; transform: string; layers: WhyLayer[] };

const SPEC = {
  inline: { row: 44, label: 2, bar: 3, thick: 20, text: 15, small: 13, landed: 6, total: 36, hill: 64, tall: 140 },
  stacked: { row: 48, label: 0, bar: 22, thick: 14, text: 15, small: 13, landed: 3, total: 28, hill: 52, tall: 110 },
} as const;
const BANDS = bands([0, 480, 640, 680, 1024], 280, 1312);

const round1 = (value: number) => Math.round(value * 10) / 10;

export function whyChart(input: WhyInput): WhyChart {
  const { pair, steps, spread, landed, market } = input;
  const total = round1(input.total);
  let sum = 0;
  const falls = steps.map((step) => {
    const from = sum;
    sum = round1(sum + step.points);
    return { step, from, to: sum, points: round1(step.points) };
  });
  const far = Math.max(
    Math.abs(total) + 2.5 * spread,
    ...falls.map((fall) => Math.abs(fall.to) + 4),
    landed === null ? 0 : Math.abs(landed) + 4,
    market === null ? 0 : Math.abs(market) + 2,
  );
  const reach = Math.max(25, Math.ceil(far / 5) * 5);
  const pct = (value: number) => ((value + reach) / (2 * reach)) * 100;
  const team = (value: number) => (value > 0 ? pair.home : pair.away);

  const layerOf = (band: Band, mode: Mode): WhyLayer | null => {
    const spec = SPEC[mode];
    const spans = (spot: Spot) => band.widths.map((width) => spanOf(spot, width, 0));
    const rowOf = (fall: { label: string; notes: string[]; from: number; to: number; points: number; key: string }, index: number, strong = false): WhyRow | null => {
      const { from, to, points } = fall;
      const zero = Math.abs(points) < 0.05;
      const top = index * spec.row;
      const label = textWidth(fall.label, spec.text, strong ? 700 : 400);
      const text = strong ? byText(points, pair) : zero ? "0" : `${team(points).code} ${Math.abs(points).toFixed(1)}`;
      const wide = textWidth(text, spec.text, 700);
      const bar = {
        left: Math.min(pct(from), pct(to)),
        width: Math.abs(pct(to) - pct(from)),
        top: top + spec.bar,
        height: spec.thick,
        color: zero ? "#111111" : team(points).color,
        zero,
      };
      const base = { key: fall.key, label: fall.label, top: top + spec.label, bar, joint: null, strong };
      // The longest note that leaves the value its place: beside the bar's moving end, or in
      // stacked mode at the right. Only then beside the other end, or on the bar itself.
      const notes = [...fall.notes, ""].map((note) => ({ note, words: label + (note ? 8 + textWidth(note, spec.small) : 0) }));
      if (mode === "stacked") {
        const fit = notes.find(({ words }) => words + 12 + wide <= band.widths[0]);
        return fit ? { ...base, note: fit.note, value: { text, spot: null, ink: null } } : null;
      }
      const ahead = zero || points > 0;
      const spots: Array<{ spot: Spot; ink: string | null }> = [
        { spot: { pct: pct(to), px: ahead ? 9 : -9, width: wide, align: ahead ? "left" : "right" }, ink: null },
        { spot: { pct: pct(from), px: ahead ? -9 : 9, width: wide, align: ahead ? "right" : "left" }, ink: null },
        { spot: { pct: pct(to), px: ahead ? -8 : 8, width: wide, align: ahead ? "right" : "left" }, ink: zero ? null : team(points).ink },
      ];
      for (const { spot, ink } of spots) {
        for (const { note, words } of notes) {
          const fits = spans(spot).every(([x0, x1], i) => {
            const width = band.widths[i];
            const [b0, b1] = [(bar.left / 100) * width, ((bar.left + bar.width) / 100) * width];
            const beside = ink ? x0 >= b0 + 6 && x1 <= b1 - 6 : x1 <= b0 - 6 || x0 >= b1 + 6;
            return beside && Math.min(x0, b0) >= words + 12;
          });
          if (fits) return { ...base, note, value: { text, spot, ink } };
        }
      }
      return null;
    };

    const list = falls.map(({ step, ...fall }) => ({ ...fall, label: step.label, notes: step.notes, key: step.key }));
    const rows = list.map((fall, i) => rowOf(fall, i));
    if (!input.hill) rows.push(rowOf({ key: "total", label: "Together", notes: [], from: 0, to: total, points: total }, rows.length, true));
    if (rows.some((row) => row === null)) return null;
    const drawn = rows as WhyRow[];
    const end = drawn.length * spec.row;

    // Joints: from each bar down to the next in inline mode; stacked words would cross them.
    if (mode === "inline") {
      falls.forEach((fall, i) => {
        if (i + 1 < drawn.length) drawn[i].joint = { pct: pct(fall.to), top: drawn[i].bar.top + spec.thick, height: spec.row - spec.thick };
      });
    }
    if (!input.hill) {
      return { band, mode, height: end, rows: drawn, even: { top: spec.bar, height: end - spec.bar }, hill: null };
    }
    const last = drawn[falls.length - 1];
    const lastEnd = last.bar.top + spec.thick;
    last.joint = { pct: pct(total), top: lastEnd, height: end + spec.total - 2 - lastEnd };

    const hillTop = end + spec.hill;
    const base = hillTop + spec.tall;
    const size = mode === "inline" ? 15 : 14;
    const landedPct = landed === null ? null : pct(landed);
    const nearLanded = (spot: Spot, air: number) =>
      landedPct !== null && spans(spot).some(([x0, x1], i) => (landedPct / 100) * band.widths[i] > x0 - air && (landedPct / 100) * band.widths[i] < x1 + air);

    const totalText = byText(total, pair);
    const totalWidth = textWidth(totalText, size, 700) + 10;
    const totalSpots: Spot[] = [{ pct: pct(total), px: 0, width: totalWidth, align: "center" }];
    if (landed !== null && landedPct !== null) {
      const away = total <= landed ? -1 : 1;
      for (const side of [away, -away]) totalSpots.push({ pct: landedPct, px: side * (totalWidth / 2 + 5), width: totalWidth, align: "center" });
    }
    const totalSpot = totalSpots.find((spot) => !nearLanded(spot, 2)) ?? totalSpots[0];

    let landedMark: NonNullable<WhyLayer["hill"]>["landed"] = null;
    if (landed !== null && landedPct !== null) {
      const places = (["name", "code"] as const).flatMap((form) => {
        const text = byText(landed, pair, true, form);
        const width = textWidth(text, size, 700) + 5 + textWidth("final", size);
        return (["left", "right"] as const).map((align) => ({ text, spot: { pct: landedPct, px: align === "left" ? 10 : -10, width, align } satisfies Spot }));
      });
      const jointClear = (spot: Spot) =>
        spans(spot).every(([x0, x1], i) => (pct(total) / 100) * band.widths[i] < x0 - 4 || (pct(total) / 100) * band.widths[i] > x1 + 4);
      const beside = (spot: Spot) => !nearLanded(spot, 6);
      const place = places.find((one) => beside(one.spot) && jointClear(one.spot)) ?? places.find((one) => beside(one.spot)) ?? places[0];
      const top = end + spec.landed;
      landedMark = { ...place, pct: landedPct, top, line: { top: top + 4, height: base - top - 4 } };
    }

    const marketPct = market === null ? null : pct(market);
    const marketText = market === null ? "" : `Market, ${Math.abs(market) < 0.25 ? "even" : byText(market, pair)}`;
    const away = (value: number, air: number) =>
      marketPct === null || band.widths.every((width) => (Math.abs(value - marketPct) / 100) * width > air);
    const step = reach > 45 && band.from < 480 ? 20 : 10;
    const ticks = away(50, 24) ? [{ pct: 50, text: "Even" }] : [];
    for (let value = step; value < reach; value += step) {
      for (const sign of [-1, 1]) {
        const at = pct(sign * value);
        if (away(at, 17) && band.widths.every((width) => (at / 100) * width > 10 && (1 - at / 100) * width > 10)) ticks.push({ pct: at, text: String(value) });
      }
    }
    return {
      band,
      mode,
      height: base + (market === null ? 26 : 50),
      rows: drawn,
      even: { top: spec.bar, height: hillTop - spec.bar },
      hill: {
        top: hillTop,
        height: spec.tall,
        total: { text: totalText, spot: totalSpot, top: end + spec.total },
        landed: landedMark,
        ticks,
        tickTop: base + 7,
        market:
          marketPct === null
            ? null
            : {
                text: marketText,
                pct: marketPct,
                spot: { pct: marketPct, px: 0, width: textWidth(marketText, 13), align: "center" },
                top: base + 28,
                mark: base + 4,
              },
      },
    };
  };

  const layers = BANDS.map((band): WhyLayer => {
    const layer = (band.from >= 480 ? layerOf(band, "inline") : null) ?? layerOf(band, "stacked");
    if (!layer) throw new Error("A step's name and points alone always fit a 280 px column.");
    return layer;
  });
  return { reach, transform: bellTransform(total, spread, reach), layers };
}

/** The steps in words, for a reader who cannot see them: one line each, then the sum and the result. */
export function whyLines(input: WhyInput): string[] {
  const { pair, steps, total, landed, market } = input;
  const lines = steps.map((step) => {
    const note = step.notes[0] ? ` (${step.notes[0]})` : "";
    return `${step.label}${note}: ${Math.abs(step.points) < 0.05 ? "0" : byText(step.points, pair)}`;
  });
  lines.push(`Together: ${byText(total, pair)}`);
  if (landed !== null) lines.push(`Final: ${byText(landed, pair, true)}`);
  if (market !== null) lines.push(`Market: ${byText(market, pair)}`);
  return lines;
}
