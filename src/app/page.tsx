import type { Metadata } from "next";
import { AutoRefresh } from "@/components/live/AutoRefresh";
import { FrontGames, FrontRatings, RatingMoves, RatingToForecast } from "@/components/live/FrontPage";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { TitleRace, TitleStrip } from "@/components/live/HomePanels";
import { loadDayView, todayEtDate } from "@/lib/live-data/day-loader";
import { getGameCountsByDate, getLiveState, getOddsHistory, getSeasonGames } from "@/lib/live-data/published";
import { nearestGameDay } from "@/lib/view/day-nav";
import { FRONT_STANDFIRST, FRONT_TITLE, SITE_DESCRIPTION, SITE_TAGLINE, exampleCopy } from "@/lib/view/front-copy";
import { daySettled, forecastExample } from "@/lib/view/front-page";
import { ratingsView } from "@/lib/view/ratings";
import { teamLines } from "@/lib/view/teams";

export const metadata: Metadata = {
  title: { absolute: `548 · ${SITE_TAGLINE}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

/**
 * The front page: the team ratings and, beside them, the forecasts made from them. Below
 * 1024 px it is one column, ratings first; while a game is live the games come before them.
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

  // The next game day is read only when it shows: under a finished day, or for the example,
  // which after a night's first final is one of its projections (see forecastExample).
  const example = forecastExample({ state, storeGames, games: day.games });
  const nextDate = example && !daySettled(day.games) ? null : nearestGameDay(counts, today, 1);
  const next = nextDate ? await loadDayView(nextDate) : null;
  const shown = example ?? (next ? forecastExample({ state, storeGames, games: next.games }) : null);
  const live = day.games.some((game) => game.status === "in-progress");

  return (
    <>
      <PageStamp generatedAt={state.generatedAt} />
      <main className={`pp-container fp ${live ? "fp-live" : ""}`}>
        <header className="fp-head">
          <h1 className="headline">{FRONT_TITLE}</h1>
          <p>{FRONT_STANDFIRST}</p>
        </header>
        <FrontRatings view={ratings} generatedAt={state.generatedAt} />
        <div className="fp-side">
          <FrontGames view={day} next={next} lines={lines} scored={state.record.scored} />
          <div className="lg:hidden">
            <TitleStrip state={state} />
          </div>
          <div className="max-lg:hidden">
            <TitleRace state={state} />
          </div>
          <RatingMoves view={ratings} until={state.slateEtDate} />
        </div>
        {shown ? (
          <RatingToForecast
            example={shown}
            copy={exampleCopy({
              example: shown,
              points: Object.fromEntries(ratings.rows.map(({ teamId, points }) => [teamId, points])),
              playoffSpread: state.params.playoffSpread,
              today,
            })}
          />
        ) : null}
      </main>
      <AutoRefresh live={live} />
    </>
  );
}
