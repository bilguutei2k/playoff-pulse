import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { TeamLink } from "@/components/live/TeamLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Figure, Figures } from "@/components/ui/Figures";
import { Key } from "@/components/ui/Key";
import { Empty, Note, Notice } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { TeamStrip } from "@/components/ui/TeamStrip";
import { TextLink } from "@/components/ui/TextLink";
import { GameLog, InjuryHistory } from "@/app/players/[athleteId]/PlayerTables";
import { REPORTS_FROM } from "@/app/players/load";
import { teamPlayersHref } from "@/app/players/query";
import { SeasonBars } from "@/app/players/SeasonBars";
import { getLiveState, getPlayerIndex, getTeamInjuryLists, getTeamPlayers } from "@/lib/live-data/published";
import { IMPACT_LABEL, type TeamPlayersFile } from "@/lib/season/player-stats";
import { formatLongDay, formatReportTime, formatShortDay, formatTimePt, formatWeekday } from "@/lib/utils/dates";
import { textWidth } from "@/lib/view/charts/text";
import { MIN_TRUE_SHOTS, positionWord, scoringOf } from "@/lib/view/player-rows";
import { bestText, playerSeason, seasonCount, type PlayerSeason } from "@/lib/view/player-season";
import {
  buildPlayerPage,
  formatAverage,
  formatExpectedMinutes,
  formatImpact,
  formatScore,
  formatShooting,
  inTestingText,
  madeAttempted,
  reportReason,
  scorePartsText,
  scoreShareText,
  statusSourceText,
  statusView,
  type PlayerPage as PlayerPageView,
} from "@/lib/view/players";
import { teamDisplay } from "@/lib/view/teams";

type Params = { params: Promise<{ athleteId: string }> };
type Loaded = { page: PlayerPageView | null; season: PlayerSeason; published: boolean; listsPublished: boolean };

