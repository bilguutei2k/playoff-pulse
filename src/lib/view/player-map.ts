// The geometry of the scoring map on /players: true shots per 36 minutes across, true shooting
// up, one dot a player. Everything is a share of the plot plus some pixels, so the server can
// print a finished map for every width and CSS only stretches it; where the names go is
// settled per band of widths, exactly, because a place in the plot moves in proportion to its
// width. Display only, no React. Tests: tests/player-map.test.ts.

import { bands, overlap, type Step } from "@/lib/view/charts/place";
import { textWidth } from "@/lib/view/charts/text";
import { mapLeader, pointsPer36, surname, type PlayerRow } from "@/lib/view/player-rows";
import { teamDisplay } from "@/lib/view/teams";

/** A player who has a place on the map. */
export type MapRow = PlayerRow & { trueShots: number; trueShooting: number };

export const onMap = (row: PlayerRow): row is MapRow => row.trueShots !== null && row.trueShooting !== null;

// ---------------------------------------------------------------------------
// Measures, one set a layout
// ---------------------------------------------------------------------------

export type MapSpec = {
  /** The container's width this layout starts at. */
  from: 0 | 640 | 1024 | 1280;
  height: number;
  /** From the map's edges to the plot: room for the axes and for half a dot. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** A dot's radius at 10 minutes a game, and what 38 minutes add. */
  dot: number;
  grow: number;
  /** Names: the type, the team code's, the logo (their line's height), the most at once, how many of the first may stand off on a line, and how far in they start. */
  font: number;
  code: number;
  logo: number;
  names: number;
  lines: number;
  axis: number;
  /** The middle of the row of points-per-36 labels, from the top. */
  curves: number;
  /** Every how many percent the axis is named. */
  yStep: 5 | 10;
  /** How near the pointer must come to a dot. */
  hit: number;
};

/** The same numbers stand in v-players.css (.ply-map); tests/player-map.test.ts holds the two together. */
export const MAP_SPECS: readonly MapSpec[] = [
  { from: 0, height: 400, left: 34, right: 26, top: 24, bottom: 30, dot: 1.8, grow: 2.8, font: 12, code: 10.5, logo: 16, names: 9, lines: 9, axis: 38, curves: 13, yStep: 10, hit: 26 },
  { from: 640, height: 540, left: 56, right: 48, top: 36, bottom: 44, dot: 2.4, grow: 4.2, font: 13, code: 11.5, logo: 18, names: 12, lines: 10, axis: 46, curves: 17, yStep: 5, hit: 28 },
  { from: 1024, height: 620, left: 66, right: 64, top: 40, bottom: 50, dot: 2.7, grow: 4.8, font: 14, code: 12, logo: 20, names: 15, lines: 10, axis: 50, curves: 18, yStep: 5, hit: 30 },
  { from: 1280, height: 700, left: 76, right: 84, top: 44, bottom: 56, dot: 3, grow: 5.4, font: 15, code: 13, logo: 21, names: 19, lines: 10, axis: 54, curves: 18, yStep: 5, hit: 30 },
];

export const specFor = (width: number): MapSpec => MAP_SPECS.findLast((spec) => width >= spec.from) as MapSpec;

/** A dot's size as a share of what minutes can add: 0 at 10 minutes a game, 1 at 38. */
export const minutesShare = (minutes: number | null) => Math.max(0, ((minutes ?? 0) - 10) / 28);

export const dotRadius = (spec: MapSpec, minutes: number | null) => spec.dot + minutesShare(minutes) * spec.grow;

// ---------------------------------------------------------------------------
// The scale
// ---------------------------------------------------------------------------

export type MapScale = { x0: number; x1: number; y0: number; y1: number };

/**
 * Wide enough for every player there is, and never tighter than an ordinary season, so the
 * map of a season's first weeks does not zoom in on a handful of players.
 */
