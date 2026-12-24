// The road to the title: thirty published chances meeting at one number. Each conference is a
// stack of bands, one a team, as wide at every step as the team's chance to get that far, the
// West from the left and the East from the right (from the top and the bottom on a phone).
// The favorite is in the middle and the rest alternate outward, so the bands that stay wide
// stay straight. Widths are the published odds, copied; the only sums are the places in the
// stack. Settled on the server; the browser gets the edges and writes the paths. Tests:
// tests/charts-funnel.test.ts.

import type { Conference } from "@/lib/season/types";
import { spreadOut } from "@/lib/view/charts/place";

/** Chances to reach the playoffs, the semifinals, the conference finals and the Finals, and to win the title. */
export type RoadChances = readonly [number, number, number, number, number];
export type FunnelTeam = { teamId: string; conference: Conference; chances: RoadChances };

/**
 * The steps, and how far along a side each one stands, 0 at the outer edge and 1 at the tile.
 * `wide` is the drawing from 1024px, sideways; `tall` the one below that, up and down.
 */
export const FUNNEL_STEPS = [
  { label: "Playoffs", wide: 0, tall: 0 },
  { label: "Semifinals", wide: 0.35, tall: 0.4424 },
  { label: "Conf. finals", wide: 0.7, tall: 0.7281 },
  { label: "Finals", wide: 1, tall: 0.9493 },
] as const;

const LAST = FUNNEL_STEPS.length - 1;
/** Paths are whole numbers in a box this wide and tall; CSS stretches it. */
export const FUNNEL_BOX = 10_000;
/** Eight teams of a conference make the playoffs, so eight certain bands fill the box. */
const PLACES = 8;

/** The wide drawing's names, in px: the field's height and the room above and below it. */
export const FUNNEL_FIELD = 528;
export const FUNNEL_MARGIN = 26;
const WIDE_NAMES = { gap: 27, lo: 10, hi: FUNNEL_FIELD + 2 * FUNNEL_MARGIN - 10, least: 0.05 };
/**
 * The tall drawing's names stand in a row, so how many fit depends on its width. Each layout is
 * settled at the narrowest width it is used from; `.od-names` in v-odds.css switches at `from`.
 */
export const TALL_NAMES = [
  { from: 0, width: 280, gap: 29.5, half: 15, least: 0.3 },
  { from: 324, width: 324, gap: 29.5, half: 15, least: 0.3 },
  { from: 354, width: 354, gap: 29.5, half: 15, least: 0.3 },
  { from: 540, width: 540, gap: 36, half: 18, least: 0.05 },
] as const;
/** Layouts of the names, the wide one last. */
export const NAME_LAYOUTS = TALL_NAMES.length + 1;

/** The most teams drawn in color at rest, and the least chance at the title that earns it. */
const LIT = 8;
const LIT_LEAST = 0.005;
/** Under this share of a place a band is thinner than the white line round it. */
const DRAWN_LEAST = 0.001;

export type FunnelBand = {
  teamId: string;
  /** The band's two edges at each step in turn, across the box; null when it is too thin to draw. */
  edges: number[] | null;
  /** The last step the team has reached for a fact, 0 for none beyond the playoffs. Ink runs this far. */
  settled: number;
  /** It can no longer win the title, for a fact. */
  out: boolean;
  /** In its color while no team is followed. */
  lit: boolean;
  /** Where its name stands in each layout: hundredths of a percent across a tall one, tenths of a px down the wide one; null where it has none. */
  names: Array<number | null>;
};
export type FunnelSide = { conference: Conference; /** The conference's likeliest champion. */ best: string; bands: FunnelBand[] };
export type Funnel = { favorite: string; west: FunnelSide; east: FunnelSide };

/**
 * Past the regular season: no longer in it, for a fact. The next step is closed, not merely the
 * title counted 0 times in the simulations, which a team that is far behind can be.
 */
export function isOut(chances: RoadChances): boolean {
  return chances.find((chance) => chance !== 1) === 0;
}

/** Likeliest champion first; teams level on that go by the round before, and so on. */
function byChance(a: FunnelTeam, b: FunnelTeam): number {
  for (let step = LAST + 1; step >= 0; step -= 1) {
    const order = b.chances[step] - a.chances[step];
    if (order !== 0) return order;
  }
  return a.teamId.localeCompare(b.teamId);
}

/** The likeliest in the middle, then outward by turns: above, below, above. */
function fromTheMiddle<T>(ranked: readonly T[]): T[] {
  return [...ranked.filter((_, i) => i % 2 === 1).reverse(), ...ranked.filter((_, i) => i % 2 === 0)];
}

/** The teams a layout names: likely enough, and no more than it has room for. */
function named(teams: readonly FunnelTeam[], least: number, room: number): Set<string> {
  const likely = teams.filter((team) => team.chances[0] >= least).sort((a, b) => b.chances[0] - a.chances[0] || byChance(a, b));
  return new Set(likely.slice(0, room).map((team) => team.teamId));
}

