import type { Metadata } from "next";
import { AutoRefresh } from "@/components/live/AutoRefresh";
import { FrontGames, FrontRatings, FrontTitleRace, RatingMoves, RatingToForecast } from "@/components/live/FrontPage";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { PageTitle } from "@/components/ui/PageTitle";
import { impliedSpread } from "@/lib/season/spread";
import { loadDayView, todayEtDate } from "@/lib/live-data/day-loader";
import { getGameCountsByDate, getLiveState, getOddsHistory, getSeasonGames } from "@/lib/live-data/published";
import { nearestGameDay } from "@/lib/view/day-nav";
import { FRONT_STANDFIRST, FRONT_TITLE, SITE_DESCRIPTION, SITE_TAGLINE, exampleCopy } from "@/lib/view/front-copy";
import { daySettled, forecastExample } from "@/lib/view/front-page";
import { oddsChartData } from "@/lib/view/odds-chart";
import { ratingsView } from "@/lib/view/ratings";
import { teamLines } from "@/lib/view/teams";

export const metadata: Metadata = {
  title: { absolute: `548 · ${SITE_TAGLINE}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

/**
 * The front page: the thirty ratings, then the forecasts made from them. The order is the same
 * at every width and every hour, ratings first.
 */
export default async function FrontPage() {
  const today = todayEtDate();
  const [state, day, history, storeGames, counts] = await Promise.all([
    getLiveState(),
    loadDayView(today),
    getOddsHistory(),
    getSeasonGames(),
    getGameCountsByDate(),
  ]);
  const ratings = ratingsView(state, history, storeGames);
  const lines = teamLines(state);
  const points = Object.fromEntries(ratings.rows.map((row) => [row.teamId, row.points]));
  const titleOdds = oddsChartData(state.history, history).champion;

  // The next game day is read only when it shows: under a finished day, or for the example,
  // which after a night's first final is one of its projections (see forecastExample).
  const example = forecastExample({ state, storeGames, games: day.games });
  const nextDate = example && !daySettled(day.games) ? null : nearestGameDay(counts, today, 1);
  const next = nextDate ? await loadDayView(nextDate) : null;
  const shown = example ?? (next ? forecastExample({ state, storeGames, games: next.games }) : null);
  const forecast = shown ? (shown.game.forecast ?? shown.game.projection) : null;
  const spread = forecast ? impliedSpread(forecast.expectedMargin, forecast.homeWinProbability) : 0;

  return (
    <>
      <PageStamp generatedAt={state.generatedAt} />
      <main className="fr-page">
        <div className="pp-container">
          <PageTitle title={FRONT_TITLE} note={FRONT_STANDFIRST} />
        </div>
        <FrontRatings view={ratings} generatedAt={state.generatedAt} />
        <FrontGames view={day} next={next} lines={lines} scored={state.record.scored} />
        <div className="v-sec pp-container">
          <div className={titleOdds.dates.length > 0 ? "v-duo" : ""}>
            <RatingMoves view={ratings} until={state.slateEtDate} />
            {titleOdds.dates.length > 0 ? <FrontTitleRace series={titleOdds} simulations={state.forecast.iterations} /> : null}
          </div>
        </div>
        {shown ? (
          <RatingToForecast
            example={shown}
            copy={exampleCopy({ example: shown, points, playoffSpread: state.params.playoffSpread, spread, today })}
            points={points}
            spread={spread}
          />
        ) : null}
      </main>
      <AutoRefresh live={day.games.some((game) => game.status === "in-progress")} />
    </>
  );
}
