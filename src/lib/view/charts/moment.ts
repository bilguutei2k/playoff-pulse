// One game at one moment: the score and the chance at a second, for the scoreboard, the
// pointer and the charts' text. Values are read off the stored line, never computed.

import { splitPercents } from "@/lib/view/card";
import { clockAt } from "@/lib/view/charts/clock";
import type { GameFlow, GameSecond } from "@/lib/view/game-flow-types";

/** What a browser needs of a flow to show any moment of it: two flat number lists. */
export type PackedFlow = {
  detail: GameFlow["detail"];
  final: boolean;
  now: GameSecond;
  length: GameSecond;
  /** second, away, home, second, away, home ... */
  scores: number[];
  /** second, home chance x 10000 ... */
  chance: number[];
};

const CHANCE = 10_000;

/**
 * The line's points have four decimals and pack into whole numbers. Its two ends are the exact
 * numbers the page prints elsewhere and stay exact: rounded twice, 63.496% would print 64%.
 */
function packChance(home: number): number {
  const packed = home * CHANCE;
  const whole = Math.round(packed);
  return Math.abs(packed - whole) < 1e-6 ? whole : packed;
}

export function packFlow(flow: GameFlow): PackedFlow {
  return {
    detail: flow.detail,
    final: flow.final,
    now: flow.now,
    length: flow.length,
    scores: flow.scores.flatMap((point) => [point.t, point.away, point.home]),
    chance: flow.chance.flatMap((point) => [point.t, packChance(point.home)]),
  };
}

/** The last entry at or before `t` in a list of rows `stride` numbers long, by its row's start. */
function rowAt(list: readonly number[], stride: number, t: number): number {
  let lo = 0;
  let hi = list.length / stride - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid * stride] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo * stride;
}

/** The home team's chance at a second, on the straight line between two stored points. */
export function chanceAt(flow: PackedFlow, t: GameSecond): number {
  const { chance } = flow;
  if (chance.length === 0) return 0.5;
  const i = rowAt(chance, 2, t);
  const next = i + 2 < chance.length ? i + 2 : i;
  const gap = chance[next] - chance[i];
  const share = gap > 0 ? Math.min(1, Math.max(0, (t - chance[i]) / gap)) : 0;
  return (chance[i + 1] + (chance[next + 1] - chance[i + 1]) * share) / CHANCE;
}

export function scoreAt(flow: PackedFlow, t: GameSecond): { away: number; home: number } {
  if (flow.scores.length === 0) return { away: 0, home: 0 };
  const i = rowAt(flow.scores, 3, t);
  return { away: flow.scores[i + 1], home: flow.scores[i + 2] };
}

export type GameMoment = {
  t: GameSecond;
  /** "2nd 7:19". */
  clock: string;
  away: number;
  home: number;
  /** Home's chance as drawn, 0 to 1. */
  chance: number;
  /** Whole percents that add to 100, each within 1 and 99. */
  awayPercent: number;
  homePercent: number;
};

/**
 * The moment nearest a second. A flow known only at lineup changes answers with the nearest
 * change, because the score between two of them is not stored.
 */
export function momentAt(flow: PackedFlow, second: GameSecond): GameMoment {
  let t = Math.min(flow.now, Math.max(0, second));
  if (flow.detail === "lineups" && flow.scores.length > 0) {
    const i = rowAt(flow.scores, 3, t);
    const next = i + 3 < flow.scores.length ? i + 3 : i;
    t = t - flow.scores[i] <= flow.scores[next] - t || next === i ? flow.scores[i] : flow.scores[next];
  }
  const chance = chanceAt(flow, t);
  const percents = splitPercents(chance);
  return {
    t,
    clock: clockAt(t, flow.length),
    ...scoreAt(flow, t),
    chance,
    awayPercent: percents.away,
    homePercent: percents.home,
  };
}
