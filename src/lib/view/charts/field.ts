// The chance field: two teams share a game's time, and the white line between them is the
// chance. The visitors' color fills down from the top, the home team's up from the bottom, so
// the more of a team's color, the better its chance. Pure geometry: paths in a 1000 x 1000 box
// that stretches to any size, and the words that fit on it at every width.

import { favoriteIn } from "@/lib/view/card";
import { clockAbout, clockAt, periodBreaks, periodCount, periodName, periodStart } from "@/lib/view/charts/clock";
import { chanceAt, momentAt, packFlow } from "@/lib/view/charts/moment";
import { bands, gameEdge, overlap, spanOf, type Band, type Box, type Spot } from "@/lib/view/charts/place";
import type { ChartPair, ChartTeam } from "@/lib/view/charts/team";
import { textWidth } from "@/lib/view/charts/text";
import type { ChancePoint, GameFlow, GameSecond } from "@/lib/view/game-flow-types";

/** Every path below is drawn in a box this wide and high, stretched to the chart. */
export const BOX = 1000;

const at = (value: number) => String(Math.round(value * 10) / 10);

/**
 * Drops points a reader could not see: any that lies within `tolerance` (box units) of the
 * straight line between its kept neighbors (Ramer, Douglas and Peucker).
 */
export function thin(points: ReadonlyArray<readonly [number, number]>, tolerance: number): Array<readonly [number, number]> {
  if (points.length < 3 || tolerance <= 0) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    let worst = tolerance;
    let index = -1;
    for (let i = a + 1; i < b; i += 1) {
      const share = dx === 0 ? 0 : (points[i][0] - ax) / dx;
      const off = Math.abs(points[i][1] - (ay + dy * share));
      if (off > worst) {
        worst = off;
        index = i;
      }
    }
    if (index > 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

export type FieldShape = {
  /** Where the line ends, 0 to 1000: the whole box for a final. */
  end: number;
  /** The home chance at the end, as a height from the top, 0 to 1000. */
  endY: number;
  /** The visitors' area; the home team fills the rest of the played time behind it. */
  away: string;
  line: string;
  /** Period breaks as shares of the width, 0 to 1000. */
  breaks: number[];
};

export function fieldShape(flow: Pick<GameFlow, "chance" | "length" | "now">, tolerance = 0): FieldShape {
  const x = (t: GameSecond) => (t / flow.length) * BOX;
  const y = (home: number) => (1 - Math.min(1, Math.max(0, home))) * BOX;
  const points = flow.chance.length > 0 ? flow.chance : [{ t: 0, home: 0.5 }];
  const drawn = thin(points.map((point) => [x(point.t), y(point.home)] as const), tolerance);
  const run = drawn.map(([px, py]) => `${at(px)} ${at(py)}`).join("L");
  const [endX, endY] = drawn[drawn.length - 1];
  return {
    end: endX,
    endY,
    away: `M0 0L${run}V0Z`,
    line: `M${run}`,
    breaks: periodBreaks(flow.length).map(x),
  };
}

export type Settled = { t: GameSecond; winner: "away" | "home" };

/**
 * When a final's winner became the favorite and stayed it to the end; null while a game is
 * live, when the winner was the favorite from the tip on, or when the line does not say.
 */
export function favoredForGood(flow: GameFlow): Settled | null {
  if (!flow.final || flow.chance.length < 3) return null;
  const last = flow.scores[flow.scores.length - 1];
  if (!last || last.away === last.home) return null;
  const winner = last.home > last.away ? "home" : "away";
  const favorite = (point: ChancePoint) => (point.home >= 0.5 ? "home" : "away");
  let turn = 0;
  for (let i = 1; i < flow.chance.length; i += 1) if (favorite(flow.chance[i]) !== favorite(flow.chance[i - 1])) turn = i;
  // A turn at the very end is the result, not a moment before it.
  return turn > 0 && flow.chance[turn].t < flow.now && favorite(flow.chance[turn]) === winner ? { t: flow.chance[turn].t, winner } : null;
}

/** The two sizes of the big field: the game page's, and the shorter one that leads a day. */
export type FieldSize = "game" | "lead";

type FieldSpec = {
  /** The field's height in px. */
  height: number;
  /** A team name: size, line height, and how far it stands from the top or bottom. */
  name: { size: number; line: number; inset: number };
  /** "Even". */
  even: { size: number; line: number };
  /** Room for "favored for good", or not. */
  note: boolean;
};

/** One spec for each band of `FIELD_BANDS`. */
const SPECS: Record<FieldSize, readonly FieldSpec[]> = (() => {
  const phone = { name: { size: 14, line: 18, inset: 8 }, even: { size: 13, line: 18 }, note: false };
  const middle = { name: { size: 15, line: 20, inset: 9 }, even: { size: 13, line: 18 }, note: true };
  const desktop = { name: { size: 18, line: 24, inset: 10 }, even: { size: 15, line: 20 }, note: true };
  const sizes = (heights: number[]) => [phone, phone, phone, middle, desktop, desktop, desktop, desktop].map((spec, i) => ({ ...spec, height: heights[i] }));
  return { game: sizes([150, 150, 160, 210, 270, 300, 300, 300]), lead: sizes([150, 150, 160, 190, 220, 232, 232, 232]) };
})();

export const FIELD_BANDS: readonly Band[] = bands([0, 375, 480, 640, 1024, 1280, 1600, 1930], 320);

export function fieldHeights(size: FieldSize): Array<[Band, number]> {
  return FIELD_BANDS.map((band, i) => [band, SPECS[size][i].height]);
}

export type FieldWord = {
  text: string;
  spot: Spot;
  /** Pixels from the top of the field. */
  top: number;
  size: number;
  line: number;
  ink: string;
};

export type FieldNote = {
  title: string;
  clock: string;
  spot: Spot;
  /** Pixels from the field's top; null when it has no room on the field and stands above it. */
  top: number | null;
  ink: string;
  /** The white rule that ties the note to its moment. */
  rule: { pct: number; top: number; height: number };
};

export type PeriodLabel = { name: string; score: string; spot: Spot };

export type FieldLayer = {
  band: Band;
  height: number;
  names: FieldWord[];
  even: FieldWord | null;
  note: FieldNote | null;
  periods: PeriodLabel[];
  /** Pixels free between the last period's label and the content's right edge, at the band's tightest. */
  periodRoom: number;
};

const GRAY = "#636363";
/** Clear air between a label's box and the line it must not touch. */
const AIR = 5;

/** What lies under a patch of the field: one team, time not yet played, or a mix. */
type Ground = "away" | "home" | "open" | null;

/** The line's highest and lowest point in each of many thin columns, so no spike slips between two samples. */
function columns(flow: GameFlow) {
  const count = 480;
  const packed = packFlow(flow);
  const top = new Float64Array(count).fill(1);
  const bottom = new Float64Array(count).fill(0);
  const mark = (column: number, chance: number) => {
    if (column < 0 || column >= count) return;
    top[column] = Math.min(top[column], 1 - chance);
    bottom[column] = Math.max(bottom[column], 1 - chance);
  };
  for (let i = 0; i <= count; i += 1) {
    const t = (i / count) * flow.length;
    if (t > flow.now) break;
    const chance = chanceAt(packed, t);
    mark(i, chance);
    mark(i - 1, chance);
  }
  for (const point of flow.chance) mark(Math.min(count - 1, Math.floor((point.t / flow.length) * count)), point.home);
  const played = (flow.now / flow.length) * count;
  /** The ground under a box, in shares of the width and pixels of a field this high. `dot` is the share the "now" dot takes on either side. */
  return (x0: number, x1: number, y0: number, y1: number, height: number, dot: number): Ground => {
    const a = Math.max(0, Math.floor(x0 * count));
    const b = Math.min(count - 1, Math.ceil(x1 * count) - 1);
    if (!flow.final) {
      if ((x0 - dot) * count >= played) return "open";
      if ((x1 + dot) * count > played) return null;
    }
    let highest = 1;
    let lowest = 0;
    for (let i = a; i <= b; i += 1) {
      highest = Math.min(highest, top[i]);
      lowest = Math.max(lowest, bottom[i]);
    }
    if (highest * height >= y1 + AIR) return "away";
    if (lowest * height <= y0 - AIR) return "home";
    return null;
  };
}

const boxOf = (spot: Spot, top: number, line: number, width: number, edge: number): Box => {
  const [x0, x1] = spanOf(spot, width, edge);
  return { x0, x1, y0: top, y1: top + line };
};

/** Where this game's words may start: the content column (see `gameEdge`). */
export const flowEdge = (flow: Pick<GameFlow, "length">) => gameEdge(periodStart(1) / flow.length);

/** Everything written on a field and under it, for each band of widths. */
export function fieldLayers(flow: GameFlow, pair: ChartPair, size: FieldSize): FieldLayer[] {
  const ground = columns(flow);
  const edgeAt = flowEdge(flow).at;
  const breaks = periodBreaks(flow.length).map((t) => t / flow.length);
  const played = flow.now / flow.length;
  const settled = favoredForGood(flow);
  const ink = (on: Ground) => (on === "away" ? pair.away.ink : on === "home" ? pair.home.ink : GRAY);

  /** `clear`: keep the visitors' name off the white rule of a note that stands above the field. */
  const layer = (band: Band, index: number, clear: boolean): FieldLayer => {
    const spec = SPECS[size][index];
    const { height } = spec;
    const rule = spec.note && settled ? settled.t / flow.length : null;
    /** Where a box may lie, in shares of the width, for all widths between each two checked ones. */
    const sweep = (spot: Spot): Array<{ x0: number; x1: number; air: number }> => {
      const at = band.widths.map((width) => {
        const [x0, x1] = spanOf(spot, width, edgeAt(width));
        return { x0: x0 / width, x1: x1 / width, air: 6 / width };
      });
      return at.slice(1).map((b, i) => ({ x0: Math.min(at[i].x0, b.x0), x1: Math.max(at[i].x1, b.x1), air: at[i].air }));
    };
    const meets = (x: number, { x0, x1, air }: { x0: number; x1: number; air: number }) => x > x0 - air && x < x1 + air;
    const crossed = (spot: Spot) => sweep(spot).some((span) => breaks.some((x) => meets(x, span)));
    const onRule = (spot: Spot) => rule !== null && sweep(spot).some((span) => meets(rule, span));
    /** The one ground a box stands on at every width of the band, or null. */
    const groundOf = (spot: Spot, top: number, line: number): Ground => {
      const on = sweep(spot).map(({ x0, x1, air }) => ground(x0, x1, top, top + line, height, 2 * air));
      return on.every((one) => one === on[0]) ? on[0] : null;
    };

    // Each team's name on its own color, as far left as the color has room for it. A phone
    // prints a long name as its code; any width does when the full name fits nowhere.
    const name = (team: ChartTeam, side: "away" | "home"): FieldWord | null => {
      const top = side === "away" ? spec.name.inset : height - spec.name.inset - spec.name.line;
      const long = band.from < 480 && team.name.length > 9;
      for (const text of long ? [team.code] : [team.name, team.code]) {
        const width = textWidth(text, spec.name.size, 700);
        const spots = Array.from({ length: 96 }, (_, pct): Spot => ({ pct, px: 0, width, align: "left" }));
        const spot = spots.find(
          (candidate) =>
            band.widths.every((w) => spanOf(candidate, w, edgeAt(w))[1] < Math.min(played * w, w - edgeAt(w)) - 14) &&
            !crossed(candidate) &&
            !(clear && side === "away" && onRule(candidate)) &&
            groundOf(candidate, top, spec.name.line) === side,
        );
        if (spot) return { text, spot, top, size: spec.name.size, line: spec.name.line, ink: team.ink };
      }
      return null;
    };
    const names = [name(pair.away, "away"), name(pair.home, "home")].filter((word) => word !== null);
    const taken = (width: number, edge: number): Box[] => names.map((word) => boxOf(word.spot, word.top, word.line, width, edge));

    // "Even" by the middle line at the content's right edge, or as little to the left of it as
    // clears every period line.
    const middle = height / 2;
    const evenWidth = textWidth("Even", spec.even.size);
    const evenBox = (place: { spot: Spot; top: number }, width: number, edge: number) => boxOf(place.spot, place.top, spec.even.line, width, edge);
    const evenPlaces = Array.from({ length: 22 }, (_, i) => i * 8).flatMap((after) =>
      [middle + 3, middle - spec.even.line - 3].map((top) => ({
        top,
        spot: { pct: 100, px: 0, width: evenWidth, align: "right", after } satisfies Spot,
      })),
    );
    const evenAt = evenPlaces.find(
      (place) =>
        !crossed(place.spot) &&
        !onRule(place.spot) &&
        groundOf(place.spot, place.top, spec.even.line) !== null &&
        band.widths.every((width) => !taken(width, edgeAt(width)).some((other) => overlap(evenBox(place, width, edgeAt(width)), other))),
    );
    const even: FieldWord | null = evenAt
      ? {
          text: "Even",
          spot: evenAt.spot,
          top: evenAt.top,
          size: spec.even.size,
          line: spec.even.line,
          ink: ink(groundOf(evenAt.spot, evenAt.top, spec.even.line)),
        }
      : null;

    // The moment the winner became the favorite for good, beside its white rule: first on the
    // winner's own color, which lies below the middle for the home team; above the field when
    // no color has room for it.
    let note: FieldNote | null = null;
    if (spec.note && settled) {
      const title = `${pair[settled.winner].name} favored for good`;
      const clock = flow.detail === "scores" ? clockAt(settled.t, flow.length) : clockAbout(settled.t, flow.length);
      const width = Math.max(textWidth(title, 15, 700), textWidth(clock, 15));
      const pct = (settled.t / flow.length) * 100;
      const reach = Math.min(74, middle - 14);
      const own = settled.winner === "home";
      const places = [own, !own].flatMap((below) =>
        (["left", "right"] as const).map((align) => ({
          below,
          spot: { pct, px: align === "left" ? 12 : -12, width, align, free: true } satisfies Spot,
          top: below ? middle + reach - 40 : middle - reach,
        })),
      );
      const place = places.find((one) => {
        const on = groundOf(one.spot, one.top, 40);
        if ((on !== "away" && on !== "home") || crossed(one.spot)) return false;
        return band.widths.every((w) => {
          const edge = edgeAt(w);
          const box = boxOf(one.spot, one.top, 40, w, edge);
          const beside = one.spot.align === "left" ? box.x0 >= (pct / 100) * w + 11 : box.x1 <= (pct / 100) * w - 11;
          const others = taken(w, edge).concat(evenAt ? [evenBox(evenAt, w, edge)] : []);
          return beside && !others.some((other) => overlap(box, other));
        });
      });
      note = place
        ? {
            title,
            clock,
            spot: place.spot,
            top: place.top,
            ink: ink(groundOf(place.spot, place.top, 40)),
            rule: { pct, top: place.below ? middle : middle - reach, height: reach },
          }
        : {
            title,
            clock,
            spot: { pct, px: 0, width: textWidth(title, 15, 700) + 10 + textWidth(clock, 15), align: pct > 50 ? "right" : "left", free: true },
            top: null,
            ink: "#111111",
            rule: { pct, top: 0, height: middle },
          };
    }

    const periods = periodLabels(flow, band, edgeAt);
    const last = periods[periods.length - 1].spot;
    const periodRoom = Math.min(...band.widths.map((w) => w - edgeAt(w) - spanOf(last, w, edgeAt(w))[1]));
    if (!clear && note?.top === null && names.some((word) => word.top < middle - 40 && onRule(word.spot))) {
      return layer(band, index, true);
    }
    return { band, height, names, even, note, periods, periodRoom };
  };
  return FIELD_BANDS.map((band, index) => layer(band, index, false));
}

/** The points of each period alone, for a game without a chance line. */
export function periodLayers(flow: GameFlow): Array<Pick<FieldLayer, "band" | "periods">> {
  const edgeAt = flowEdge(flow).at;
  return FIELD_BANDS.map((band) => ({ band, periods: periodLabels(flow, band, edgeAt) }));
}

/**
 * The points of each period, at its start. When a narrow chart has no room for all of them
 * the last overtime starts a little before its own stretch, then the quarters lose their names,
 * which their places tell, then the overtimes theirs, and at last the overtimes join into one count.
 */
function periodLabels(flow: GameFlow, band: Band, edgeAt: (width: number) => number): PeriodLabel[] {
  const phone = band.from < 640;
  const size = phone ? 13 : 15;
  const count = periodCount(flow.length);
  const label = (name: string, score: string, start: GameSecond): PeriodLabel => ({
    name,
    score,
    spot: {
      pct: (start / flow.length) * 100,
      px: start === 0 ? 0 : phone ? 6 : 12,
      width: textWidth(name, size) + (name && score ? 4 : 0) + textWidth(score, size, 700),
      align: "left",
      free: start > 0,
    },
  });
  const scoreOf = (index: number) => {
    const points = flow.periods[index];
    return points ? `${points.away}–${points.home}` : "";
  };
  const all = Array.from({ length: count }, (_, i) => label(periodName(i), scoreOf(i), periodStart(i)));
  const bare = all.map((entry, i) => label(scoreOf(i) ? "" : periodName(i), scoreOf(i), periodStart(i)));
  const named = all.map((entry, i) => (i < 4 ? bare[i] : entry));
  const overtimes = count > 4 ? [label(count === 5 ? "OT" : `${count - 4} OT`, "", periodStart(4))] : [];
  const fits = (labels: PeriodLabel[], early = 0) =>
    band.widths.every((width) => {
      const edge = edgeAt(width);
      const spans = labels.map((entry) => spanOf(entry.spot, width, edge));
      const starts = labels.every(
        (entry, i) => i === 0 || spans[i][0] >= (entry.spot.pct / 100) * width - (i > 3 && i === labels.length - 1 ? early * entry.spot.width : 0),
      );
      return starts && spans.every(([, x1], i) => i === spans.length - 1 || x1 + 6 <= spans[i + 1][0]);
    });
  return (
    [0, 0.6].map((early) => fits(all, early) && all).find(Boolean) ||
    [0, 0.7].map((early) => fits(named, early) && named).find(Boolean) ||
    [0, 0.6].map((early) => fits(bare, early) && bare).find(Boolean) ||
    [[...all.slice(0, 4), ...overtimes], [...bare.slice(0, 4), ...overtimes]].find((labels) => fits(labels)) ||
    bare.slice(0, 4)
  );
}

/** The whole chart in words, for a reader who cannot see it. */
export function flowSummary(flow: GameFlow, pair: ChartPair): string {
  const packed = packFlow(flow);
  const favorite = (chance: number) => {
    const favored = favoriteIn(chance);
    return favored ? `${pair[favored.side].name} ${favored.percent}%` : "even";
  };
  const score = (away: number, home: number) => `${pair.away.name} ${away}, ${pair.home.name} ${home}`;
  const parts = [`Chance to win through the game. Before the tip: ${favorite(chanceAt(packed, 0))}.`];
  for (let i = 1; i < periodCount(flow.length); i += 1) {
    if (periodStart(i) >= flow.now) break;
    const moment = momentAt(packed, periodStart(i));
    parts.push(`After the ${periodName(i - 1)}: ${score(moment.away, moment.home)}, ${favorite(moment.chance)}.`);
  }
  const settled = favoredForGood(flow);
  if (settled) {
    const when = flow.detail === "scores" ? clockAt(settled.t, flow.length) : clockAbout(settled.t, flow.length);
    parts.push(`${pair[settled.winner].name} favored for good from ${when}.`);
  }
  const end = momentAt(packed, flow.now);
  parts.push(
    flow.final
      ? `Final: ${score(end.away, end.home)}.`
      : `Now, ${end.clock}: ${score(end.away, end.home)}, ${favorite(end.chance)}.`,
  );
  return parts.join(" ");
}
