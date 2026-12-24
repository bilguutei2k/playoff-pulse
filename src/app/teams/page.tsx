import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Ticker } from "@/components/live/Ticker";
import { StandingsSwitch } from "@/components/teams/StandingsSwitch";
import { Key } from "@/components/ui/Key";
import { Note } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { ELO_AVERAGE } from "@/lib/elo/scale";
import { getLiveState, getSeasonGames } from "@/lib/live-data/published";
import type { Conference } from "@/lib/season/types";
import { formatChance } from "@/lib/utils/format";
import { formatRating } from "@/lib/view/odds";
import { formatElo } from "@/lib/view/rating-format";
import {
  barShare,
  formatGamesBehind,
  parseStandingsFigure,
  standings,
  type Standings,
  type StandingsRow,
} from "@/lib/view/standings-page";
import { formatRecord, ordinal, teamColor, teamHref } from "@/lib/view/teams";

export const metadata: Metadata = {
  title: "NBA standings",
  description:
    "All 30 NBA teams in conference order with their record, 548 rating, playoff and title odds. Each links to a team page with its schedule and forecasts.",
  alternates: { canonical: "/teams" },
};

/** As drawn on a wide window, West at the left. Below 1024px the East comes first (v-standings.css). */
/** East first, as phones print them; side by side, v-standings.css puts West at the left. */
const CONFERENCES: Conference[] = ["East", "West"];

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [liveState, seasonGames, query] = await Promise.all([getLiveState(), getSeasonGames(), searchParams]);
  const { conferences, full } = standings(liveState, seasonGames);
  const { phase, iterations } = liveState.forecast;
  const exact = phase !== "regular-season";
  return (
    <>
      <Ticker />
      <PageStamp generatedAt={liveState.generatedAt} />
      <main className="pp-container">
        <StandingsSwitch initial={parseStandingsFigure(query.show)}>
          <div className="st-pic">
            {CONFERENCES.map((conference) => (
              <section key={conference} aria-labelledby={`st-${conference}`} className="st-conf" data-side={conference}>
                <div className="st-head">
                  <h2 id={`st-${conference}`}>{conference}</h2>
                  <p className="st-what">
                    <span data-figure="playoffs">Chance to make the playoffs</span>
                    <span data-figure="title">{`Chance to win the title, a full bar is ${Math.round(full.title * 100)}%`}</span>
                    <span data-figure="wins">{`Projected wins, a full bar is ${full.wins}`}</span>
                  </p>
                </div>
                <ol>
                  {conferences[conference].map((row) => (
                    <Row key={row.teamId} row={row} full={full} exact={exact} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
          <div className="st-foot">
            <p className="v-note">
              {`In order of record today. Places 1 to 6 go straight to the playoffs, 7 to 10 to the play-in. From ${iterations.toLocaleString("en-US")} simulations; midseason odds are not claimed to be well calibrated, and no skill is claimed for title odds.`}{" "}
              <span className="v-narrow st-inline">Marks are the last ten games: solid, won.</span>
            </p>
            <div className="v-wide">
              <Key items={[{ label: "Last ten" }, { mark: "won", label: "Won" }, { mark: "lost", label: "Lost" }]} />
            </div>
          </div>
        </StandingsSwitch>

        <section className="v-sec" aria-labelledby="in-numbers">
          <SectionHead
            id="in-numbers"
            title="In numbers"
            right={<TextLink href="/rankings">All 30 by rating</TextLink>}
          />
          <div className="st-tables">
            {CONFERENCES.map((conference) => (
              <NumbersTable key={conference} conference={conference} rows={conferences[conference]} exact={exact} />
            ))}
          </div>
          <Note>
            {`${liveState.seasonLabel}. Rating is the 548 rating: ${ELO_AVERAGE} is an average team, Points says the same in points per game, and Rank is the place among all 30. Level records are ordered by wins, then by rating; the NBA's tiebreakers decide seeds in the simulation, so a tied team's place here can differ from its seed. The chance to make the playoffs includes winning through the play-in.`}{" "}
            <SiteLink href="/odds">Every team&apos;s odds</SiteLink>
          </Note>
        </section>
      </main>
    </>
  );
}

function Row({ row, full, exact }: { row: StandingsRow; full: Standings["full"]; exact: boolean }) {
  const { place, last } = row;
  const won = last.filter(Boolean).length;
  const width = {
    "--st-playoffs": `${barShare(row.makePlayoffs, full.playoffs, exact)}%`,
    "--st-title": `${barShare(row.champion, full.title, exact)}%`,
    "--st-wins": `${barShare(row.projectedWins, full.wins, exact)}%`,
    background: teamColor(row.teamId),
  } as React.CSSProperties;
  return (
    <li className="st-row" data-cut={place === 7 || place === 11 ? "" : undefined}>
      <SiteLink href={teamHref(row.teamId)} className="v-go st-go">
        <span className="st-place">
          <span aria-hidden>{place}</span>
          <span className="sr-only">{`${ordinal(place)} in the ${row.conference}: `}</span>
        </span>
        <span className="st-logo">
          <TeamLogo teamId={row.teamId} size={48} />
        </span>
        <span className="st-team">
          <b>{row.shortName}</b>
          <span className="st-record">
            {formatRecord(row.wins, row.losses)}
            {last.length > 0 ? (
              <>
                <span aria-hidden className="st-last">
                  {last.map((win, index) => (
                    <i key={index} data-lost={win ? undefined : ""} />
                  ))}
                </span>
                <span className="sr-only">{`, won ${won} of the last ${last.length}`}</span>
              </>
            ) : null}
          </span>
        </span>
        <span aria-hidden className="st-bar">
          <i style={width} />
        </span>
        <b className="st-value v-num">
          <span data-figure="playoffs">
            <span className="sr-only">, playoff chance </span>
            {formatChance(row.makePlayoffs, { exact })}
          </span>
          <span data-figure="title">
            <span className="sr-only">, title chance </span>
            {formatChance(row.champion, { exact })}
          </span>
          <span data-figure="wins">
            <span className="sr-only">, projected wins </span>
            {Math.round(row.projectedWins)}
          </span>
        </b>
      </SiteLink>
    </li>
  );
}

/** The same thirty teams as figures: every column at once, for reading rather than for the eye. */
function NumbersTable({ conference, rows, exact }: { conference: Conference; rows: StandingsRow[]; exact: boolean }) {
  return (
    <table className="v-table st-table" data-side={conference}>
      <caption className="sr-only">{`${conference}ern Conference in figures`}</caption>
      <thead>
        <tr>
          <th scope="col" className="v-left st-num">
            <span className="sr-only">Place</span>
          </th>
          <th scope="col" className="v-left">{conference}</th>
          <th scope="col" className="st-from-640">Record</th>
          <th scope="col" className="st-from-640">
            <abbr title="Games behind">GB</abbr>
          </th>
          <th scope="col">Rating</th>
          <th scope="col" className="st-from-640">Points</th>
          <th scope="col" className="st-from-640">Rank</th>
          <th scope="col">Playoffs</th>
          <th scope="col">Title</th>
          <th scope="col" className="st-from-380">Wins</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const behind = formatGamesBehind(row.behind);
          return (
            <tr key={row.teamId} data-cut={row.place === 7 || row.place === 11 ? "" : undefined}>
              <td className="v-left v-gray">{row.place}</td>
              <th scope="row" className="v-left">
                <SiteLink href={teamHref(row.teamId)} className="st-name">
                  {row.shortName}
                </SiteLink>
                <span className="st-under">
                  {`${formatRecord(row.wins, row.losses)}${row.behind > 0 ? `, ${behind} back` : ""}`}
                </span>
              </th>
              <td className="st-from-640">{formatRecord(row.wins, row.losses)}</td>
              <td className="st-from-640">{behind}</td>
              <td>
                {formatElo(row.rating)}
                <span className="st-under">{`${formatRating(row.rating)}, #${row.ratingRank}`}</span>
              </td>
              <td className="st-from-640">{formatRating(row.rating)}</td>
              <td className="st-from-640">{row.ratingRank}</td>
              <td>{formatChance(row.makePlayoffs, { exact })}</td>
              <td>{formatChance(row.champion, { exact })}</td>
              <td className="st-from-380">{Math.round(row.projectedWins)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
