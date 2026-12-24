import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { Empty, Note } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { TeamStrip } from "@/components/ui/TeamStrip";
import { TextLink } from "@/components/ui/TextLink";
import { loadTeamSeasons } from "@/app/players/load";
import { PlayersBoard } from "@/app/players/PlayersBoard";
import { parsePlayersQuery } from "@/app/players/query";
import { getLiveState, getPlayerIndex, getTeamInjuryLists } from "@/lib/live-data/published";
import { formatLongDay } from "@/lib/utils/dates";
import { MIN_TRUE_SHOTS, mapLeader, packRow, playerRows, rowMatcher, sortRows } from "@/lib/view/player-rows";
import { teamDisplay } from "@/lib/view/teams";

export const metadata: Metadata = {
  title: "NBA player stats",
  alternates: { canonical: "/players" },
  description:
    "Every NBA player this season: who scores most and on how many shots, games, minutes, points, rebounds, assists, shooting, injury status and the experimental 548 score.",
};

export default async function PlayersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [asked, index, lists, stamp] = await Promise.all([searchParams, getPlayerIndex(), getTeamInjuryLists(), getLiveState()]);
  if (!index || index.players.length === 0) {
    return (
      <>
        <TeamStrip />
        <PageStamp generatedAt={stamp.generatedAt} />
        <main className="pp-container">
          <PageTitle title="Players" />
          <div className="ply-empty">
            <Empty
              title="Player stats are not published yet."
              action={
                <span className="ply-links">
                  <TextLink href="/teams">Standings</TextLink>
                  <TextLink href="/injuries">Injuries</TextLink>
                </span>
              }
            >
              They appear here once 548 publishes them from the season&apos;s box scores.
            </Empty>
          </div>
        </main>
      </>
    );
  }

  const search = new URLSearchParams(Object.entries(asked).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : []))).toString();
  const rows = playerRows(index, lists);

  // Whose season the server prints: the player the page opens on.
  const query = parsePlayersQuery(search);
  const filtered = query.q.trim() !== "" || query.team !== null || query.min > 10;
  const first = filtered ? sortRows(rows.filter(rowMatcher(query)), query.sort, query.descending, (id) => teamDisplay(id).code)[0] : undefined;
  const shown = rows.find((row) => row.id === query.player) ?? first ?? mapLeader(rows) ?? rows[0];
  const season = (await loadTeamSeasons(shown.teamId))?.get(shown.id);

  const mapped = rows.filter((row) => row.trueShots !== null).length;
  const withLineups = index.players.some((player) => player.scoreOnCourt !== null && player.scoreOnCourt !== undefined);
  return (
    <>
      <PageStamp generatedAt={stamp.generatedAt} />
      <PlayersBoard
        packed={rows.map(packRow)}
        search={search}
        seed={season ? { id: shown.id, season } : null}
        boxScores={index.storedGames}
        scoreLabel={index.scoreLabel}
      >
        <div className="ply-notes">
          <Note>
            {index.seasonLabel}, per game played, from {index.storedGames.toLocaleString("en-US")} box scores
            {index.throughEtDate ? ` through ${formatLongDay(index.throughEtDate)}` : ""}, from ESPN&apos;s public feeds. True shots are
            field-goal attempts plus 0.44 of free throws. True shooting is points per true shot, halved; it is left out under {MIN_TRUE_SHOTS}{" "}
            true shots. The map shows the {mapped} players with {MIN_TRUE_SHOTS} or more; bigger dots play more minutes. A traded player is
            under his latest team with all his games; a team&apos;s own page counts only his games for that team.
          </Note>
          <Note>
            {index.scoreLabel}{" "}
            {withLineups ? "It is not a reliable ranking of players" : "It cannot see most defense and is not a reliable ranking of players"}, so
            the table does not sort by it.{withLineups ? " Each player's page shows its box-score and on-court parts." : ""}{" "}
            <SiteLink href="/how-it-works/method#score">About the 548 score</SiteLink>
          </Note>
          <Note>
            Status is his team&apos;s injury list for its next game: <SiteLink href="/injuries">every list</SiteLink>.
          </Note>
          <Note>
            <b>The 548 Top 20, December 2026</b> is an editorial ranking of the players you would most want for a playoff series, with every
            weight and each player&apos;s arithmetic shown. <SiteLink href="/top-20">Read the list</SiteLink>
          </Note>
        </div>
      </PlayersBoard>
    </>
  );
}
