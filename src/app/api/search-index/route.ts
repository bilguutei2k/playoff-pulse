import { NextResponse, connection } from "next/server";
import { getLiveState, getPlayerIndex, getSeasonGames } from "@/lib/live-data/published";
import { slateDateAt } from "@/lib/season/dates";
import { formatRecord } from "@/lib/view/teams";

/**
 * What the masthead's finder searches (src/components/layout/SiteSearch.tsx), fetched only when
 * a visitor first opens it, so none of it ships in a page bundle: every player (ESPN athlete ID,
 * name, current team, points a game), each team's record, and the games still to be played today
 * and on the next game day, from the games store. Today's scores come from /api/live/today,
 * because this answer may be five minutes old: it is built at request time, never at build time
 * (a build-time copy is what the CDN falls back to once its runtime copy expires), and the
 * Cache-Control below lets the CDN keep it that long. Players come best scorer first,
 * which the finder uses to break ties between equally good matches.
 */

export type SearchIndexResponse = {
  players: Array<{ id: string; name: string; team: string; points: number | null }>;
  /** Team ID to "24–8". */
  records: Record<string, string>;
  games: Array<{ id: string; awayId: string; homeId: string; tipUtc: string; etDate: string }>;
};

export async function GET() {
  await connection();
  const [index, state, seasonGames] = await Promise.all([getPlayerIndex(), getLiveState(), getSeasonGames()]);
  const players = (index?.players ?? [])
    .map((player) => ({
      id: player.athleteId,
      name: player.name,
      team: player.teamId,
      points: player.perGame ? Math.round(player.perGame.points * 10) / 10 : null,
    }))
    .sort((a, b) => (b.points ?? -1) - (a.points ?? -1) || a.name.localeCompare(b.name));
  const today = slateDateAt(new Date());
  const ahead = seasonGames.filter((game) => game.status === "scheduled" && game.etDate >= today);
  const next = ahead.reduce<string | null>(
    (first, game) => (game.etDate > today && (first === null || game.etDate < first) ? game.etDate : first),
    null,
  );
  const body: SearchIndexResponse = {
    players,
    records: Object.fromEntries(state.forecast.teams.map((team) => [team.teamId, formatRecord(team.wins, team.losses)])),
    games: ahead
      .filter((game) => game.etDate === today || game.etDate === next)
      .map(({ id, awayId, homeId, tipUtc, etDate }) => ({ id, awayId, homeId, tipUtc, etDate })),
  };
  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
  });
}
