// Where a chart's words go, settled on the server for every width at once.
//
// A chart stretches with its container, its labels do not. So a label's place is a share of the
// width plus some pixels, held inside the content column by CSS `clamp()`, and each chart lays
// its labels out once per band of widths: within a band the server checks the place at several
// widths, and CSS container queries show the one layout that belongs to the container's width.
// Nothing here measures a browser.

import type { CSSProperties } from "react";

const round = (value: number) => Math.round(value * 100) / 100;

/** Container widths, in pixels, where a chart's layout may change. v-charts.css has a class for each. */
export const STEPS = [375, 480, 640, 680, 1024, 1280, 1340, 1600, 1930] as const;
export type Step = (typeof STEPS)[number];

export type Band = {
  /** The band starts here; 0 for the first. */
  from: 0 | Step;
  /** The next band's start, or null for the last. */
  below: Step | null;
  /** Container widths to check a layout at, narrowest first. */
  widths: number[];
};

/** The widest container a layout is checked at. */
const WIDEST = 3840;
/**
 * The page's gutter grows at these windows. A scrollbar that takes room leaves the page up to
 * 17 px less than the window, so a page this much narrower may already have the wider gutter.
 */
const GUTTERS = [
  { window: 640, gutter: 32 },
  { window: 1024, gutter: 40 },
  { window: 1280, gutter: 64 },
];
const SCROLLBAR = 17;
/** Windows people have and both sides of every gutter's step, checked besides nine widths spread over a band. */
const COMMON = [
  ...[360, 390, 414, 430, 768, 820, 1366, 1440, 1512, 1728, 1920, 2560],
  ...GUTTERS.flatMap(({ window }) => [window - SCROLLBAR - 1, window - SCROLLBAR]),
];

export function bands(starts: readonly (0 | Step)[], narrowest: number, widest = WIDEST): Band[] {
  return starts.map((from, i) => {
    const below = (starts[i + 1] as Step | undefined) ?? null;
    const lo = Math.max(from, narrowest);
    const hi = below === null ? widest : below - 1;
    const even = Array.from({ length: 9 }, (_, k) => lo + ((hi - lo) * k) / 8);
    return { from, below, widths: [...even, ...COMMON.filter((width) => width > lo && width < hi)].sort((a, b) => a - b) };
  });
}

/** The gutter of a page this wide: the CSS variable `--gutter`, the wider one where either may be meant. */
const gutter = (width: number) => GUTTERS.findLast(({ window }) => width >= window - SCROLLBAR)?.gutter ?? 18;

/**
 * How far the content column stands from the window's edge: the gutter and, past 1440, half of
 * what the centered 1312 px column leaves. The same rule as the CSS variable `--edge`.
 */
export const pageEdge = (width: number) => Math.max(gutter(width), (width - 1312) / 2);
export const noEdge = () => 0;

/** The room a label at the content's edge needs before a game's first period break. */
const FIRST_PERIOD = 130;

/**
 * The content column for a game drawn to the window's edges. On a window wider than about
 * 2000 px the column starts so far in that a period break would run through its first words,
 * so there they stand a little outside the column instead. `firstBreak` is the share of the
 * game before its first break.
 */
export function gameEdge(firstBreak: number): { at: (width: number) => number; css: string } {
  return {
    at: (width) => Math.max(gutter(width), Math.min(pageEdge(width), firstBreak * width - FIRST_PERIOD)),
    css: `max(var(--gutter, 64px), min(var(--edge, 64px), ${round(firstBreak * 100)}% - ${FIRST_PERIOD}px))`,
  };
}

/** Neighboring bands whose layers came out the same print once. */
export function mergeLayers<T extends { band: Band }>(layers: readonly T[]): T[] {
  const same = (a: T, b: T) => JSON.stringify({ ...a, band: 0 }) === JSON.stringify({ ...b, band: 0 });
  const merged: T[] = [];
  for (const layer of layers) {
    const last = merged[merged.length - 1];
    if (last && same(last, layer)) {
      merged[merged.length - 1] = { ...last, band: { from: last.band.from, below: layer.band.below, widths: [...last.band.widths, ...layer.band.widths] } };
    } else merged.push(layer);
  }
  return merged;
}

