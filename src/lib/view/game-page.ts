// The game page's charts as plain data: the "where the margin comes from" waterfall, the
// seals over the day, and each team's season line. Display bookkeeping only: every number
// is a seal's, a projection's, the published forecast's or a final score. Orientation flips
// a sign so the side 548 favors reads positive; nothing is recomputed.

import { sealKindOf } from "@/lib/season/live-state";
import type { SealRow, TeamForecast } from "@/lib/season/types";
import { splitPercents } from "@/lib/view/card";
import type { DayGame } from "@/lib/view/day";
import type { GameDetail } from "@/lib/view/game";
import type { MarginBreakdown, MarginPart } from "@/lib/view/margin";
import { teamDisplay } from "@/lib/view/teams";

/** The side whose margin and chance read positive: the one the shown number favors. */
export function orientationTeam(game: DayGame): { teamId: string; otherId: string; sign: 1 | -1 } {
  const margin = game.forecast?.expectedMargin ?? game.projection?.expectedMargin ?? null;
  const probability = game.forecast?.homeWinProbability ?? game.projection?.homeWinProbability ?? null;
  const homeFavored = margin !== null ? margin >= 0 : probability !== null ? probability >= 0.5 : true;
  return homeFavored
    ? { teamId: game.homeId, otherId: game.awayId, sign: 1 }
    : { teamId: game.awayId, otherId: game.homeId, sign: -1 };
}

export type WaterfallRow = {
  key: MarginPart["key"];
  label: string;
  sub: string | null;
  /** Points toward the favored side. */
  value: number;
  from: number;
  to: number;
  /** The team this part helps, for the bar's color. */
  teamId: string;
};

export type Waterfall = {
  teamId: string;
  rows: WaterfallRow[];
  total: number;
  min: number;
  max: number;
  ticks: number[];
};

const PART_LABELS: Record<MarginPart["key"], string> = {
  rating: "Ratings",
  home: "Home court",
  strength: "Ratings, home court",
  rest: "Rest",
  absences: "Absences",
};

/** The breakdown's parts, stacked from zero toward the total, in points toward the favored side. */
export function waterfall(game: DayGame, breakdown: MarginBreakdown, detail: GameDetail): Waterfall {
  const { teamId, otherId, sign } = orientationTeam(game);
  const sides = game.absences ? [game.absences.home, game.absences.away] : [];
  const listed = sides.reduce((sum, side) => sum + side.players.length, 0);
  // A team without a report counts the players who missed its last game: they are on no report.
  const source = sides.some((side) => side.filing === "unfiled-counted") ? "counted" : "on the report";
  const rest =
    detail.homeOnBackToBack && detail.awayOnBackToBack
      ? "Both on a back-to-back"
      : detail.homeOnBackToBack
        ? `${teamDisplay(game.homeId).code} on a back-to-back`
        : detail.awayOnBackToBack
          ? `${teamDisplay(game.awayId).code} on a back-to-back`
          : null;
  let at = 0;
  const rows = breakdown.parts.map((part) => {
    const value = part.display * sign;
    const row: WaterfallRow = {
      key: part.key,
      label: part.key === "strength" && game.neutral ? PART_LABELS.rating : PART_LABELS[part.key],
      sub:
        part.key === "rest"
          ? rest
          : part.key === "absences"
            ? `${listed} ${listed === 1 ? "player" : "players"} ${game.projection?.basis?.kind === "current-absences" ? "counted from current absences" : source}`
            : part.key === "home" && game.neutral
              ? "Neutral site"
              : null,
      value,
      from: at,
      to: at + value,
      teamId: value >= 0 ? teamId : otherId,
    };
    at += value;
    return row;
  });
  const total = Math.round(breakdown.total * sign * 10) / 10;
  const edges = [0, total, ...rows.flatMap((row) => [row.from, row.to])];
  const min = Math.min(0, Math.floor(Math.min(...edges)));
  const max = Math.max(1, Math.ceil(Math.max(...edges)));
  const range = max - min;
  const step = range > 24 ? 10 : range > 10 ? 5 : range > 4 ? 2 : 1;
  const ticks: number[] = [];
  for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step) ticks.push(tick);
  return { teamId, rows, total, min, max, ticks };
}

export type SealPoint = {
  key: string;
  label: string;
  percent: number;
  at: string;
  /** Another version's seal: drawn as an open square. */
  reference: boolean;
  scored: boolean;
};

export type SealSeries = {
  teamId: string;
  points: SealPoint[];
  min: number;
  start: number;
  end: number;
};

const KIND_LABELS = { morning: "Morning", reissued: "Reissued", final: "Final" } as const;

/** "v2m": how the site shortens a version. */
export const versionShort = (modelVersion: string): string => modelVersion.split("-").at(-1) ?? modelVersion;

/**
 * Every seal for this game over the day, as the favored side's chance: the seals of the version
 * whose number the page shows joined by a line, and the other versions' as open squares. Null
 * when nothing was sealed.
 */
export function sealSeries(game: DayGame, detail: GameDetail): SealSeries | null {
  const { teamId } = orientationTeam(game);
  const chance = (row: SealRow) => splitPercents(row.homeWinProbability)[teamId === row.homeId ? "home" : "away"];
  const points: SealPoint[] = [];
  detail.versions.forEach((version, index) => {
    const reference = index > 0;
    for (const row of [version.morning, version.reissued, version.final]) {
      if (!row) continue;
      const kind = sealKindOf(row);
      points.push({
        key: `${version.modelVersion}-${row.issuedAt}`,
        label: reference ? versionShort(version.modelVersion) : version.twoSeals ? KIND_LABELS[kind] : "Sealed",
        percent: chance(row),
        at: row.issuedAt,
        reference,
        scored: version.scored === row,
      });
    }
  });
  if (points.length === 0) return null;
  points.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const times = points.map((point) => Date.parse(point.at));
  const lowest = Math.min(...points.map((point) => point.percent));
  return {
    teamId,
    points,
    min: lowest >= 50 ? 50 : lowest >= 25 ? 25 : 0,
    start: Math.min(...times),
    end: Math.max(...times),
  };
}

export type SeasonLine = {
  playoffs: number;
  champion: number;
  projectedWins: number;
  p10: number;
  p90: number;
  games: number;
};

export function seasonLine(forecast: TeamForecast, games: number): SeasonLine {
  return {
    playoffs: forecast.makePlayoffs,
    champion: forecast.champion,
    projectedWins: forecast.projectedWins,
    p10: forecast.projectedWinsP10,
    p90: forecast.projectedWinsP90,
    games,
  };
}
