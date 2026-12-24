import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameMomentProvider } from "@/components/charts/GameMoment";
import { WhyChart } from "@/components/charts/WhyChart";
import { SiteLink } from "@/components/layout/SiteLink";
import { AutoRefresh } from "@/components/live/AutoRefresh";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { GameBoard } from "@/components/live/GameBoard";
import { GameField, GameFieldWait } from "@/components/live/GameField";
import { ScoreNote, SeasonSoFar, Series, Sources, SquadNote, type SeasonTeam } from "@/components/live/GameMore";
import { GameSeals } from "@/components/live/GameSeals";
import { GameTeam } from "@/components/live/GameTeams";
import { Ticker } from "@/components/live/Ticker";
import { Note, Notice } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { loadDayView } from "@/lib/live-data/day-loader";
import { loadGameFlow } from "@/lib/live-data/flow-loader";
import { getGameById, getLiveState, getOddsHistory, getPlayerIndex, getSeasonGames, getShadowV2a, getTeamPlayers } from "@/lib/live-data/published";
import { formatLongDay, formatReportTime } from "@/lib/utils/dates";
import { chartPair } from "@/lib/view/charts/team";
import { whyInput } from "@/lib/view/charts/why";
import type { DayGame } from "@/lib/view/day";
import { buildGameDetail, nextGameFor } from "@/lib/view/game";
import { knownSeals } from "@/lib/view/day-wall";
import { favoriteOf, favoriteText, gameBoard, gameFacts, noForecastText, placeLine, recordsAt, scoreMissing, withoutUnsealed, type Fact } from "@/lib/view/game-board";
import { oddsAround, oddsText, seasonSeries } from "@/lib/view/game-teams";
import { SCORES_NOTICE } from "@/lib/view/how-to-read";
import { gameHref } from "@/lib/view/routes";
import { v2aGameLine } from "@/lib/view/shadow-v2a";
import { buildSquads } from "@/lib/view/squads";
import { ratingRanks, teamDisplay } from "@/lib/view/teams";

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

const renderTime = () => new Date().toISOString();

function Facts({ facts }: { facts: readonly Fact[] }) {
  if (facts.length === 0) return null;
  return (
    <ul className="ga-facts">
      {facts.map(({ lead, text }) => (
        <li key={`${lead}${text}`}>
          {lead ? <b>{lead}</b> : null} {text}
        </li>
      ))}
    </ul>
  );
}

/** A game without a number: why there is none, in place of "Why" and "Seals". */
function NoForecast({ game }: { game: DayGame }) {
  return (
    <section aria-labelledby="no-forecast" className="v-sec">
      <SectionHead id="no-forecast" title="No forecast" />
      <p className="ga-unsealed">{noForecastText(game)}</p>
    </section>
  );
}

/** "Why 85%", or "Why it is even". */
function whyTitle(game: DayGame): string {
  const chance = (game.forecast ?? game.projection)!.homeWinProbability;
  const { code, percent } = favoriteOf(chance, game.homeId, game.awayId);
  return code === "Even" ? "Why it is even" : `Why ${percent}%`;
}

/** The report behind the absences, and what was wrong with it. */
function reportNote(game: DayGame): string | null {
  const { forecast } = game;
  if (!forecast || forecast.absencePoints === null || !forecast.reportAt) return null;
  const at = formatReportTime(forecast.reportAt, game.etDate);
  return forecast.availabilityStale
    ? `The latest injury report could not be read, so the last good one, from ${at}, was used.`
    : `Injury report used: the NBA's of ${at}.`;
}

/** The market's chance on a final, for reference: never beside a projection or a live estimate. */
function marketNote(game: DayGame): string | null {
  if (game.status !== "final" || !game.forecast) return null;
  const provider = game.market?.provider ?? game.marketLine?.provider;
  if (!provider) return "No market line is stored for this game.";
  const chance = game.market ? ` It gave ${favoriteText(favoriteOf(game.market.homeWinProbability, game.homeId, game.awayId)).replace(/^Even$/, "an even game")}.` : "";
  return `Market is ${provider} via ESPN, for reference only.${chance}`;
}