async function load(athleteId: string): Promise<Loaded> {
  if (!/^\d{1,12}$/.test(athleteId)) return { page: null, season: [], published: true, listsPublished: false };
  const [index, lists] = await Promise.all([getPlayerIndex(), getTeamInjuryLists()]);
  if (!index && !lists) return { page: null, season: [], published: false, listsPublished: false };
  const entry = index?.players.find((player) => player.athleteId === athleteId);
  const listTeam = lists?.teams.find((team) => team.rows.some((row) => row.athleteId === athleteId))?.teamId;
  const teamIds = entry?.teamIds ?? (listTeam ? [listTeam] : []);
  const files = (await Promise.all(teamIds.map((teamId) => getTeamPlayers(teamId)))).filter((file): file is TeamPlayersFile => file !== null);
  return {
    page: buildPlayerPage({ athleteId, index, teamFiles: files, lists }),
    // With a team's file missing, part of a season would pass for all of it.
    season: files.length === teamIds.length ? playerSeason(athleteId, files, REPORTS_FROM) : [],
    published: true,
    listsPublished: lists !== null,
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { athleteId } = await params;
  const { page } = await load(athleteId);
  if (!page) return { title: "Player not found" };
  return {
    title: `${page.name}: stats, game log and injuries`,
    // At most 160 characters for the longest name and team (158 today).
    description: `${page.name}, ${teamDisplay(page.teamId).name}: season stats, experimental 548 score, game log, injury listings and what the forecast takes off without him.`,
    alternates: { canonical: `/players/${athleteId}` },
  };
}

const games = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;

/** The name at the largest size that keeps it on one line beside his team's logo, as the team page sets a team's. */
function Head({ page }: { page: PlayerPageView }) {
  const entry = page.entry;
  const former = page.teamIds.filter((teamId) => teamId !== page.teamId);
  const position = positionWord(page.position);
  return (
    <header className="ply-title" style={{ "--em": textWidth(page.name, 1000, 800) / 1000 } as React.CSSProperties}>
      <div className="ply-title-in">
        <div className="ply-title-name">
          <TeamLogo teamId={page.teamId} size={56} />
          <h1>{page.name}</h1>
        </div>
        <div className="ply-title-note">
          <p>
            <TeamLink teamId={page.teamId} form="full" className="ply-title-team" />
            {position ? `, ${position}` : ""}
          </p>
          {entry && entry.games > 0 ? (
            <p>
              {games(entry.games)}, {entry.starts} {entry.starts === 1 ? "start" : "starts"}
            </p>
          ) : null}
          {former.length > 0 ? (
            <p>
              Earlier this season:{" "}
              {former.map((teamId, index) => (
                <span key={teamId}>
                  {index > 0 ? ", " : ""}
                  <TeamLink teamId={teamId} className="ply-title-team" />
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/** His row on his team's injury list for its next game, where it comes from, and what the model does with it. */
function Status({ page, listsPublished }: { page: PlayerPageView; listsPublished: boolean }) {
  const status = page.status;
  if (!status) {
    if (!listsPublished) return null;
    return (
      <Notice>
        Not on his team&apos;s injury list for its next game. <SiteLink href="/injuries">Injury report</SiteLink>
      </Notice>
    );
  }
  const next = status.nextGame;
  const source = statusSourceText(status, status.reportAt ? formatReportTime(status.reportAt, next.etDate) : null);
  const reason = reportReason(status.reason);
  const points = status.points >= 0.05 ? status.points.toFixed(1) : status.points > 0 ? "less than 0.1" : null;
  return (
    <Notice>
      <b>{statusView(status).label}</b>
      {reason ? `, ${reason}` : ""}
      {status.notExpectedBack ? <>. {status.notExpectedBack}</> : null}. Next game{" "}
      <SiteLink href={`/game/${next.gameId}`}>
        {formatWeekday(next.etDate)} {formatShortDay(next.etDate)}, {formatTimePt(next.tipUtc)}
      </SiteLink>{" "}
      {next.home ? "vs" : "at"} <TeamLink teamId={next.opponentId} />.{" "}
      <span className="v-gray">
        Source: {source}.
        {points
          ? ` The model takes ${points} points off his team's expected margin for that game, weighted by his status.`
          : status.source === "box-score" && status.reportAt
            ? " He counts 0 for that game: his team is on the report and he is not listed, as at a seal."
            : ""}
      </span>
    </Notice>
  );
}

function Averages({ page }: { page: PlayerPageView }) {
  const entry = page.entry;
  const per = entry?.perGame;
  if (!entry || !per) return <p className="ply-idle">He has not played a game this season.</p>;
  const { trueShooting, trueShots } = scoringOf(entry);
  const { shooting, totals } = entry;
  const made = (ratio: number | null, hits: number, tries: number) => ({ value: ratio === null ? "–" : `${formatShooting(ratio)}%`, detail: madeAttempted(hits, tries) });
  const rest: Array<{ label: string; value: string; detail?: string }> = [
    { label: "steals", value: formatAverage(per.steals) },
    { label: "blocks", value: formatAverage(per.blocks) },
    { label: "turnovers", value: formatAverage(per.turnovers) },
    { label: "field goals", ...made(shooting.fieldGoal, totals.fieldGoalsMade, totals.fieldGoalsAttempted) },
    { label: "threes", ...made(shooting.threePoint, totals.threePointersMade, totals.threePointersAttempted) },
    { label: "free throws", ...made(shooting.freeThrow, totals.freeThrowsMade, totals.freeThrowsAttempted) },
    { label: "true shots per 36", value: trueShots === null ? "–" : trueShots.toFixed(1) },
  ];
  return (
    <>
      <div className="ply-averages">
        <Figures columns={5}>
          <Figure value={formatAverage(per.points)} label="Points a game" />
          <Figure value={formatAverage(per.rebounds)} label="Rebounds" />
          <Figure value={formatAverage(per.assists)} label="Assists" />
          <Figure value={formatAverage(per.minutes)} label="Minutes" />
          <Figure
            value={trueShooting === null ? "–" : trueShooting.toFixed(1)}
            unit={trueShooting === null ? undefined : "%"}
            label={trueShooting === null ? `True shooting, under ${MIN_TRUE_SHOTS} shots` : "True shooting"}
          />
        </Figures>
      </div>
      <dl className="ply-rest">
        {rest.map(({ label, value, detail }) => (
          <div key={label}>
            <dt>
              {label}
              {detail ? (
                <>
                  {" "}
                  <span className="v-num">{detail}</span>
                </>
              ) : null}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Score({ page }: { page: PlayerPageView }) {
  const { score, scoreBox, scoreOnCourt } = page;
  return (
    <section aria-labelledby="score">
      <SectionHead id="score" title="548 score" note={score === null ? "Experimental" : scoreOnCourt !== null ? "Experimental, box scores plus lineups" : "Experimental, box scores only"} />
      <div className="ply-numbers">
        <p>
          <b className="ply-number">{formatScore(score)}</b>
          {score !== null ? "per 100 possessions" : null}
        </p>
        {scoreOnCourt !== null ? (
          <>
            <p>
              <b className="ply-number ply-part">{formatScore(scoreBox)}</b>box score
            </p>
            <p>
              <b className="ply-number ply-part">{formatScore(scoreOnCourt)}</b>on the floor
            </p>
          </>
        ) : null}
      </div>
      <div className="ply-prose v-prose">
        <p className="ply-label">{page.scoreLabel}</p>
        {score === null ? (
          <p>
            {page.scorePublished
              ? "He has no box score this season or in the three seasons before, so there is no 548 score for him."
              : "The 548 score is not published yet. It appears here after the next update."}
          </p>
        ) : scoreOnCourt !== null ? (
          <>
            <p>
              {scorePartsText(scoreBox, scoreOnCourt)}. Together, {formatScore(score)} means his team {score < 0 ? "loses" : "gains"} about{" "}
              {Math.abs(score).toFixed(1)} points per 100 possessions with him on the floor compared with an average player.
            </p>
            <p>
              <b>Box score:</b> what his box-score line says. {scoreShareText(page.scoreShare, true) ?? ""}
            </p>
            <p>
              <b>On the floor:</b> what his lineups&apos; results add or take away beyond that, measured over several seasons and updated every
              three weeks
              {page.scoreCheckpoint
                ? ` (last on ${formatLongDay(page.scoreCheckpoint)})`
                : " (so far this season it is the value carried from earlier seasons; this season's lineups enter at the next update)"}
              . It is small by design.
            </p>
          </>
        ) : (
          <p>
            {formatScore(score)} means that, judged from box scores, his team {score < 0 ? "loses" : "gains"} about {Math.abs(score).toFixed(1)}{" "}
            points per 100 possessions with him on the floor compared with an average player. {scoreShareText(page.scoreShare) ?? ""}
          </p>
        )}
        <p>
          {scoreOnCourt !== null
            ? "It is not a reliable ranking of players: the box score cannot see most defense, and the on-court part does not isolate defense or any single skill."
            : "It cannot see most defense and is not a reliable ranking of players."}{" "}
          The forecast does not use it. <SiteLink href="/how-it-works/method#score">How the 548 score works</SiteLink>
        </p>
      </div>
    </section>
  );
}

function Impact({ page }: { page: PlayerPageView }) {
  const minutes = formatExpectedMinutes(page.expectedMinutes);
  const idle = !page.entry || page.entry.games === 0;
  return (
    <section aria-labelledby="impact">
      <SectionHead id="impact" title="548 impact" note="What the forecast uses" />
      <div className="ply-numbers">
        <p>
          <b className="ply-number">{formatImpact(page.impact)}</b>
          {page.impact !== null ? "points a game" : null}
        </p>
        {minutes !== null ? (
          <p>
            <b className="ply-number ply-part">{minutes}</b>expected minutes
          </p>
        ) : null}
      </div>
      <div className="ply-prose v-prose">
        <p className="ply-label">{IMPACT_LABEL}</p>
        <p>
          What the forecast subtracts from his team&apos;s expected margin in a game he sits. It still comes from the older Game Score method,
          not from the 548 score.
        </p>
        <p>
          {page.impact === null
            ? "The model has no record of him yet, so it counts nothing when he is out."
            : idle
              ? "He has no box score this season, so it comes from his box scores in earlier seasons of the model's replay, which starts in 2020-21. It does not move minutes to teammates, and it is not a ranking of players."
              : "It comes from his box scores in the model's replay of the season. It does not move minutes to teammates, and it is not a ranking of players."}{" "}
          <SiteLink href="/how-it-works/method#injuries">How injuries work</SiteLink>
        </p>
        {page.inTesting ? (
          <p className="v-num">
            {inTestingText(page.inTesting)}. Not what the forecast uses.{" "}
            <SiteLink href="/how-it-works/method#minutes-in-testing">What this is</SiteLink>
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default async function PlayerPage({ params }: Params) {
  const { athleteId } = await params;
  const [{ page, season, published, listsPublished }, { generatedAt }] = await Promise.all([load(athleteId), getLiveState()]);
  if (!published) {
    return (
      <>
        <TeamStrip />
        <main className="pp-container">
          <PageTitle title="Players" />
          <div className="ply-empty">
            <Empty
              title="Player pages are not published yet."
              action={
                <span className="ply-links">
                  <TextLink href="/players">All players</TextLink>
                  <TextLink href="/teams">Standings</TextLink>
                </span>
              }
            >
              They appear once 548 publishes this season&apos;s player stats.
            </Empty>
          </div>
        </main>
      </>
    );
  }
  if (!page) notFound();

  const played = page.log.filter((row) => row.entry.played).length;
  const sat = page.log.length - played;
  const best = bestText(season);
  return (
    <>
      <TeamStrip label="Players by team" current={page.teamId} hrefFor={teamPlayersHref} />
      <PageStamp generatedAt={generatedAt} />
      <main className="pp-container">
        <nav aria-label="Breadcrumb" className="ply-back">
          <SiteLink href="/players">
            <span aria-hidden>← </span>All players
          </SiteLink>
        </nav>
        <Head page={page} />
        <Averages page={page} />
        <div className="ply-now">
          <Status page={page} listsPublished={listsPublished} />
        </div>

        {played > 0 && season.length > 0 ? (
          <section aria-labelledby="season" className="v-sec">
            <SectionHead
              id="season"
              title={seasonCount(season)}
              note={best ? `Points by game. ${best}` : "Points by game"}
              right={
                <Key
                  items={[
                    { mark: "won", label: "Played" },
                    { mark: "lost", label: "Did not play" },
                  ]}
                />
              }
            />
            <SeasonBars name={page.name} season={season} games={played} size="page" />
          </section>
        ) : null}

        <div className="v-sec v-duo">
          <Score page={page} />
          <Impact page={page} />
        </div>

        <section aria-labelledby="log" className="v-sec">
          <SectionHead id="log" title="Game log" note={page.log.length > 0 ? "Most recent first" : undefined} />
          {page.log.length > 0 ? (
            <>
              <GameLog page={page} />
              <Note>
                Each stored box score that lists him: {played} played
                {sat > 0 ? `, ${sat} on the box score without playing, with ESPN's reason` : ""}. A game whose box score does not list him is not
                in this table. FG, 3P and FT are made–attempted. Averages count games he played.
              </Note>
            </>
          ) : (
            <p className="ply-idle">No stored box score lists him yet.</p>
          )}
        </section>

        <section aria-labelledby="history" className="v-sec">
          <SectionHead id="history" title="Injury history" note="NBA injury report" />
          {page.listings.length > 0 ? (
            <>
              <InjuryHistory page={page} />
              <Note>
                Each finished game for which the report in use before tip listed him, and whether he then played. Stored reports begin on{" "}
                {formatLongDay(REPORTS_FROM)}.
              </Note>
            </>
          ) : (
            <p className="ply-idle">The NBA injury report has not listed him before a finished game since {formatLongDay(REPORTS_FROM)}.</p>
          )}
        </section>
      </main>
    </>
  );
}
