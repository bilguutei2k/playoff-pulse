// The score margin through a game, in ink: above the line the visitors lead, below it the
// home team. A stepped line, because a score changes all at once.

import { clockAbout, clockAt, periodBreaks } from "@/lib/view/charts/clock";
import { BOX, FIELD_BANDS, flowEdge } from "@/lib/view/charts/field";
import { spanOf, type Band, type Spot } from "@/lib/view/charts/place";
import type { ChartPair } from "@/lib/view/charts/team";
import { textWidth } from "@/lib/view/charts/text";
import type { GameFlow } from "@/lib/view/game-flow-types";

/** Pixels a point, the most the curve may stand high, and a label's row; one for each field band. */
const SPECS = [
  { point: 2.6, most: 62, row: 20, size: 13, clock: false },
  { point: 2.6, most: 62, row: 20, size: 13, clock: false },
  { point: 3, most: 72, row: 20, size: 13, clock: false },
  { point: 3.8, most: 92, row: 24, size: 15, clock: true },
  { point: 4.8, most: 112, row: 24, size: 15, clock: true },
  { point: 5.4, most: 126, row: 24, size: 15, clock: true },
  { point: 5.4, most: 126, row: 24, size: 15, clock: true },
  { point: 5.4, most: 126, row: 24, size: 15, clock: true },
] as const;

export type MarginLabel = { text: string; clock: string; spot: Spot; side: "away" | "home" };

export type MarginLayer = {
  band: Band;
  /** The curve's height in px; the label rows above and below come on top of it. */
  height: number;
  row: number;
  labels: MarginLabel[];
  /** "Tied" by the middle line at the right: pixels from the figure's top, or null when it has no room. */
  tied: number | null;
};

export type MarginCurve = {
  /** The most either side led by, in points. The curve's box runs from -away to +home. */
  away: number;
  home: number;
  line: string;
  fill: string;
  breaks: number[];
  layers: MarginLayer[];
};

const at = (value: number) => String(Math.round(value * 10) / 10);

export function marginCurve(flow: GameFlow, pair: ChartPair): MarginCurve {
  const lead = (point: { away: number; home: number }) => point.away - point.home;
  const most = (sign: 1 | -1) => Math.max(0, ...flow.scores.map((point) => sign * lead(point)));
  // A game still level gets a point of room on each side, so the line has a box to stand in.
  const level = flow.scores.every((point) => lead(point) === 0);
  const away = level ? 1 : most(1);
  const home = level ? 1 : most(-1);
  const x = (t: number) => (t / flow.length) * BOX;
  const line =
    flow.scores.reduce((path, point, i) => (i === 0 ? `M${at(x(point.t))} ${-lead(point)}` : `${path}H${at(x(point.t))}V${-lead(point)}`), "") +
    `H${at(x(flow.now))}`;

  const edgeAt = flowEdge(flow).at;
  const layers = FIELD_BANDS.map((band, index): MarginLayer => {
    const spec = SPECS[index];
    const point = Math.min(spec.point, spec.most / (away + home));
    const height = (away + home) * point;
    const base = spec.row + away * point;
    const labels = level
      ? []
      : ([1, -1] as const).flatMap((sign): MarginLabel[] => {
          const lead_ = most(sign);
          if (lead_ < 1) return [];
          const when = flow.scores.find((entry) => sign * lead(entry) === lead_);
          const side = sign > 0 ? "away" : "home";
          const text = `${pair[side].name} by ${lead_}`;
          const t = when?.t ?? 0;
          const clock = !spec.clock ? "" : flow.final && t >= flow.now ? "final" : flow.detail === "scores" ? clockAt(t, flow.length) : clockAbout(t, flow.length);
          const width = textWidth(text, spec.size, 700) + (clock ? 8 + textWidth(clock, spec.size) : 0);
          return [{ text, clock, side, spot: { pct: (t / flow.length) * 100, px: 0, width, align: "center", free: true } }];
        });

    // "Tied" names the middle line on the side the score is not on, if no other label is there.
    const line_ = spec.size === 13 ? 17 : 20;
    const wide = textWidth("Tied", spec.size);
    const side = band.widths.map((width) => {
      const edge = edgeAt(width);
      const from = ((width - edge - wide - 6) / width) * flow.length;
      const to = ((width - edge + 8) / width) * flow.length;
      const before = flow.scores.filter((entry) => entry.t <= from).at(-1);
      const near = [...(before && from <= flow.now ? [before] : []), ...flow.scores.filter((entry) => entry.t > from && entry.t <= to)];
      const below = near.every((entry) => lead(entry) <= 0);
      const above = near.every((entry) => lead(entry) >= 0);
      const top = below ? base - line_ - 2 : above ? base + 2 : null;
      if (top === null) return null;
      const hit = labels.some((label) => {
        const y = label.side === "away" ? 1 : spec.row + height + 3;
        return spanOf(label.spot, width, edge)[1] > width - edge - wide - 8 && y < top + line_ && y + line_ > top;
      });
      return hit ? null : top;
    });
    return { band, height, row: spec.row, labels, tied: side.every((top) => top === side[0]) ? side[0] : null };
  });
  return { away, home, line, fill: `${line}V0H0Z`, breaks: periodBreaks(flow.length).map(x), layers };
}

/** The curve in words. */
export function marginSummary(flow: GameFlow, pair: ChartPair): string {
  const { layers } = marginCurve(flow, pair);
  const labels = layers[layers.length - 1].labels;
  if (labels.length === 0) return "The score margin through the game: level so far.";
  return `The score margin through the game. Biggest leads: ${labels.map((label) => `${label.text}, ${label.clock}`).join("; ")}.`;
}