export function mapScale(rows: readonly MapRow[]): MapScale {
  const shots = rows.map((row) => row.trueShots);
  const shooting = rows.map((row) => row.trueShooting);
  return {
    x0: Math.min(10, Math.round(Math.min(...shots) * 10) / 10),
    x1: Math.max(28, Math.ceil(Math.max(...shots) * 5) / 5),
    y0: Math.min(45, Math.floor(Math.min(...shooting))),
    y1: Math.max(72, Math.floor(Math.max(...shooting) * 2) / 2 + 1),
  };
}

const round = (value: number, places = 2) => Number(value.toFixed(places));

/** A share of the plot, 0 at its left edge and 1 at its right. */
export const xShare = (scale: MapScale, shots: number) => (shots - scale.x0) / (scale.x1 - scale.x0);
/** A share of the plot from its top. */
export const yShare = (scale: MapScale, shooting: number) => (scale.y1 - shooting) / (scale.y1 - scale.y0);

const plotHeight = (spec: MapSpec) => spec.height - spec.top - spec.bottom;
const plotWidth = (spec: MapSpec, width: number) => width - spec.left - spec.right;
const yPixel = (scale: MapScale, spec: MapSpec, shooting: number) => spec.top + yShare(scale, shooting) * plotHeight(spec);

const multiples = (step: number, from: number, to: number, first = 0) => {
  const list: number[] = [];
  for (let value = first + step * Math.ceil((from - first) / step); value <= to; value += step) list.push(value);
  return list;
};

/** True shots named along the bottom, every 5. */
export const shotTicks = (scale: MapScale) => multiples(5, scale.x0, scale.x1);

/** True shooting named up the left side: every 5, or 45, 55, 65 where there is less room. None under the curves' row. */
export function shootingTicks(scale: MapScale, spec: MapSpec): number[] {
  return multiples(spec.yStep, scale.y0, scale.y1, 5).filter((value) => yPixel(scale, spec, value) >= spec.curves + 20);
}

// ---------------------------------------------------------------------------
// The curves: equal points per 36 minutes, which is 2 x true shots x true shooting
// ---------------------------------------------------------------------------

/** Every 5 points from 10 to 35, or as far as anyone has got. */
export function curvePoints(rows: readonly MapRow[]): number[] {
  const most = Math.max(35, ...rows.map((row) => pointsPer36(row) as number));
  return multiples(5, 10, most);
}

/** The curves in a box 1000 wide and 1000 tall that is the plot, drawn on past its edges into the map's margins. */
export function curvePath(scale: MapScale, points: number): string {
  const wide = scale.x1 - scale.x0;
  const tall = scale.y1 - scale.y0;
  // The margins are under a fifth of the plot everywhere; a third more on each side covers them.
  const low = Math.max(scale.y0 - tall / 3, 1);
  const start = Math.max(scale.x0 - wide / 3, (50 * points) / (scale.y1 + tall / 3));
  const end = Math.min(scale.x1 + wide / 3, (50 * points) / low);
  const steps = 40;
  return `M${Array.from({ length: steps + 1 }, (_, i) => {
    const shots = start * (end / start) ** (i / steps);
    return `${Math.round(xShare(scale, shots) * 1000)} ${Math.round(yShare(scale, (50 * points) / shots) * 1000)}`;
  }).join("L")}`;
}

export type CurveLabel = { points: number; /** Percent of the plot. */ x: number; unit: string | null };

/** The narrowest container a map is made for. */
const NARROWEST = 320;
const WIDEST = 3840;

/**
 * Each curve named where it enters the map at the top, on the line itself, so the only axis
 * along the bottom is the shots. The last one that has room says what the numbers are.
 */
