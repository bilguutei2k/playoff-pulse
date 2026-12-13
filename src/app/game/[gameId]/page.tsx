import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { notFound } from "next/navigation";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { dayHref } from "@/components/live/DateStrip";
import {
  MarginSection,
  MatchupHeader,
  NoNumber,
  OutSection,
  Result,
  Seals,
  SeasonSoFar,
  WhereFrom,
} from "@/components/live/GameSections";
import { SquadsSection } from "@/components/live/GameSquads";
import { AutoRefresh } from "@/components/live/AutoRefresh";
import { loadDayView } from "@/lib/live-data/day-loader";
import { getGameById, getLiveState, getPlayerIndex, getSeasonGames, getShadowV2a, getTeamPlayers } from "@/lib/live-data/published";
import { formatLongDay, formatShortDay } from "@/lib/utils/dates";
import { buildGameDetail, nextGameFor } from "@/lib/view/game";
import { seasonLine } from "@/lib/view/game-page";
import { seasonLengths } from "@/lib/view/odds";
import { gameHref } from "@/lib/view/routes";
import { v2aGameLine } from "@/lib/view/shadow-v2a";
import { buildSquads } from "@/lib/view/squads";
import { ratingRanks, recordsThrough, teamDisplay, teamLines } from "@/lib/view/teams";

type Params = { params: Promise<{ gameId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { gameId } = await params;
  const game = await getGameById(gameId);
  if (!game) return { title: "Game not found" };
  const away = teamDisplay(game.awayId);
  const home = teamDisplay(game.homeId);
  return {
    title: `${away.name} at ${home.name}, ${formatLongDay(game.etDate)}`,
    description: `548's win probability for ${away.shortName} at ${home.shortName}, what moves it, the sealed forecasts and the result.`,
    alternates: { canonical: gameHref(gameId) },
  };
}

const DEFAULT_SEASON_GAMES = 82;

export default async function GamePage({ params }: Params) {
  const { gameId } = await params;
  const stored = await getGameById(gameId);
  if (!stored) notFound();
  const day = await loadDayView(stored.etDate);
  const game = day.games.find((row) => row.id === gameId);
  if (!game) notFound();

  const [liveState, games, index, awayFile, homeFile, shadowV2a] = await Promise.all([
    getLiveState(),
    getSeasonGames(),
    getPlayerIndex(),
    getTeamPlayers(game.awayId),
    getTeamPlayers(game.homeId),
    getShadowV2a(),
  ]);
  // The shadow model v2a's charges beside the published seal shown, where they differ by 0.1 points or more.
  const shownSeal =
    game.forecast?.source === "sealed"
      ? game.sealRows.find((row) => row.issuedAt === game.forecast?.issuedAt && row.modelVersion === game.forecast?.modelVersion)
      : undefined;
  const v2aLine = v2aGameLine(shadowV2a, game.id, shownSeal);
  const squads = buildSquads({ game, index, awayFile, homeFile });
  const ranks = ratingRanks(liveState.forecast.teams);
  const detail = buildGameDetail({ state: liveState, game, storeGames: games });
  const lines = day.kind === "past" ? recordsThrough(games, day.etDate) : teamLines(liveState);
  const current = teamLines(liveState);
  const forecasts = new Map(liveState.forecast.teams.map((team) => [team.teamId, team]));
  const lengths = seasonLengths(games);
  const today = day.kind === "today";
  const hasNumber = game.forecast !== null || game.projection !== null;
  const weekday = formatLongDay(game.etDate).split(",")[0];

  return (
    <>
      <PageStamp generatedAt={liveState.generatedAt} />
      <main className="pp-container pb-4 pt-7 sm:pt-11">
        <nav aria-label="Breadcrumb" className="mb-[22px] text-[13px]">
          <SiteLink href={dayHref(game.etDate, day.todayEtDate)} className="back-link text-ink-2 hover:text-ink hover:underline hover:underline-offset-4">
            <span aria-hidden>← </span>
            {weekday}, {formatShortDay(game.etDate)}
          </SiteLink>
        </nav>
        <h1 className="sr-only">
          {teamDisplay(game.awayId).name} at {teamDisplay(game.homeId).name}
        </h1>
        <MatchupHeader game={game} lines={lines} modelVersion={liveState.modelVersion} />
        <div className="mt-14 grid items-start gap-x-[72px] gap-y-14 sm:mt-[72px] lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex min-w-0 flex-col gap-14 sm:gap-[72px]">
            {hasNumber ? <MarginSection game={game} /> : <NoNumber game={game} />}
            {detail.breakdown ? <WhereFrom game={game} breakdown={detail.breakdown} detail={detail} /> : null}
            <SquadsSection squads={squads} tagsShown={game.absences !== null} />
            <OutSection game={game} today={today} inTesting={v2aLine?.text ?? null} />
          </div>
          <aside aria-label="Result, seals and both teams" className="flex min-w-0 flex-col gap-14 sm:gap-[60px]">
            <Result game={game} detail={detail} />
            <Seals game={game} detail={detail} />
            <SeasonSoFar
              today={today}
              teams={[game.awayId, game.homeId].map((teamId) => {
                const forecast = forecasts.get(teamId);
                return {
                  teamId,
                  line: current[teamId],
                  forecast,
                  ratingRank: forecast ? (ranks[teamId] ?? null) : null,
                  season: forecast ? seasonLine(forecast, lengths[teamId] ?? DEFAULT_SEASON_GAMES) : null,
                  next: nextGameFor(games, teamId, game.tipUtc),
                };
              })}
            />
          </aside>
        </div>
      </main>
      {today ? <AutoRefresh live={game.status === "in-progress"} /> : null}
    </>
  );
}
