import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { InjuryArrive } from "@/components/live/InjuryArrive";
import { InjuryList } from "@/components/live/InjuryList";
import { ChancesLost, InjuryDaySection, InjuryOthers } from "@/components/live/InjuryReport";
import { Ticker } from "@/components/live/Ticker";
import { Empty, Note } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { todayEtDate } from "@/lib/live-data/day-loader";
import { getLiveState, getProjections, getSeasonGames, getTeamInjuryLists } from "@/lib/live-data/published";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LiveState } from "@/lib/season/types";
import { parseInjuriesQuery } from "@/lib/view/filters";
import { buildInjuryPage, type InjuryPage } from "@/lib/view/injury-page";
import { teamDisplay } from "@/lib/view/teams";

export const metadata: Metadata = {
  title: "Injuries: every team's list for its next game",
  description:
    "Every NBA team's injury list for its next game, from the NBA's public injury report, read unofficially, and from box scores, with the points of margin 548's model counts for each player.",
  alternates: { canonical: "/injuries" },
};

const TEAMS = SEASON_TEAMS.map(({ id }) => teamDisplay(id))
  .map(({ id, code, name }) => ({ id, code, name }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** The time of this response: a game past its tip is no longer a next game. */
const renderTime = () => new Date().toISOString();

export default async function InjuriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [lists, projections, state, seasonGames, params] = await Promise.all([
    getTeamInjuryLists(),
    getProjections(),
    getLiveState(),
    getSeasonGames(),
    searchParams,
  ]);
  const today = todayEtDate();
  const view = lists ? buildInjuryPage({ lists, projections, state, seasonGames, nowIso: renderTime(), today }) : null;
  const query = parseInjuriesQuery(new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : []))).toString(), TEAMS);

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={state.generatedAt} />
      <main className="pp-container">
        <PageTitle title="Injuries" note="The points every team is missing in its next games. Each block is a player, by 548's own estimate." />
        {view === null ? (
          <div className="inj-days">
            <Empty title="The injury lists are not published yet." action={<Ways />}>
              They appear here once 548 publishes them. Each game page still lists the players its sealed forecast counts.
            </Empty>
          </div>
        ) : view.days.length === 0 ? (
          <div className="inj-days">
            <Empty title="No team has a game scheduled, so there are no injury lists." action={<Ways />} />
          </div>
        ) : (
          <Report view={view} state={state} today={today} query={query} />
        )}
      </main>
    </>
  );
}

function Ways() {
  return (
    <span className="inj-ways">
      <TextLink href="/games">Today&apos;s games</TextLink>
      <TextLink href="/odds#absences-title">Who the model counts as out</TextLink>
    </span>
  );
}

function Report({
  view,
  state,
  today,
  query,
}: {
  view: InjuryPage;
  state: LiveState;
  today: string;
  query: ReturnType<typeof parseInjuriesQuery>;
}) {
  const games = view.days.flatMap((day) => day.games);
  // A link about one team opens its next game here; otherwise the first row is open, to show what a row holds.
  const asked = query.team === "all" ? null : (games.find((game) => [game.away.teamId, game.home.teamId].includes(query.team))?.gameId ?? null);
  const other = asked ? null : (view.others.find((row) => row.side.teamId === query.team) ?? null);
  const open = asked ?? (other ? null : games[0]?.gameId) ?? null;
  const last = view.days.length - 1;
  return (
    <>
      {asked ? <InjuryArrive key={query.team} row={`game-${asked}`} /> : other ? <InjuryArrive key={query.team} row={`game-${other.gameId}-${query.team}`} /> : null}
      <div className="inj-days">
        {view.days.map((day, index) => (
          <InjuryDaySection
            key={day.etDate}
            day={day}
            scale={view.scale}
            open={open}
            withKey={index === 0}
            href={day.etDate === today ? "/games" : `/games/${day.etDate}`}
          >
            {index === last && view.others.length === 0 ? <EveryPlayer count={view.players.length} /> : null}
          </InjuryDaySection>
        ))}
        <InjuryOthers others={view.others} scale={view.scale} open={other?.side.teamId ?? null} />
        {view.others.length > 0 ? (
          <p className="inj-more">
            <EveryPlayer count={view.players.length} />
          </p>
        ) : null}
      </div>

      <div className={view.chances ? "v-sec v-duo" : "v-sec"}>
        {view.chances ? (
          <section aria-labelledby="chances">
            <SectionHead id="chances" title="Chance lost to injuries" />
            <ChancesLost rows={view.chances} />
            <Note>
              Healthy is the same projection with nobody missing on either side: the same ratings, home court and rest,
              without the injury points. Of each game&apos;s two sides, the one its absences cost more. Projections are never scored.
            </Note>
          </section>
        ) : null}
        <section aria-labelledby="counts">
          <SectionHead id="counts" title="What counts" />
          <WhatCounts table={state.injury?.statusTable ?? null} />
        </section>
      </div>

      <section aria-labelledby="every-player" className="v-sec">
        <SectionHead id="every-player" title="Every player listed" note="Each team's list for its next game" />
        <InjuryList players={view.players} lists={view.teams} teams={TEAMS} initial={query} />
        <Note>
          The season odds count a player out for a number of further games read from a table fitted on past seasons, a rough
          average and never a reported return date. A player 548 does not expect back this season says so instead, on a short list
          kept by hand from public news. A list changes once 548 has read a newer report.
        </Note>
      </section>
    </>
  );
}

function EveryPlayer({ count }: { count: number }) {
  return <a href="#every-player">{`All ${count} players, by team and status`}</a>;
}

/** What puts a player on this page, and how much of him counts: the weights the forecasts themselves use. */
function WhatCounts({ table }: { table: NonNullable<LiveState["injury"]>["statusTable"] | null }) {
  const share = (value: number) => `${Math.round(value * 100)}%`;
  const rows: Array<{ term: string; certain: boolean; text: string }> = [
    { term: "Out", certain: true, text: "On the NBA report. Counts in full." },
    {
      term: "Questionable",
      certain: false,
      text: table
        ? `Counts ${share(table.Q)}, how often players with that tag have sat. Doubtful counts ${share(table.D)}, probable and available ${share(table.P)}.`
        : "Counts in part, by how often players with that tag have sat. So do doubtful, probable and available.",
    },
    { term: "Last report", certain: true, text: "Out on the report before. This game has none yet, or his team has not filed." },
    {
      term: "Missed last game",
      certain: false,
      text: "On no report, but the box score shows he did not play. Once his team has filed without him, he counts 0.",
    },
  ];
  return (
    <>
      <dl className="inj-counts">
        {rows.map((row) => (
          <div key={row.term}>
            <dt>
              <i aria-hidden className={row.certain ? "inj-mark" : "inj-mark inj-mark-open"} />
              {row.term}
            </dt>
            <dd>{row.text}</dd>
          </div>
        ))}
      </dl>
      <Note>
        Points are the model&apos;s estimate, not validated player by player. It does not foresee new injuries, shift minutes to
        teammates or model matchups. These are projections: a sealed forecast counts the report in use when it was made. NBA reports are public and
        read unofficially. <SiteLink href="/how-it-works/method#injuries">How injuries work</SiteLink>
      </Note>
    </>
  );
}