export function curveLabels(scale: MapScale, spec: MapSpec, points: readonly number[]): CurveLabel[] {
  const at = scale.y1 - ((spec.curves - spec.top) / plotHeight(spec)) * (scale.y1 - scale.y0);
  const narrowest = Math.max(NARROWEST, spec.from);
  const widest = (MAP_SPECS.find(({ from }) => from > spec.from)?.from ?? WIDEST + 1) - 1;
  const place = (value: number, width: number) => spec.left + xShare(scale, (50 * value) / at) * plotWidth(spec, width);
  const labels = points
    .map((value) => ({ points: value, x: round(xShare(scale, (50 * value) / at) * 100), unit: null as string | null }))
    // A curve that enters left of the plot moves out of the map as it widens, one far right as it narrows.
    .filter(({ points: value }) => [narrowest, widest].every((width) => place(value, width) >= 14 && place(value, width) <= width - 14));
  const last = labels[labels.length - 1];
  if (last) {
    const room = narrowest - 6 - place(last.points, narrowest) - 14;
    last.unit = ["points per 36 minutes", "points per 36"].find((text) => textWidth(text, 13) <= room) ?? null;
  }
  return labels;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** A box that hangs from a place in the plot: `f` its share, `x0` and `x1` pixels from there. */
type Hung = { f: number; x0: number; x1: number; y0: number; y1: number };

/** Whether two hung boxes come within `gap` pixels sideways, and touch up and down, at any plot width from `lo` to `hi`. */
function meet(a: Hung, b: Hung, lo: number, hi: number, gap: number, rise = 0): boolean {
  if (a.y0 >= b.y1 + rise || b.y0 >= a.y1 + rise) return false;
  // How far a's place stands right of b's; it grows in proportion to the plot's width.
  const near = (a.f - b.f) * lo;
  const far = (a.f - b.f) * hi;
  return Math.min(near, far) + a.x0 < b.x1 + gap && Math.max(near, far) + a.x1 > b.x0 - gap;
}

export type MapName = {
  id: string;
  name: string;
  teamId: string;
  /** Percent of the plot, then pixels from there: the box's left and top. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  width: number;
  /** A line from the dot straight up or down to a name that stands off: pixels from the dot's middle, top and height. */
  line?: { dy: number; height: number };
};

/** The names of one band of widths: from `from` up to `below`, in container pixels. */
export type NameLayer = {
  from: 0 | Step;
  below: Step | null;
  names: MapName[];
};

/**
 * Who is named, in order: when nobody is filtered out, the player shown above the map, the two
 * best and the worst shooter on it, then the best scorers, though not far down their list: a
 * name says "look here". Otherwise the best scorers.
 */
function namingOrder(shown: readonly MapRow[], everyone: boolean, most: number): MapRow[] {
  const scorers = [...shown].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name));
  if (!everyone) return scorers;
  const shooters = [...shown].sort((a, b) => b.trueShooting - a.trueShooting || (b.minutes ?? 0) - (a.minutes ?? 0));
  const first = [mapLeader(shown), ...shooters.slice(0, 2), shooters[shooters.length - 1]].filter(Boolean) as MapRow[];
  return [...new Set([...first, ...scorers.slice(0, 2 * most)])];
}

/** The line to a name `dy` from its dot's middle: from the dot's edge to 3px off the name. */
function lineOf(dy: number, r: number, height: number): { dy: number; height: number } {
  return dy < 0 ? { dy: dy + height + 3, height: -r - dy - height - 3 } : { dy: r, height: dy - r - 3 };
}

/** The widths names are settled for: closer together on phones, where a few pixels decide. */
const NAME_STEPS = [0, 375, 480, 640, 1024, 1280, 1600, 1930] as const;

/**
 * The names for one layout, true at every container width from `lo` to `hi`: each at the first
 * of eight spots around its dot that touches no other name, dot or label, or for the first few a
 * little farther off, on a line. A name with no room is left out; its dot still answers when
 * pointed at.
 */
