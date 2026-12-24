/**
 * What a game page has beyond the drawing, after it and quieter: both teams' season so far, the
 * season series, and where the numbers come from (squads with their 548 scores, every seal as the
 * ledger has it, and what a seal counts). Every number is published elsewhere on the site.
 */
import type { ReactNode } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { SealLedger } from "@/components/live/GameSeals";
import { PlayerLink } from "@/components/live/PlayerLink";
import { TeamLink } from "@/components/live/TeamLink";
import { OpenRow } from "@/components/ui/OpenRow";
import { SectionHead } from "@/components/ui/SectionHead";
import type { SeasonGame, TeamForecast } from "@/lib/season/types";
import { formatShortDay, formatWeekday } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";
import type { DayGame } from "@/lib/view/day";
import type { GameDetail } from "@/lib/view/game";
import type { Meeting, SeasonSeries } from "@/lib/view/game-teams";
import { basisSentence } from "@/lib/view/injury-report";
import { formatRating } from "@/lib/view/odds";
import { formatScore } from "@/lib/view/players";
import { gameHref } from "@/lib/view/routes";
import type { Squads, SquadSide } from "@/lib/view/squads";
import { formatRecord, ordinal, teamDisplay } from "@/lib/view/teams";

export type SeasonTeam = {
  teamId: string;
  forecast: TeamForecast | null;
  ratingRank: number | null;
  next: SeasonGame | null;
};

function Next({ teamId, next }: { teamId: string; next: SeasonGame | null }) {
  if (!next) return <>–</>;
  const home = next.homeId === teamId;
  return (
    <SiteLink href={gameHref(next.id)}>
      {formatWeekday(next.etDate)}, {formatShortDay(next.etDate)}
      <small>
        {home ? "vs" : "at"} {teamDisplay(home ? next.awayId : next.homeId).code}
      </small>
    </SiteLink>
  );
}

