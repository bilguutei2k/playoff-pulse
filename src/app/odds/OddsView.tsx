/**
 * The odds page from its data: the road to the title, the playoff series once there are any,
 * every team's row, the title race by day, the last moves, the season as lines and who is
 * counted as out. The route loads the data and the address; every number here is published.
 */
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { Ticker } from "@/components/live/Ticker";
import { TitleRibbon } from "@/components/charts/TitleRibbon";
import { EveryTeam } from "@/components/odds/EveryTeam";
import { PlayoffMoves, TitleChange } from "@/components/odds/OddsChanges";
import { OddsLines } from "@/components/odds/OddsLines";
import { SeriesOdds } from "@/components/odds/SeriesOdds";
import { TitleRoad } from "@/components/odds/TitleRoad";
import { WhoIsOut } from "@/components/odds/WhoIsOut";
import { Empty, Note } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { ELO_AVERAGE, ELO_PER_POINT } from "@/lib/elo/scale";
import { titleOddsChange } from "@/lib/season/history";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import type { LiveState, SeasonGame, SeasonPhase } from "@/lib/season/types";
import { formatDateTimePt } from "@/lib/utils/dates";
import { funnel } from "@/lib/view/charts/funnel";
import { oddsRows, teamAbsences } from "@/lib/view/odds";
import { oddsChartData, packSeries, sinceMonth } from "@/lib/view/odds-chart";
import { oddsMoves } from "@/lib/view/odds-moves";
import { roadTeams } from "@/lib/view/odds-road";
import type { OddsQuery } from "./query";

const PHASE_LABELS: Record<SeasonPhase, string> = {
  "regular-season": "Regular season",
  "play-in": "Play-in tournament",
  playoffs: "Playoffs",
  complete: "Season complete",
};

/** The likeliest champions in the list and in the lines' colors. */
const LEADERS = 8;

export function OddsView({
  liveState,
  seasonGames,
  oddsHistory,
  initial,
}: {
  liveState: LiveState;
  seasonGames: readonly SeasonGame[];
  oddsHistory: OddsHistoryFile | null;
  /** The address's state: the conference, the sort, the kept team, the lines' measure. */
  initial: OddsQuery;
}) {
  const { forecast, history, generatedAt } = liveState;
  const modeled = liveState.injury !== null;
  /** Past the regular season a chance of 0 or 1 is a result. */
  const exact = forecast.phase !== "regular-season";
  const rows = oddsRows(liveState, seasonGames);
  const teams = roadTeams(rows);
  const road = funnel(teams, { exact });
  const moves = oddsMoves(oddsHistory, seasonGames);
  const leaders = [...forecast.teams].sort((a, b) => b.champion - a.champion).slice(0, LEADERS);
  const data = oddsChartData(history, oddsHistory);
  const { champion, makePlayoffs, projectedWins } = data;
  const since = sinceMonth(champion.dates);

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={generatedAt} />
      <main>
        <div className="pp-container">
          <div className="od-title">
            <PageTitle
              title="Playoff and title odds"
              note={
                <>
                  Every band is a team&apos;s chance to get that far.{" "}
                  <span className="v-wide">Point at one to follow it, click to keep it.</span>
                  <span className="v-narrow">Tap one to follow it.</span>
                </>
              }
            />
          </div>
          {road ? (
            <section aria-label="The road to the title">
              <TitleRoad funnel={road} chances={Object.fromEntries(teams.map(({ teamId, chances }) => [teamId, chances]))} exact={exact} initial={initial} />
            </section>
          ) : (
            <Empty title="The season odds are not published yet.">They appear with the season&apos;s first simulation.</Empty>
          )}

          {forecast.series.length > 0 ? <SeriesOdds series={forecast.series} /> : null}

          <section aria-labelledby="every-team" className="v-sec">
            <EveryTeam rows={rows} exact={exact} initial={initial} />
            <Note>
              <span className="v-wide">
                Wins: the mark is the average, the band holds 8 in 10 simulations. Seed: the number is the likeliest finish.{" "}
              </span>
              Bars are the chance of each seed: 1 to 6 go straight in, 7 to 10 to the play-in. Bold is an even chance or better.
              Select a row for every number. Rating: {ELO_AVERAGE} is an average team, and {ELO_PER_POINT} points are one point
              per game{modeled ? "; adjusted for who missed past games, to approximate full strength" : ""}.{" "}
              <SiteLink href="/rankings">All ratings</SiteLink>.
            </Note>
            <Note>
              {PHASE_LABELS[forecast.phase]}: from {forecast.iterations.toLocaleString("en-US")} simulations of{" "}
              {exact ? "what is left to play" : "the rest of the season"} with the 548 ratings, run {formatDateTimePt(generatedAt)}, and
              again after games finish{modeled ? " or when the NBA injury report changes who is out" : ""}.{" "}
              <b>Midseason odds are not claimed to be well calibrated, and no skill is claimed for title odds.</b>{" "}
              {modeled
                ? "Known absences are carried for the games a return table expects them to last, except that one still running when the regular season ends currently costs every playoff game (a known issue); injuries that have not happened yet are not simulated."
                : "This forecast comes from the model without the injury term."}{" "}
              <SiteLink href="/how-it-works/method#season-odds">How the season is simulated</SiteLink>.
            </Note>
          </section>

          <section aria-labelledby="title-odds" className="v-sec">
            <SectionHead
              id="title-odds"
              title={since ? `Title odds since ${since}` : "Title odds"}
              note={
                champion.dates.length > 1 ? (
                  <>
                    Stacked to 100%. <span className="v-wide">Point anywhere for that day.</span>
                    <span className="v-narrow">Touch it for any day.</span>
                  </>
                ) : champion.dates.length === 1 ? (
                  "The first day. The chart grows by a day each day."
                ) : undefined
              }
            />
            {champion.dates.length === 0 ? <Empty title="No days yet.">The chart starts with the first published forecast.</Empty> : null}
          </section>
        </div>
        <TitleRibbon series={champion} place="page" />

        <div className="pp-container">
          <div className="v-duo v-sec">
            {moves ? <PlayoffMoves moves={moves} /> : null}
            <TitleChange leaders={leaders} change={titleOddsChange(history)} />
          </div>

          <section aria-labelledby="history-title" className="v-sec">
            <OddsLines
              data={{
                ...(makePlayoffs ? { makePlayoffs: packSeries(makePlayoffs, "makePlayoffs") } : {}),
                champion: packSeries(champion, "champion"),
                ...(projectedWins ? { projectedWins: packSeries(projectedWins, "projectedWins") } : {}),
              }}
              leaders={leaders.map((team) => team.teamId)}
              since={since}
              initial={initial}
            />
          </section>

          {modeled ? (
            <WhoIsOut teams={teamAbsences(liveState)} reportAt={liveState.availability.reportAt} slateEtDate={liveState.slateEtDate} />
          ) : null}
        </div>
      </main>
    </>
  );
}