export function placeNames(input: {
  /** Everyone on the map: all of them are dots a name must not cover. */
  rows: readonly MapRow[];
  /** Who may be named. */
  shown: readonly MapRow[];
  scale: MapScale;
  curves: readonly CurveLabel[];
  /** Only one team is shown: its code beside every name would say nothing. */
  oneTeam: boolean;
  lo: number;
  hi: number;
}): MapName[] {
  const { rows, shown, scale, oneTeam } = input;
  const spec = specFor(input.lo);
  const lo = plotWidth(spec, input.lo);
  const hi = plotWidth(spec, input.hi);
  const place = (row: MapRow) => ({ f: xShare(scale, row.trueShots), y: yPixel(scale, spec, row.trueShooting), r: dotRadius(spec, row.minutes) });
  const dots = rows.map((row) => {
    const { f, y, r } = place(row);
    return { id: row.id, f, x0: -r, x1: r, y0: y - r, y1: y + r };
  });
  // The dots by height, so a place is held against the few beside it and not against all of them.
  const BAND = 20;
  const levels = new Map<number, typeof dots>();
  for (const dot of dots) {
    for (let level = Math.floor(dot.y0 / BAND); level <= Math.floor(dot.y1 / BAND); level += 1) {
      const there = levels.get(level);
      if (there) there.push(dot);
      else levels.set(level, [dot]);
    }
  }
  const covers = (box: Hung, rise: number, own: string) => {
    for (let level = Math.floor(box.y0 / BAND); level <= Math.floor(box.y1 / BAND); level += 1) {
      if (levels.get(level)?.some((dot) => dot.id !== own && meet(box, dot, lo, hi, 0, rise))) return true;
    }
    return false;
  };
  const taken: Hung[] = input.curves.map((label) => {
    const half = textWidth(String(label.points), 13, 700) / 2 + 5;
    return { f: label.x / 100, x0: -half, x1: half + (label.unit ? textWidth(label.unit, 13) + 4 : 0), y0: spec.curves - 9, y1: spec.curves + 9 };
  });
  const count = new Map<string, number>();
  for (const row of rows) {
    const key = `${row.teamId} ${surname(row.name)}`;
    count.set(key, (count.get(key) ?? 0) + 1);
  }

  const height = spec.logo;
  const order = namingOrder(shown, shown.length === rows.length, spec.names);
  /** The first few may stand off on a line. */
  const first = new Set(order.slice(0, spec.lines + 4).map((row) => row.id));

  /** Every place a player's name could stand, dots and edges allowing, best first. Names decide among them later. */
  type Place = { name: MapName; box: Hung; line: Hung | null };
  const possible = new Map<string, Place[]>();
  const placesOf = (row: MapRow): Place[] => {
    const known = possible.get(row.id);
    if (known) return known;
    const { f, y, r } = place(row);
    // Two of one team with one surname are told apart by their first names.
    const last = surname(row.name);
    const name = (count.get(`${row.teamId} ${last}`) as number) > 1 ? row.name : last;
    const code = oneTeam ? 0 : spec.logo + 12 + textWidth(teamDisplay(row.teamId).code, spec.code);
    const width = textWidth(name, spec.font, 700) + code + 3;
    const spots: Array<[dx: number, dy: number]> = [
      [r + 8, -height / 2],
      [-r - 8 - width, -height / 2],
      [-width / 2, -r - 6 - height],
      [-width / 2, r + 6],
      [r + 4, -height - 2],
      [r + 4, 2],
      [-r - 4 - width, -height - 2],
      [-r - 4 - width, 2],
    ];
    const beside = spots.length;
    if (first.has(row.id)) {
      for (const away of [16, 28, 40, 54, 70, 88]) {
        for (const dx of [-width / 2, 4 - width, -4]) spots.push([dx, -r - away - height], [dx, r + away]);
      }
    }
    const found = spots.flatMap(([dx, dy], index): Place[] => {
      const box: Hung = { f, x0: dx, x1: dx + width, y0: y + dy, y1: y + dy + height };
      if (spec.left + f * lo + dx < spec.axis || spec.left + f * hi + dx < spec.axis) return [];
      if (spec.left + f * lo + box.x1 > input.lo - 6 || spec.left + f * hi + box.x1 > input.hi - 6) return [];
      if (box.y0 < 2 || box.y1 > spec.height - 24) return [];
      // The type is lower than its line of text: a dot may come 3px into the box from above and below.
      if (covers(box, -3, row.id)) return [];
      const line = index >= beside ? lineOf(dy, r, height) : null;
      const drawn: Hung | null = line && { f, x0: -1, x1: 1, y0: y + line.dy, y1: y + line.dy + line.height };
      if (drawn && covers(drawn, 0, row.id)) return [];
      return [
        {
          box,
          line: drawn,
          name: {
            id: row.id,
            name,
            teamId: row.teamId,
            x: round(f * 100),
            y: round(yShare(scale, row.trueShooting) * 100),
            dx: round(dx, 1),
            dy: round(dy, 1),
            width,
            ...(line ? { line: { dy: round(line.dy, 1), height: round(line.height, 1) } } : {}),
          },
        },
      ];
    });
    possible.set(row.id, found);
    return found;
  };

  /** Names in this order, each at its first place clear of those before it. */
  const settle = (list: readonly MapRow[]): MapName[] => {
    const names: MapName[] = [];
    const held = [...taken];
    const lines: Hung[] = [];
    for (const row of list) {
      if (names.length >= spec.names) break;
      const spot = placesOf(row).find(
        ({ box, line }) =>
          !held.some((other) => meet(box, other, lo, hi, 6, 1) || (line !== null && meet(line, other, lo, hi, 2))) &&
          !lines.some((other) => meet(box, other, lo, hi, 2) || (line !== null && meet(line, other, lo, hi, 4))),
      );
      if (!spot) continue;
      held.push(spot.box);
      if (spot.line) lines.push(spot.line);
      names.push(spot.name);
    }
    return names;
  };

  // Whoever comes first takes the best place, and may shut out a better-known neighbor. So those
  // of the first few who found no place are let choose before the others, when that is worth it:
  // a name counts more the more its player scores, and less the farther off it must stand.
  const scorers = [...shown].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
  const rank = new Map(scorers.map((row, index) => [row.id, index]));
  const worth = (names: readonly MapName[]) =>
    names.reduce((sum, name) => sum + (name.id === order[0].id ? 12 : Math.max(2, 11 - (rank.get(name.id) as number))) - (name.line?.height ?? 0) / 20, 0);
  let list = order;
  let names = settle(list);
  for (let round = 0; round < 2; round += 1) {
    for (const row of scorers.slice(0, spec.lines)) {
      if (names.some((name) => name.id === row.id) || placesOf(row).length === 0) continue;
      const other = [row, ...list.filter((candidate) => candidate.id !== row.id)];
      const settled = settle(other);
      if (worth(settled) > worth(names)) [list, names] = [other, settled];
    }
  }
  return names;
}

