import { NextResponse, connection } from "next/server";
import { loadTeamSeasons } from "@/app/players/load";
import { packSeasons, type PackedSeasons } from "@/lib/view/player-season";
import { teamBySlug } from "@/lib/view/teams";

/**
 * GET /api/player-seasons/{team}, `team` as in /teams/{team} ("gs"): the points of every player
 * of that team in each game of the season, and the games he missed, for the bars on /players
 * (src/app/players/useSeason.ts asks for a team once a visitor points at one of its players or
 * opens his row). Read-only, from the published player files; nothing is computed but which
 * games were his (src/lib/view/player-season.ts, where the answer's shape is too).
 *
 * A team at a time, so there are 30 answers for the CDN to keep instead of 500: about 2 to 8 KB
 * each. Built at request time, never at build time, and kept by the CDN for five minutes, as
 * /api/search-index is. 404 for an unknown team, 503 while the player files are not published.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ team: string }> }) {
  await connection();
  const team = teamBySlug((await params).team);
  if (!team) return NextResponse.json({ error: "No such team." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const seasons = await loadTeamSeasons(team.id);
  if (!seasons) return NextResponse.json({ error: "Player files are not published." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body: PackedSeasons = packSeasons(seasons);
  return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
