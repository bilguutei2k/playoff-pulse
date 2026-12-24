// The seasons the players pages draw as bars, read from the published team files. Server only.

import type { TeamPlayersFile } from "@/lib/season/player-stats";
import { getPlayerIndex, getTeamPlayers } from "@/lib/live-data/published";
import { playerSeason, type PlayerSeason } from "@/lib/view/player-season";

/** ET date of the first NBA injury report 548 stored: before it, nobody is on record as listed. */
export const REPORTS_FROM = "2026-11-02";

/**
 * The season of everyone whose latest team is this one, by athlete ID: his points in each game,
 * and the games his teams played without him. Reads that team's file, and for a player who was
 * traded this season his earlier teams' too. A player one of whose files could not be read is
 * left out, rather than shown with part of his season: the page then says how many games he
 * played and draws no bars. Null when the player files are not published.
 */
export async function loadTeamSeasons(teamId: string): Promise<Map<string, PlayerSeason> | null> {
  const [index, own] = await Promise.all([getPlayerIndex(), getTeamPlayers(teamId)]);
  if (!index || !own) return null;
  const players = index.players.filter((player) => player.teamId === teamId);
  const others = [...new Set(players.flatMap((player) => player.teamIds))].filter((id) => id !== teamId);
  const files = new Map<string, TeamPlayersFile>([[teamId, own]]);
  for (const file of await Promise.all(others.map((id) => getTeamPlayers(id)))) if (file) files.set(file.teamId, file);
  return new Map(
    players.flatMap((player) => {
      const teams = [...new Set([...player.teamIds, teamId])];
      const his = teams.flatMap((id) => files.get(id) ?? []);
      return his.length < teams.length ? [] : [[player.athleteId, playerSeason(player.athleteId, his, REPORTS_FROM)] as const];
    }),
  );
}