export type NamesInput = Pick<Parameters<typeof placeNames>[0], "rows" | "shown" | "scale" | "oneTeam">;

/**
 * One layout of names a band of widths: all of them for the server, which cannot know the
 * window (CSS shows the one that fits), or only the one a known width belongs to.
 */
export function nameLayers(input: NamesInput, width: number | null = null): NameLayer[] {
  return bands(NAME_STEPS, NARROWEST)
    .filter(({ from, below }) => width === null || (width >= from && (below === null || width < below)))
    .map(({ from, below }) => {
      const lo = Math.max(from, NARROWEST);
      const curves = curveLabels(input.scale, specFor(lo), curvePoints(input.rows));
      return { from, below, names: placeNames({ ...input, curves, lo, hi: below === null ? WIDEST : below - 1 }) };
    });
}

/** Container widths that stand for a band, where a tag's cover is checked before the window is known. */
export const layerWidths = ({ from, below }: Pick<NameLayer, "from" | "below">) => {
  const lo = Math.max(from, NARROWEST);
  const hi = below === null ? 2560 : below - 1;
  return [lo, (lo + hi) / 2, hi];
};

// ---------------------------------------------------------------------------
// The player pointed at
// ---------------------------------------------------------------------------

export type MapTag = { name: string; width: number; /** Pixels from the dot's middle to the tag's top. */ dy: number };

