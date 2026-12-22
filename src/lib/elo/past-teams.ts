// Past teams rated as the published model rates today's, for comparison on /rankings. The
// numbers are in past-teams-data.ts, which scripts/elo/past-teams.ts works out from stored
// results. Display only, like everything in this folder.

import type { PlayoffRound } from "@/lib/season/types";

export type PastTeam = {
  /** By ending year: 2017 is 2016-17. */
  season: number;
  /** ESPN team id. */
  teamId: string;
  /** The regular season. */
  wins: number;
  losses: number;
  /** Full-strength rating at the end of the regular season, in points per game. 0 is that season's average team. */
  rating: number;
  /** Its place among that season's 30. */
  rank: number;
  /** The same rating after the season's last game. */
  after: number;
  /** The team's last playoff series and its record in it; null when it missed the playoffs. */
  ending: { round: PlayoffRound; opponentId: string; wins: number; losses: number } | null;
};

export type PastTeams = {
  /** The seasons whose champion and highest-rated team are in `teams` (by ending year). */
  seasons: { first: number; last: number };
  /** Famous teams first, then the two of each season, or the one that was both. */
  teams: PastTeam[];
  /** Ratings at the end of the regular season, averaged over `seasons`, in points per game. */
  averages: {
    highest: number;
    champion: number;
    /** The 16 playoff teams of each season, and the other 14. */
    playoffs: number;
    missed: number;
  };
  /**
   * How far apart two ratings must be to be reliably ordered: the SD of the difference between
   * two teams at the end of the regular season, averaged over every pair and the seasons in
   * `teams`, in Elo points to the nearest 10 (as `pairGap` in src/lib/view/ratings.ts is today).
   */
  pairGap: number;
};