export default async function GamePage({ params }: Params) {
  const { gameId } = await params;
  const stored = await getGameById(gameId);
  if (!stored) notFound();
  const day = await loadDayView(stored.etDate);
  const listed = day.games.find((row) => row.id === gameId);
  if (!listed) notFound();
  const game = withoutUnsealed(knownSeals([listed], day.generatedAt)[0]);

  const today = day.kind === "today";
  // A missed game's chance would come from a forecast nobody sealed: it shows its score only.
  const read = loadGameFlow(day, game.id, { withoutNumber: true });
  const flow = listed.missed ? read.then((line) => line && { ...line, chance: [] }) : read;
  // A final that the job has stored is one small file: the page waits for it, and nothing moves.
  const settled = !today && game.status === "final" && stored.status === "final";
  const [liveState, games, index, awayFile, homeFile, shadowV2a, history, ready] = await Promise.all([
    getLiveState(),
    getSeasonGames(),
    getPlayerIndex(),
    getTeamPlayers(game.awayId),
    getTeamPlayers(game.homeId),
    getShadowV2a(),
    getOddsHistory(),
    settled ? flow : null,
  ]);
  const nowIso = renderTime();
  const detail = buildGameDetail({ state: liveState, game, storeGames: games });
  const squads = buildSquads({ game, index, awayFile, homeFile });
  const pair = chartPair(game.awayId, game.homeId);
  const why = whyInput(game, detail, pair, day.todayEtDate);
  const records = recordsAt(games, day.games, game);
  const board = gameBoard({
    game,
    records,
    pair,
    todayEtDate: day.todayEtDate,
    nowIso,
    overtimes: ready ? Math.max(0, ready.periods.length - 4) : undefined,
  });
  const facts = gameFacts(game);

  // The shadow model v2a's charges beside the published seal shown, where they differ by 0.1 points or more.
  const shownSeal =
    game.forecast?.source === "sealed"
      ? game.sealRows.find((row) => row.issuedAt === game.forecast?.issuedAt && row.modelVersion === game.forecast?.modelVersion)
      : undefined;
  const inTesting = v2aGameLine(shadowV2a, game.id, shownSeal)?.text ?? null;

  const forecasts = new Map(liveState.forecast.teams.map((team) => [team.teamId, team]));
  const ranks = ratingRanks(liveState.forecast.teams);
  // Before and after its day for a final the published odds already count; as they stand before a game.
  const odds = (teamId: string) => {
    if (game.status === "final") return stored.status === "final" ? oddsAround(history, teamId, game.etDate) : null;
    return day.kind === "past" ? null : (forecasts.get(teamId)?.makePlayoffs ?? null);
  };
  const teamNote = (teamId: string) => [records[teamId], oddsText(odds(teamId))].filter(Boolean).join(". ");
  const moved = [game.awayId, game.homeId].some((id) => /\sto\s/.test(oddsText(odds(id)) ?? ""));
  const season = (teamId: string): SeasonTeam => {
    const forecast = forecasts.get(teamId) ?? null;
    return { teamId, forecast, ratingRank: forecast ? (ranks[teamId] ?? null) : null, next: nextGameFor(games, teamId, game.tipUtc, nowIso) };
  };
  const report = reportNote(game);
  const market = marketNote(game);
  const final = game.status === "final";

  return (
    <>
      <PageStamp generatedAt={liveState.generatedAt} />
      <Ticker view={day} current={game.id} phone refresh={false} />
      <main>
        <h1 className="sr-only">
          {teamDisplay(game.awayId).name} at {teamDisplay(game.homeId).name}
        </h1>
        <GameMomentProvider key={game.id}>
          <div className="pp-container ga-top">
            {!day.scoresAvailable || scoreMissing(game, nowIso) ? <Notice>{SCORES_NOTICE}</Notice> : null}
            <GameBoard board={board} />
            <Facts facts={facts} />
          </div>
          {settled || game.status === "scheduled" ? (
            <GameField game={game} flow={ready} />
          ) : (
            <Suspense fallback={<GameFieldWait />}>
              <GameField game={game} flow={flow} />
            </Suspense>
          )}
        </GameMomentProvider>
        <div className="pp-container">
          {why ? (
            <div className="v-sec v-duo">
              <section aria-labelledby="why">
                <SectionHead id="why" title={whyTitle(game)} note={why.hill ? "In points, with room for luck" : "In points"} />
                <WhyChart why={why} />
              </section>
              <GameSeals game={game} detail={detail} />
            </div>
          ) : (
            <NoForecast game={game} />
          )}
          <div className="v-sec v-half">
            <GameTeam
              game={game}
              side={squads.away}
              absences={game.absences?.away ?? null}
              color={pair.away.color}
              score={final ? game.awayScore : null}
              note={teamNote(game.awayId)}
              today={today}
            />
            <GameTeam
              game={game}
              side={squads.home}
              absences={game.absences?.home ?? null}
              color={pair.home.color}
              score={final ? game.homeScore : null}
              note={teamNote(game.homeId)}
              today={today}
            />
          </div>
          <div className="ga-notes">
            {game.absences || market ? (
              <Note>
                {game.absences ? "Points lost are the model's estimate for each absence, not validated player by player. " : null}
                {market ? `${market} ` : null}
                {final && game.forecast ? (
                  <>
                    One game says nothing about skill: see the <SiteLink href="/record">record</SiteLink>.
                  </>
                ) : null}
                {game.projection ? "A projection is never scored." : null}
              </Note>
            ) : null}
            {report ? <Note>{report}</Note> : null}
            {inTesting ? <Note>In testing: {inTesting}</Note> : null}
            {moved ? <Note>Playoff odds are from before that day and after it, so the day&apos;s other games are in the change.</Note> : null}
            <SquadNote squads={squads} />
            {squads.figures === "season" ? <ScoreNote squads={squads} /> : null}
          </div>
          <div className="v-sec v-half">
            <SeasonSoFar teams={[season(game.awayId), season(game.homeId)]} past={!today && day.kind === "past"} />
            <Series series={seasonSeries(games, game)} place={final || game.status === "in-progress" ? placeLine(game) : null} />
          </div>
          <Sources game={game} detail={detail} squads={squads} />
        </div>
      </main>
      {today ? <AutoRefresh live={game.status === "in-progress"} /> : null}
    </>
  );
}