const TAG_HEIGHT = 28;

/** The black tag over a dot that has no name beside it; under the dot where the map's top is too near. */
export function tagFor(row: MapRow, scale: MapScale, spec: MapSpec): MapTag {
  const r = dotRadius(spec, row.minutes);
  const above = -r - 10 - TAG_HEIGHT;
  const name = surname(row.name);
  return { name, width: textWidth(name, 13, 700) + 20, dy: round(yPixel(scale, spec, row.trueShooting) + above < 2 ? r + 10 : above, 1) };
}

/**
 * The axis figures his own two tags would half cover, in a container this wide: 71.2% stands
 * where 70% does, so 70% steps out while the tag is there.
 */
export function ticksUnder(row: MapRow, scale: MapScale, width: number): { shots: number[]; shooting: number[] } {
  const spec = specFor(width);
  const away = (value: number) => Math.abs(xShare(scale, value) - xShare(scale, row.trueShots)) * plotWidth(spec, width);
  const half = (text: string, weight?: 700) => textWidth(text, 13, weight) / 2;
  const tag = half(row.trueShots.toFixed(1), 700) + 10;
  const y = yPixel(scale, spec, row.trueShooting);
  return {
    shots: shotTicks(scale).filter((value) => away(value) < tag + half(String(value)) + 3),
    // Half the tag's height and half the figure's.
    shooting: shootingTicks(scale, spec).filter((value) => Math.abs(yPixel(scale, spec, value) - y) < TAG_HEIGHT / 2 + 7),
  };
}

/** Past the dot's edge: the ring round the player shown, and the air it needs. */
const RING = 7;

/** The names that would run into the ring round the player aimed at, or into his tag, in a container this wide: they step out while it is there. */
export function inTheWay(names: readonly MapName[], row: MapRow, tag: MapTag | null, scale: MapScale, width: number): Set<string> {
  const spec = specFor(width);
  const plot = plotWidth(spec, width);
  const x = spec.left + xShare(scale, row.trueShots) * plot;
  const y = yPixel(scale, spec, row.trueShooting);
  const ring = dotRadius(spec, row.minutes) + RING;
  const boxes = [{ x0: x - ring, x1: x + ring, y0: y - ring, y1: y + ring }];
  if (tag) {
    const x0 = Math.min(Math.max(4, x - tag.width / 2), width - tag.width - 4);
    boxes.push({ x0, x1: x0 + tag.width, y0: y + tag.dy, y1: y + tag.dy + TAG_HEIGHT });
  }
  const covered = names.filter((name) => {
    if (name.id === row.id) return false;
    const x0 = spec.left + (name.x / 100) * plot + name.dx;
    const y0 = spec.top + (name.y / 100) * plotHeight(spec) + name.dy;
    return boxes.some((box) => overlap({ x0, x1: x0 + name.width, y0, y1: y0 + spec.logo }, box, 0));
  });
  return new Set(covered.map((name) => name.id));
}

/** The player nearest to a point of the map, in pixels from its corner; null when none is within `reach`. */
export function nearest(rows: readonly MapRow[], scale: MapScale, width: number, x: number, y: number, reach: number): MapRow | null {
  const spec = specFor(width);
  const plot = plotWidth(spec, width);
  let best: MapRow | null = null;
  let least = reach * reach;
  for (const row of rows) {
    const distance = (spec.left + xShare(scale, row.trueShots) * plot - x) ** 2 + (yPixel(scale, spec, row.trueShooting) - y) ** 2;
    if (distance < least) {
      least = distance;
      best = row;
    }
  }
  return best;
}