function side(conference: Conference, all: readonly FunnelTeam[], lit: ReadonlySet<string>, exact: boolean): FunnelSide | null {
  const ranked = all.filter((team) => team.conference === conference).sort(byChance);
  if (ranked.length === 0) return null;
  const order = fromTheMiddle(ranked);
  const edges = new Map(order.map((team) => [team.teamId, [] as number[]]));
  for (let step = 0; step <= LAST; step += 1) {
    const total = order.reduce((sum, team) => sum + team.chances[step], 0);
    let at = 0.5 - total / PLACES / 2;
    for (const team of order) {
      const next = at + team.chances[step] / PLACES;
      edges.get(team.teamId)?.push(Math.round(at * FUNNEL_BOX), Math.round(next * FUNNEL_BOX));
      at = next;
    }
  }
  const middle = (team: FunnelTeam) => {
    const [a, b] = edges.get(team.teamId) as number[];
    return (a + b) / 2 / FUNNEL_BOX;
  };
  /** Places for one layout's names, by team. */
  const places = (least: number, room: number, spots: (shares: number[]) => number[]) => {
    const chosen = named(ranked, least, room);
    const list = order.filter((team) => chosen.has(team.teamId));
    const at = spots(list.map(middle));
    return new Map(list.map((team, i) => [team.teamId, Math.round(at[i])]));
  };
  const layouts = [
    ...TALL_NAMES.map(({ width, gap, half, least }) =>
      places(least, Math.floor((width - 2 * half) / gap) + 1, (shares) =>
        spreadOut(shares.map((share) => share * width), gap, half, width - half).map((x) => (x / width) * 10_000),
      ),
    ),
    places(WIDE_NAMES.least, Math.floor((WIDE_NAMES.hi - WIDE_NAMES.lo) / WIDE_NAMES.gap) + 1, (shares) =>
      spreadOut(shares.map((share) => FUNNEL_MARGIN + share * FUNNEL_FIELD), WIDE_NAMES.gap, WIDE_NAMES.lo, WIDE_NAMES.hi).map((y) => y * 10),
    ),
  ];
  return {
    conference,
    best: ranked[0].teamId,
    bands: order.map((team): FunnelBand => {
      const out = exact && isOut(team.chances);
      const reached = team.chances.findLastIndex((chance) => chance === 1);
      return {
        teamId: team.teamId,
        edges: team.chances[0] >= DRAWN_LEAST ? (edges.get(team.teamId) as number[]) : null,
        settled: exact && !out ? Math.min(LAST, Math.max(0, reached)) : 0,
        out,
        lit: lit.has(team.teamId),
        names: layouts.map((layout) => layout.get(team.teamId) ?? null),
      };
    }),
  };
}

/**
 * Both sides of the drawing, or null without a team in each conference. `exact`: past the
 * regular season, where a chance of 0 or 1 is a result and not a count of simulations.
 */
export function funnel(teams: readonly FunnelTeam[], { exact = false }: { exact?: boolean } = {}): Funnel | null {
  const ranked = [...teams].sort(byChance);
  const lit = new Set(
    ranked
      .filter((team) => (exact ? team.chances[LAST + 1] > 0 : team.chances[LAST + 1] >= LIT_LEAST))
      .slice(0, LIT)
      .map((team) => team.teamId),
  );
  const west = side("West", teams, lit, exact);
  const east = side("East", teams, lit, exact);
  return west && east ? { favorite: ranked[0].teamId, west, east } : null;
}

/**
 * A band's outline between two steps, as a path in the box. `upright` draws it down the box
 * instead of across; `mirrored` starts from the far edge (the East). A band that ends at the
 * last step runs on straight to the tile.
 */
export function funnelPath(
  edges: readonly number[],
  { upright = false, mirrored = false, from = 0, to = LAST }: { upright?: boolean; mirrored?: boolean; from?: number; to?: number } = {},
): string {
  const along = FUNNEL_STEPS.map((step) => {
    const at = Math.round((upright ? step.tall : step.wide) * FUNNEL_BOX);
    return mirrored ? FUNNEL_BOX - at : at;
  });
  const end = mirrored ? 0 : FUNNEL_BOX;
  const point = (a: number, across: number) => (upright ? `${across} ${a}` : `${a} ${across}`);
  const bend = (i: number, j: number, edge: 0 | 1) => {
    const half = Math.round((along[i] + along[j]) / 2);
    return `C${point(half, edges[2 * i + edge])} ${point(half, edges[2 * j + edge])} ${point(along[j], edges[2 * j + edge])}`;
  };
  const steps = Array.from({ length: to - from }, (_, i) => from + i);
  const runsOn = to === LAST && along[LAST] !== end;
  return [
    `M${point(along[from], edges[2 * from])}`,
    ...steps.map((i) => bend(i, i + 1, 0)),
    runsOn ? `L${point(end, edges[2 * to])}L${point(end, edges[2 * to + 1])}` : "",
    `L${point(along[to], edges[2 * to + 1])}`,
    ...[...steps].reverse().map((i) => bend(i + 1, i, 1)),
    "Z",
  ].join("");
}
