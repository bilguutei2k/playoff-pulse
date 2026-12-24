import type { Metadata } from "next";
import { TopTwentySection } from "@/app/top-20/TopTwentySection";
import { ClassicEloCredit } from "@/components/live/ClassicEloCredit";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { PastTeams, SeasonText } from "@/components/live/PastTeams";
import { RatingRanges } from "@/components/live/RatingRanges";
import { RatingsTable } from "@/components/live/RatingsTable";
import { Ticker } from "@/components/live/Ticker";
import { Note } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { getLiveState, getOddsHistory, getSeasonGames } from "@/lib/live-data/published";
import type { SeasonPhase } from "@/lib/season/types";
import { formatDateTimePt } from "@/lib/utils/dates";
import { pastTeamsView } from "@/lib/view/past-teams";
import { ratingsView } from "@/lib/view/ratings";
import {
  CLASSIC_NOTE,
  CLASSIC_SHORT,
  LEGEND,
  PAST_TITLE,
  RANKINGS_DESCRIPTION,
  RANKINGS_INTRO,
  RATINGS_TITLE,
  RATING_NOTE,
  championLine,
  closeNote,
  pastIntro,
  phoneKey,
  ratingsNotes,
  seasonNote,
} from "@/lib/view/ratings-copy";
import { parseRatingsQuery } from "./query";

export const metadata: Metadata = {
  title: "NBA rankings: teams and the Top 20 players",
  description: RANKINGS_DESCRIPTION,
  alternates: { canonical: "/rankings" },
};

const PHASE_LABELS: Record<SeasonPhase, string> = {
  "regular-season": "regular season",
  "play-in": "play-in tournament",
  playoffs: "playoffs",
  complete: "season complete",
};

const METHOD = "/how-it-works/method#ratings";

export default async function RankingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [asked, liveState, oddsHistory, games] = await Promise.all([searchParams, getLiveState(), getOddsHistory(), getSeasonGames()]);
  const { forecast, generatedAt, seasonLabel } = liveState;
  const view = ratingsView(liveState, oddsHistory, games);
  const past = pastTeamsView(liveState);
  const start = parseRatingsQuery(new URLSearchParams(Object.entries(asked).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : []))).toString());
  const season = seasonNote({ since: view.spark?.since ?? null, change7Since: view.change7Since });
  const notes = ratingsNotes(view);
  const { rows, modeled, classicShown, change7Since, spark } = view;

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={generatedAt} />
      <main className="pp-container">
        <PageTitle
          title="Rankings"
          note={
            <span className="v-prose">
              {RANKINGS_INTRO} Below: <a href="#past-teams">past teams</a> and <a href="#top-20">the Top 20</a>.
            </span>
          }
        />

        <section id="teams" aria-labelledby="teams-title" className="rk-teams">
          <h2 id="teams-title" className="sr-only">
            {RATINGS_TITLE}
          </h2>
          <RatingsTable view={{ rows, modeled, classicShown, change7Since, spark }} start={start} exact={forecast.phase !== "regular-season"} />
          <div className="rk-note">
            <Note>
              {closeNote(view)}
              {classicShown ? <span className="v-wide"> {CLASSIC_SHORT}</span> : null}
              <span className="v-narrow">
                {view.band ? " The gray band is the likely range." : ""} {phoneKey(view)}
              </span>
            </Note>
          </div>

          <div className="rk-reading">
            <SectionHead
              as="h3"
              title="Reading the ratings"
              note={`${seasonLabel} ${PHASE_LABELS[forecast.phase]}, ratings as of ${formatDateTimePt(generatedAt)}`}
              right={<TextLink href={METHOD}>How it works</TextLink>}
            />
            <p aria-hidden className="rk-legend rk-ranges-legend">
              <span>
                <i className="rk-ring" />
                {LEGEND.full}
              </span>
              {modeled ? (
                <span>
                  <i className="rk-dot" />
                  {LEGEND.now}
                </span>
              ) : null}
              {view.band ? (
                <span>
                  <i className="rk-band" />
                  {LEGEND.range}
                </span>
              ) : null}
              <span>Under each team, its rating in points per game</span>
            </p>
            <RatingRanges view={view} />
            <div className="rk-notes">
              <p>
                <b>{RATING_NOTE.lead}</b> {RATING_NOTE.text} {championLine(past)} (<a href="#past-teams">past teams</a>).
              </p>
              {[...notes.slice(0, -1), season, ...notes.slice(-1)].map((note) =>
                note ? (
                  <p key={note.lead}>
                    <b>{note.lead}</b> {note.text}
                  </p>
                ) : null,
              )}
              {classicShown ? (
                <p>
                  <b>{CLASSIC_NOTE.lead}</b> {CLASSIC_NOTE.text} <ClassicEloCredit />
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section id="past-teams" aria-labelledby="past-teams-title" className="v-sec">
          <SectionHead id="past-teams-title" title={PAST_TITLE} right={<TextLink href={METHOD}>How it works</TextLink>} />
          <p className="rk-intro">
            <SeasonText text={pastIntro(past)} />
          </p>
          <PastTeams view={past} />
        </section>

        <TopTwentySection id="top-20" />
      </main>
    </>
  );
}
