// The playoff series on /odds: rounds in the order a reader wants them, and what a series'
// tile says. Published numbers only. Tests: tests/odds-series.test.ts.

import type { PlayoffRound, SeriesForecast } from "@/lib/season/types";
import { formatChance } from "@/lib/utils/format";

const ROUNDS: ReadonlyArray<{ round: PlayoffRound; label: string }> = [
  { round: "finals", label: "NBA Finals" },
  { round: "conference-final", label: "Conference finals" },
  { round: "conference-semifinal", label: "Conference semifinals" },
  { round: "first-round", label: "First round" },
];

/** The rounds that have a series, the latest first. */
export function seriesRounds(series: readonly SeriesForecast[]): Array<{ label: string; rows: SeriesForecast[] }> {
  return ROUNDS.map(({ round, label }) => ({ label, rows: series.filter((row) => row.round === round) })).filter(({ rows }) => rows.length > 0);
}

export type SeriesCall = {
  /** The team with four wins, or null while the series is open. */
  winner: string | null;
  /** The likelier winner; home court breaks an exact tie. */
  favorite: string;
  /** Its chance without the sign: "78", ">99". */
  percent: string;
};

export function seriesCall({ homeCourtId, otherId, homeCourtWins, otherWins, homeCourtSeriesProbability }: SeriesForecast): SeriesCall {
  const home = homeCourtSeriesProbability >= 0.5;
  return {
    winner: homeCourtWins >= 4 ? homeCourtId : otherWins >= 4 ? otherId : null,
    favorite: home ? homeCourtId : otherId,
    percent: formatChance(home ? homeCourtSeriesProbability : 1 - homeCourtSeriesProbability).replace("%", ""),
  };
}
