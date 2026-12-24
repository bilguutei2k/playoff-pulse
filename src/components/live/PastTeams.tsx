// The past teams on /rankings: what a season's best team, champion and playoff teams averaged,
// then recent and famous teams in one table, with today's highest- and lowest-rated among them.
// Server-rendered, no state. Numbers: src/lib/view/past-teams.ts. Words: ratings-copy.ts.
// Styles: src/app/styles/v-rankings.css.

import { RatingDots } from "@/components/live/RatingDots";
import { TeamLink } from "@/components/live/TeamLink";
import { Figure, Figures } from "@/components/ui/Figures";
import { ELO_AVERAGE } from "@/lib/elo/scale";
import type { PastRow, PastTeamsView } from "@/lib/view/past-teams";
import { PAST_LEGEND, aboveToday, pastNotes } from "@/lib/view/ratings-copy";
import { dotPlace } from "@/lib/view/ratings-list";
import { formatRecord, teamColor } from "@/lib/view/teams";

/** Text whose seasons ("2020-21") and scores ("4–3") stay on one line, with the punctuation after them. */
export function SeasonText({ text }: { text: string }) {
  return text.split(/((?:\d{4}-\d{2}|\d+–\d+)[.,;:)]?)/).map((part, index) =>
    index % 2 === 0 ? (
      part
    ) : (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ),
  );
}

/** How a season ended, with a title in ink so it stands out down the column. */
function Ending({ text }: { text: string }) {
  const title = "Champions";
  if (!text.startsWith(title)) return <SeasonText text={text} />;
  return (
    <>
      <b>{title}</b>
      <SeasonText text={text.slice(title.length)} />
    </>
  );
}

function marksLabel({ elo, after }: PastRow): string {
  return after === null ? `Rating ${elo}` : `Rating ${elo}, after the playoffs ${after}`;
}

export function PastTeams({ view }: { view: PastTeamsView }) {
  const { rows, first, last, averages, axis } = view;
  const scale = { low: axis.domain[0], high: axis.domain[1] };
  return (
    <>
      <h3 className="rk-sub">
        <SeasonText text={`Average rating, ${first} to ${last}`} />
      </h3>
      <Figures columns={4} phoneColumns={2}>
        {averages.map(({ label, elo, above }) => (
          <Figure
            key={label}
            value={elo}
            label={
              <>
                <b>{label}</b>
                <br />
                {aboveToday(above)}
              </>
            }
          />
        ))}
      </Figures>
      <p aria-hidden className="rk-legend rk-past-legend">
        <span className="rk-past-wide">
          <i className="rk-ring" />
          {PAST_LEGEND.before}
        </span>
        <span className="rk-past-wide">
          <i className="rk-dot" />
          {PAST_LEGEND.after}
        </span>
        <span>
          <b>#</b>
          {PAST_LEGEND.rank}
        </span>
      </p>
      <table className="v-table v-table-sticky rk-past">
        <caption className="sr-only">
          Past teams, and today&apos;s highest- and lowest-rated, from the highest rating to the lowest. Each rating is followed by the team&apos;s rank among that
          season&apos;s 30.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="v-left rk-past-season">
              Season
            </th>
            <th scope="col" className="v-left">
              Team
            </th>
            <th scope="col" className="rk-past-record">
              Record
            </th>
            <th scope="col" className="rk-past-rating">
              Rating
            </th>
            <th scope="col" className="rk-past-rank">
              #
            </th>
            <th scope="col" className="rk-past-dots">
              <span className="sr-only">Rating at the end of the regular season and after the playoffs, on one scale</span>
              <span aria-hidden className="rk-past-ticks">
                {axis.ticks.map((tick) => (
                  <span key={tick} className={tick === ELO_AVERAGE ? "rk-past-average" : undefined} style={{ left: `${dotPlace(tick, scale)}%` }}>
                    {tick}
                  </span>
                ))}
              </span>
            </th>
            <th scope="col" className="rk-past-after">
              After playoffs
            </th>
            <th scope="col" className="v-left rk-past-ending">
              How it ended
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const today = row.season === null;
            const record = formatRecord(row.wins, row.losses);
            return (
              <tr key={row.key} className={today ? "rk-past-today" : undefined}>
                <td className="v-left rk-past-season">{row.season ?? "Today"}</td>
                <th scope="row">
                  <TeamLink teamId={row.teamId} form={{ base: "short", xl: "full" }} strong logo={28} link={today} />
                  <span className="rk-past-when">{row.season ?? "today"}</span>
                  <span className="rk-past-detail">
                    {record} · <Ending text={row.ending} />
                  </span>
                </th>
                <td className="rk-past-record">{record}</td>
                <td className="rk-past-rating">{row.elo}</td>
                <td className="rk-past-rank">#{row.rank}</td>
                <td className="rk-past-dots">
                  <RatingDots elo={row.elo} eloNow={row.after} band={null} scale={scale} color={teamColor(row.teamId)} label={marksLabel(row)} ticks={axis.ticks} />
                </td>
                <td className="rk-past-after">{row.after ?? "–"}</td>
                <td className="v-left rk-past-ending">
                  <Ending text={row.ending} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="rk-notes">
        {pastNotes(view).map(({ lead, text }) => (
          <p key={lead}>
            <b>{lead}</b> <SeasonText text={text} />
          </p>
        ))}
      </div>
    </>
  );
}