/** Both teams beside each other, as the season forecast has them now. */
export function SeasonSoFar({ teams, past }: { teams: readonly [SeasonTeam, SeasonTeam]; past: boolean }) {
  const row = (label: ReactNode, cell: (team: SeasonTeam) => ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      {teams.map((team) => (
        <td key={team.teamId}>{cell(team)}</td>
      ))}
    </tr>
  );
  const of = (show: (forecast: TeamForecast, team: SeasonTeam) => ReactNode) => {
    const cell = (team: SeasonTeam) => (team.forecast ? show(team.forecast, team) : "–");
    return cell;
  };
  return (
    <section aria-labelledby="season">
      <SectionHead id="season" title="Season so far" note={past ? "As of now, not of that day" : undefined} />
      <table className="ga-season">
        <caption className="sr-only">Both teams as the season forecast has them now</caption>
        <thead>
          <tr>
            <td />
            {teams.map((team) => (
              <th key={team.teamId} scope="col">
                <TeamLink teamId={team.teamId} form={{ base: "code", sm: "short" }} logo={20} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row("Record", of((forecast) => <b>{formatRecord(forecast.wins, forecast.losses)}</b>))}
          {row(
            <>
              Rating <small>points a game against an average team</small>
            </>,
            of((forecast, team) => (
              <>
                <b>{formatRating(forecast.rating)}</b>
                {team.ratingRank ? <small>{ordinal(team.ratingRank)} of 30</small> : null}
              </>
            )),
          )}
          {row(
            <>
              Projected wins <small>range in 8 of 10 simulations</small>
            </>,
            of((forecast) => (
              <>
                <b>{Math.round(forecast.projectedWins)}</b>
                <small>
                  {forecast.projectedWinsP10}–{forecast.projectedWinsP90}
                </small>
              </>
            )),
          )}
          {row("Playoffs", of((forecast) => <b>{formatChance(forecast.makePlayoffs)}</b>))}
          {row("Title", of((forecast) => <b>{formatChance(forecast.champion)}</b>))}
          {row("Next game", (team) => (
            <Next teamId={team.teamId} next={team.next} />
          ))}
        </tbody>
      </table>
      <p className="v-note">
        Odds and projected wins come from the season simulation. Midseason playoff odds are not claimed to be well calibrated, and no skill is
        claimed for title odds. <SiteLink href="/odds">Every team&apos;s odds</SiteLink>
      </p>
    </section>
  );
}

function MeetingRow({ meeting }: { meeting: Meeting }) {
  const body = (
    <>
      <span>
        {meeting.day}
        <small>
          {meeting.at}
          {meeting.kind ? `, ${meeting.kind}` : ""}
        </small>
      </span>
      {meeting.result ? (
        <b className="ga-meet-result">
          <TeamLink teamId={meeting.result.teamId} form="code" logo={20} link={false} /> <span className="v-num">{meeting.result.score}</span>
        </b>
      ) : (
        <span className="ga-meet-result">{meeting.state}</span>
      )}
      <span className="v-gray v-small ga-meet-this">{meeting.current ? "This game" : ""}</span>
    </>
  );
  return (
    <li>
      {meeting.current ? (
        <span className="ga-meet" aria-current="true">
          {body}
        </span>
      ) : (
        <SiteLink href={gameHref(meeting.id)} className="v-go ga-meet">
          {body}
        </SiteLink>
      )}
    </li>
  );
}

export function Series({ series, place }: { series: SeasonSeries; place: string | null }) {
  return (
    <section aria-labelledby="series">
      <SectionHead id="series" title="Season series" note={series.summary ?? undefined} />
      <ol className="ga-series">
        {series.meetings.map((meeting) => (
          <MeetingRow key={meeting.id} meeting={meeting} />
        ))}
      </ol>
      {place ? <p className="v-note">{place}</p> : null}
    </section>
  );
}

/** A finished game's players with what the box score above leaves out: positions, 548 scores, who sat and why. */
function PlayedSquad({ side }: { side: Extract<SquadSide, { kind: "played" }> }) {
  const team = teamDisplay(side.teamId);
  return (
    <div>
      <table className="ga-scores">
        <caption className="sr-only">{team.name}: who played, and each player&apos;s 548 score now</caption>
        <thead>
          <tr>
            <th scope="col">
              <TeamLink teamId={side.teamId} form="short" logo={20} />
            </th>
            <th scope="col">548 score now</th>
          </tr>
        </thead>
        <tbody>
          {side.played.map((row) => (
            <tr key={row.athleteId}>
              <th scope="row">
                <PlayerLink athleteId={row.athleteId} name={row.name} />
                {row.position ? <small>{row.position}</small> : null}
              </th>
              <td className="v-num">{formatScore(row.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {side.didNotPlay.length > 0 ? (
        <>
          <p className="v-gray v-small ga-dnp">Did not play</p>
          <ul className="ga-scores-dnp">
            {side.didNotPlay.map((row) => (
              <li key={row.athleteId}>
                <PlayerLink athleteId={row.athleteId} name={row.name} />
                <span className="v-gray v-small">{row.reason ?? "No reason given"}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** What the 548 score is and is not: beside every table that prints it. */
export function ScoreNote({ squads }: { squads: Squads }) {
  if (!squads.showsScores) return null;
  return (
    <p className="v-note">
      {squads.scoreLabel} It is not a reliable ranking of players. <SiteLink href="/how-it-works/method#score">How the 548 score works</SiteLink>
    </p>
  );
}

/** What the squads of a game to come are, and are not. */
export function SquadNote({ squads }: { squads: Squads }) {
  if (squads.figures !== "season") return null;
  return (
    <p className="v-note">
      Squads are the players known from each team&apos;s stored box scores and injury reports this season, most minutes per game first: not an
      official roster, and a new signing may be missing. Min and Pts are per game for this team this season
      {squads.inProgress ? ", not from this game" : ""}.
    </p>
  );
}

const both = (squads: Squads) => [squads.away, squads.home].filter((side) => side.kind === "played" && side.played.length > 0) as Array<Extract<SquadSide, { kind: "played" }>>;

export function Sources({ game, detail, squads }: { game: DayGame; detail: GameDetail; squads: Squads }) {
  const played = both(squads);
  const { forecast, projection } = game;
  return (
    <section aria-labelledby="sources" className="v-sec">
      <SectionHead id="sources" title="Where the numbers come from" />
      {detail.versions.length > 0 ? (
        <OpenRow
          summary={
            <span className="ga-source">
              <b>Every seal for this game</b> <span className="v-gray">Times, margins, reports and runs</span>
            </span>
          }
        >
          <SealLedger game={game} detail={detail} />
        </OpenRow>
      ) : null}
      {played.length > 0 ? (
        <OpenRow
          summary={
            <span className="ga-source">
              <b>Both squads</b> <span className="v-gray">548 scores now, and who did not play</span>
            </span>
          }
        >
          <div className="v-half ga-scores-both">
            {played.map((side) => (
              <PlayedSquad key={side.teamId} side={side} />
            ))}
          </div>
          <p className="v-note">
            Starters first, by minutes. The 548 score is the one published now
            {squads.throughEtDate ? `, through ${formatShortDay(squads.throughEtDate)}` : ""}, not the player&apos;s score at the time of this game.
          </p>
          <ScoreNote squads={squads} />
        </OpenRow>
      ) : null}
      <OpenRow
        summary={
          <span className="ga-source">
            <b>How a game is sealed</b> <span className="v-gray">And what a number counts</span>
          </span>
        }
      >
        <div className="ga-prose v-prose">
          {game.beforeRecord ? null : (
            <p>
              Each game is sealed from results through the day before its date: a morning seal, then a final seal in the hour before tip with the
              latest NBA injury report. A box score that arrives late can change the ratings between the two. A morning seal made before any usable
              report is reissued once, when one arrives, and both stay in the ledger. The final seal is scored when it exists; otherwise the reissued
              seal is, else the original morning seal, and the game counts as &quot;no final seal&quot;. Every model version keeps its own record;
              v2&apos;s seals carry the policy revision in force when they were issued.
            </p>
          )}
          {detail.breakdown && !detail.breakdown.separated ? (
            <p>Ratings have been updated since this seal, so its rating and home-court parts are shown together.</p>
          ) : null}
          {projection?.withInjuries ? (
            <p>
              {basisSentence(projection.basis, game.etDate)} The seals on game day count the report in use at each seal. The{" "}
              <SiteLink href="/injuries">injury report</SiteLink> has each team&apos;s full list, with reasons and the players the model infers from box
              scores.
            </p>
          ) : null}
          {projection && !projection.withInjuries ? (
            <p>This projection comes from ratings alone and has no injury term: expected absences enter when the game is sealed.</p>
          ) : null}
          {forecast && forecast.absencePoints !== null ? (
            <p>
              A seal counts the players on the report in use, each weighted by how often players with his status did not play, for any reason. A team the
              report marks as not yet submitted is the exception: since policy revision 2 its side counts the team&apos;s current absences, inferred
              from box scores, instead. Team pages and the season odds list current absences, which is who the season simulation counts as out. Unknown
              future injuries, minutes shifting to teammates and matchups are not modeled.
            </p>
          ) : null}
          {forecast && forecast.source === "sealed" ? (
            <p>
              The live estimate uses the score and the time left. It never changes a seal and is never scored. Its values between quarter ends are
              unvalidated, and it allows more spread than the forecast does, so the line can step toward even right after tip.
            </p>
          ) : null}
          <p>
            The market&apos;s line comes from a sportsbook through ESPN with its margin removed. It is a reference only, never a model input, and it is
            shown on finals only. <SiteLink href="/record">The record</SiteLink> sets its Brier beside a model version&apos;s only once that version has
            500 scored games.
          </p>
          <p>
            <SiteLink href="/how-it-works">How it works</SiteLink>
          </p>
        </div>
      </OpenRow>
    </section>
  );
}
