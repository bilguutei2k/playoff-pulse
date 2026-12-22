import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { ClassicEloCredit } from "@/components/live/ClassicEloCredit";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { RatingsTable } from "@/components/live/RatingsTable";
import { TeamsTabs } from "@/components/live/TeamsTabs";
import { Ticker } from "@/components/live/Ticker";
import { getLiveState, getOddsHistory, getSeasonGames } from "@/lib/live-data/published";
import type { SeasonPhase } from "@/lib/season/types";
import { formatDateTimePt } from "@/lib/utils/dates";
import { ratingsView } from "@/lib/view/ratings";
import { CLASSIC_NOTE, RATINGS_DESCRIPTION, RATINGS_INTRO, RATINGS_TITLE, ratingsNotes } from "@/lib/view/ratings-copy";

export const metadata: Metadata = {
  title: "NBA team ratings",
  description: RATINGS_DESCRIPTION,
  alternates: { canonical: "/ratings" },
};

const PHASE_LABELS: Record<SeasonPhase, string> = {
  "regular-season": "Regular season",
  "play-in": "Play-in tournament",
  playoffs: "Playoffs",
  complete: "Season complete",
};

export default async function RatingsPage() {
  const [liveState, oddsHistory, games] = await Promise.all([getLiveState(), getOddsHistory(), getSeasonGames()]);
  const { forecast, generatedAt, seasonLabel } = liveState;
  const view = ratingsView(liveState, oddsHistory, games);

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={generatedAt} />
      <TeamsTabs current="ratings" />
      <main className="pp-container pb-4 pt-7 sm:pt-11">
        <header>
          <h1 className="headline text-32 sm:text-46">{RATINGS_TITLE}</h1>
          <p className="mt-2.5 text-15 text-ink-2 sm:text-[16px]">
            {/* One string: Safari leaves a gap where a figure ends one text node and the next begins. */}
            {`${seasonLabel} · ${PHASE_LABELS[forecast.phase]} · ratings as of ${formatDateTimePt(generatedAt)}`}
          </p>
          <p className="mt-2 max-w-3xl text-14 text-ink-2 text-pretty">{RATINGS_INTRO}</p>
        </header>

        <section aria-label="Ratings table" className="mt-7">
          <RatingsTable view={view} exact={forecast.phase !== "regular-season"} />
        </section>

        <section aria-labelledby="reading-title" className="mt-12 sm:mt-14">
          <div className="sh">
            <h2 id="reading-title">Reading the ratings</h2>
            <SiteLink href="/how-it-works#ratings">How it works</SiteLink>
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
      </main>
    </>
  );
}
