// The past teams on /rankings: the frozen list (src/lib/elo/past-teams-data.ts) with today's
// highest- and lowest-rated teams in their places, on one axis. Words come from
// ratings-copy.ts. Tests: tests/past-teams.test.ts.

import type { PastTeams } from "@/lib/elo/past-teams";
import { PAST_TEAMS } from "@/lib/elo/past-teams-data";
import { eloRounded } from "@/lib/elo/scale";
import type { LiveState } from "@/lib/season/types";
import { ratingsAxis, type RatingsView } from "@/lib/view/ratings";
import { PAST_AVERAGE_LABELS, pastEnding, todayEnding } from "@/lib/view/ratings-copy";
import { ratingRanks } from "@/lib/view/teams";

export type PastRow = {
  key: string;
  teamId: string;
  /** "2016-17"; null for a team as it is today. */
  season: string | null;
  wins: number;
  losses: number;
  /** At the end of the regular season, or today: whole, on the Elo scale. */
  elo: number;
  /** Its place among the 30 of its season. */
  rank: number;
  /** After the playoffs; null for a team of today. */
  after: number | null;
  /** How the season ended. */
  ending: string;
};

export type PastTeamsView = {
  /** Highest rating first. */
  rows: PastRow[];
  /** The seasons whose champion and highest-rated team are listed: "2020-21" and "2025-26". */
  first: string;
  last: string;
  /** What a kind of team averaged over those seasons, highest first, and how many of today's teams rate above it. */
  averages: Array<{ label: string; elo: number; above: number }>;
  /** Those seasons' champions: how many, their average, how many had the season's highest rating, and the lowest place of one. */
  champions: { seasons: number; average: number; first: number; lowestRank: number };
  /** The past team whose rating rose the most in the playoffs. */
  rise: { season: string; teamId: string; from: number; to: number };
  /** Teams closer than this are not reliably ordered. */
  pairGap: number;
  axis: RatingsView["axis"];
};

/** "2016-17" from its ending year. */
export function seasonLabel(season: number): string {
  return `${season - 1}-${String(season % 100).padStart(2, "0")}`;
}

export function pastTeamsView({ forecast }: Pick<LiveState, "forecast">, past: PastTeams = PAST_TEAMS): PastTeamsView {
  const today = [...forecast.teams].sort((a, b) => b.rating - a.rating);
  const ranks = ratingRanks(today);
  const rows = [
    ...past.teams.map((team) => ({
      points: team.rating,
      row: {
        key: `${team.season}-${team.teamId}`,
        teamId: team.teamId,
        season: seasonLabel(team.season),
        wins: team.wins,
        losses: team.losses,
        elo: eloRounded(team.rating),
        rank: team.rank,
        after: eloRounded(team.after),
        ending: pastEnding(team),
      },
    })),
    ...[today[0], today[today.length - 1]].map((team) => ({
      points: team.rating,
      row: {
        key: `today-${team.teamId}`,
        teamId: team.teamId,
        season: null,
        wins: team.wins,
        losses: team.losses,
        elo: eloRounded(team.rating),
        rank: ranks[team.teamId],
        after: null,
        ending: todayEnding(forecast.phase),
      },
    })),
  ]
    // By the unrounded rating: two teams can print the same number.
    .sort((a, b) => b.points - a.points)
    .map(({ row }): PastRow => row);

  const champions = past.teams.filter(({ season, ending }) => season >= past.seasons.first && ending?.round === "finals" && ending.wins > ending.losses);
  const [rise] = past.teams
    .map(({ season, teamId, rating, after }) => ({ season: seasonLabel(season), teamId, from: eloRounded(rating), to: eloRounded(after) }))
    .sort((a, b) => b.to - b.from - (a.to - a.from));

  return {
    rows,
    first: seasonLabel(past.seasons.first),
    last: seasonLabel(past.seasons.last),
    averages: PAST_AVERAGE_LABELS.map(({ key, label }) => {
      const elo = eloRounded(past.averages[key]);
      // By the printed numbers, so a reader who counts the ratings table gets the same.
      return { label, elo, above: today.filter(({ rating }) => eloRounded(rating) > elo).length };
    }),
    champions: {
      seasons: champions.length,
      average: eloRounded(past.averages.champion),
      first: champions.filter(({ rank }) => rank === 1).length,
      lowestRank: Math.max(...champions.map(({ rank }) => rank)),
    },
    rise,
    pairGap: past.pairGap,
    axis: ratingsAxis(rows.map(({ elo, after }) => ({ elo, band: null, eloNow: after })), [1250, 1800]),
  };
}