/** The classes that show a layer only while the container is inside the band. */
export function bandClass(band: Pick<Band, "from" | "below">): string {
  return [band.from ? `v-from-${band.from}` : "", band.below ? `v-below-${band.below}` : ""].filter(Boolean).join(" ");
}

export type Align = "left" | "center" | "right";

/**
 * One label: `pct` of the container's width plus `px`, `width` pixels wide, never past the
 * content column; or, for a label tied to a moment (`free`), never past the window's gutter.
 * `after` keeps that many pixels more free at its right.
 */
export type Spot = { pct: number; px: number; width: number; align: Align; free?: boolean; after?: number };

const before = (spot: Spot) => (spot.align === "left" ? 0 : spot.align === "center" ? spot.width / 2 : spot.width);

/** The label's left and right ends in pixels, in a container this wide with this edge. */
export function spanOf(spot: Spot, width: number, edge: number): [number, number] {
  const lead = before(spot);
  const side = spot.free ? Math.min(edge, gutter(width)) : edge;
  const anchor = Math.max(side + lead, Math.min(width - side - (spot.width - lead) - (spot.after ?? 0), (spot.pct / 100) * width + spot.px));
  return [anchor - lead, anchor - lead + spot.width];
}

/** The same place as CSS. The chart sets `--v-edge` and `--v-gutter`; `translate` moves the label onto its anchor. */
export function spotStyle(spot: Spot): CSSProperties {
  const lead = before(spot);
  const side = spot.free ? "var(--v-gutter)" : "var(--v-edge)";
  const at = spot.px === 0 ? `${round(spot.pct)}%` : `calc(${round(spot.pct)}% + ${round(spot.px)}px)`;
  return {
    left: `clamp(${side} + ${round(lead)}px, ${at}, 100% - ${side} - ${round(spot.width - lead + (spot.after ?? 0))}px)`,
    ...(spot.align === "left" ? {} : { translate: spot.align === "center" ? "-50% 0" : "-100% 0" }),
    ...(spot.align === "right" ? { textAlign: "right" as const } : {}),
  };
}

/**
 * A value for each band as inline custom properties, `--h-0: 150px; --h-640: ...`, one for
 * every step so CSS can pick by width without knowing the chart's own bands. `.v-bands` in
 * v-charts.css turns them into `--h`, `--r` and `--t`.
 */
export function bandVars(name: "h" | "r" | "t", list: readonly Band[], values: readonly number[]): CSSProperties {
  const at = (step: number) => values[list.findLastIndex((band) => band.from <= step)];
  return Object.fromEntries([0, ...STEPS].map((step) => [`--${name}-${step}`, `${round(at(step))}px`])) as CSSProperties;
}

export type Box = { x0: number; x1: number; y0: number; y1: number };

/** Whether two boxes come within `gap` pixels of each other sideways and touch up and down. */
export function overlap(a: Box, b: Box, gap = 6): boolean {
  return a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 && b.y0 < a.y1;
}

/**
 * Labels in a column: each keeps its spot and moves only as far as it must to stand `gap`
 * from the next, all between `lo` and `hi`. The order never changes. When the column is too
 * short for them all they share it evenly.
 */
export function spreadOut(spots: readonly number[], gap: number, lo: number, hi: number): number[] {
  const n = spots.length;
  if (n === 0) return [];
  const room = n > 1 ? Math.min(gap, (hi - lo) / (n - 1)) : gap;
  // Blocks of labels that touch, each centered on the mean of the places its members asked for.
  type Block = { first: number; count: number; sum: number };
  const top = (block: Block) =>
    Math.max(lo, Math.min(hi - (block.count - 1) * room, block.sum / block.count - ((block.count - 1) * room) / 2));
  const blocks: Block[] = [];
  spots.forEach((spot, i) => {
    let block: Block = { first: i, count: 1, sum: spot };
    while (blocks.length > 0) {
      const above = blocks[blocks.length - 1];
      if (top(above) + above.count * room <= top(block) + 1e-9) break;
      blocks.pop();
      block = { first: above.first, count: above.count + block.count, sum: above.sum + block.sum };
    }
    blocks.push(block);
  });
  return blocks.flatMap((block) => Array.from({ length: block.count }, (_, i) => top(block) + i * room));
}
