import type { Metadata } from "next";
import { TopTwentySection } from "@/app/top-20/TopTwentySection";
import { SiteLink } from "@/components/layout/SiteLink";
import { ClassicEloCredit } from "@/components/live/ClassicEloCredit";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { PastTeams, SeasonText } from "@/components/live/PastTeams";
import { RatingsTable } from "@/components/live/RatingsTable";
import { Ticker } from "@/components/live/Ticker";
import { getLiveState, getOddsHistory, getSeasonGames } from "@/lib/live-data/published";
import type { SeasonPhase } from "@/lib/season/types";
import { formatDateTimePt } from "@/lib/utils/dates";
import { pastTeamsView } from "@/lib/view/past-teams";
import { ratingsView } from "@/lib/view/ratings";
import {
  CLASSIC_NOTE,
  PAST_TITLE,
  RANKINGS_DESCRIPTION,
  RANKINGS_INTRO,
  RATINGS_INTRO,
  RATINGS_TITLE,
  championLine,
  pastIntro,
  ratingsNotes,
} from "@/lib/view/ratings-copy";

export const metadata: Metadata = {
  title: "NBA rankings: teams and the Top 20 players",
  description: RANKINGS_DESCRIPTION,
  alternates: { canonical: "/rankings" },
};

const PHASE_LABELS: Record<SeasonPhase, string> = {
  "regular-season": "Regular season",
  "play-in": "Play-in tournament",
  playoffs: "Playoffs",
  complete: "Season complete",
};

/** The page's sections. The strip is what tells a reader what is below 30 rows of teams. `wide` follows the label from 640 px. */
const SECTIONS = [
  { id: "teams", label: "Teams" },
  { id: "past-teams", label: "Past teams" },
  { id: "top-20", label: "Top 20", wide: " players" },
];

export default async function RankingsPage() {
  const [liveState, oddsHistory, games] = await Promise.all([getLiveState(), getOddsHistory(), getSeasonGames()]);
  const { forecast, generatedAt, seasonLabel } = liveState;
  const view = ratingsView(liveState, oddsHistory, games);
  const past = pastTeamsView(liveState);

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={generatedAt} />
      <nav aria-label="On this page" className="border-b border-line">
        <ul className="pp-container flex h-12 gap-[26px] text-[15px]">
          {SECTIONS.map(({ id, label, wide }) => (
            <li key={id} className="flex">
              <a href={`#${id}`} className="inline-flex items-center gap-1.5 font-semibold text-ink underline-offset-4 hover:underline">
                <span>
                  {label}
                  {wide ? <span className="max-sm:hidden">{wide}</span> : null}
                </span>
                <span aria-hidden>↓</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className="pp-container pb-4 pt-7 sm:pt-11">
        <header>
          <h1 className="headline text-32 sm:text-46">Rankings</h1>
          <p className="mt-2.5 max-w-3xl text-15 text-ink-2 text-pretty sm:text-[16px]">{RANKINGS_INTRO}</p>
        </header>

        <section id="teams" aria-labelledby="teams-title" className="mt-8 sm:mt-10">
          <div className="sh !mb-0">
            <h2 id="teams-title">{RATINGS_TITLE}</h2>
            <SiteLink href="/how-it-works#ratings">How it works</SiteLink>
          </div>
          <p className="mt-2 text-14 text-ink-2">
            {/* One string: Safari leaves a gap where a figure ends one text node and the next begins. */}
            {`${seasonLabel} · ${PHASE_LABELS[forecast.phase]} · ${`ratings as of ${formatDateTimePt(generatedAt)}`.replaceAll(" ", "\u00a0")}`}
          </p>
          <p className="mt-2 max-w-3xl text-14 text-ink-2 text-pretty">
            {RATINGS_INTRO} {championLine(past)} (
            <a href="#past-teams" className="pp-link">
              past teams
            </a>
            ).
          </p>
          <div className="mt-5">
            <RatingsTable view={view} exact={forecast.phase !== "regular-season"} />
          </div>

          <div className="sh sh-sub mt-10">
            <h3>Reading the ratings</h3>
          </div>
          <div className={`grid gap-x-10 gap-y-5 md:grid-cols-2 ${view.classicShown ? "min-[85rem]:grid-cols-4" : "xl:grid-cols-3"}`}>
            {ratingsNotes(view).map(({ lead, text }) => (
              <p key={lead} className="text-14 leading-[1.5] text-ink-2 text-pretty">
                <b className="text-ink">{lead}</b> {text}
              </p>
            ))}
            {view.classicShown ? (
              <p className="text-14 leading-[1.5] text-ink-2 text-pretty">
                <b className="text-ink">{CLASSIC_NOTE.lead}</b> {CLASSIC_NOTE.text} <ClassicEloCredit />
              </p>
            ) : null}
          </div>
        </section>

        <section id="past-teams" aria-labelledby="past-teams-title" className="mt-14 sm:mt-[72px]">
          <div className="sh !mb-0">
            <h2 id="past-teams-title">{PAST_TITLE}</h2>
            <SiteLink href="/how-it-works#ratings">How it works</SiteLink>
          </div>
          <p className="mt-2 max-w-3xl text-14 text-ink-2 text-pretty">
            <SeasonText text={pastIntro(past)} />
          </p>
          <PastTeams view={past} />
        </section>

        <TopTwentySection id="top-20" className="mt-14 sm:mt-[72px]" />
      </main>
    </>
  );
}
