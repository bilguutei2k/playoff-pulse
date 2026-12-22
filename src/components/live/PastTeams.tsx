// The past teams on /rankings: what a season's best team, champion and playoff teams averaged,
// then recent and famous teams in one table, with today's highest- and lowest-rated among them.
// Server-rendered, no state. Numbers: src/lib/view/past-teams.ts. Words: ratings-copy.ts.
// Styles: src/app/styles/ratings.css.

import { RatingAxis, RatingStrip } from "@/components/live/RatingStrip";
import { TeamLink } from "@/components/live/TeamLink";
import type { PastRow, PastTeamsView } from "@/lib/view/past-teams";
import { PAST_LEGEND, aboveToday, pastNotes } from "@/lib/view/ratings-copy";
import { formatRecord, teamColor } from "@/lib/view/teams";

/** Text whose seasons ("2020-21") stay on one line, with the punctuation after them. */
export function SeasonText({ text }: { text: string }) {
  return text.split(/(\d{4}-\d{2}[.,;:)]?)/).map((part, index) =>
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
  if (!text.startsWith(title)) return text;
  return (
    <>
      <b className="text-ink">{title}</b>
      {text.slice(title.length)}
    </>
  );
}

function stripLabel({ elo, after }: PastRow): string {
  return after === null ? `Rating ${elo}` : `Rating ${elo}, after the playoffs ${after}`;
}

export function PastTeams({ view }: { view: PastTeamsView }) {
  const { rows, first, last, averages, axis } = view;
  return (
    <>
      <p className="mt-6 text-14 font-bold">
        <SeasonText text={`Average rating, ${first} to ${last}`} />
      </p>
      <dl className="pt-averages">
        {averages.map(({ label, elo, above }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="num pt-average">{elo}</dd>
            <dd>{aboveToday(above)}</dd>
          </div>
        ))}
      </dl>
      <p aria-hidden className="rt-legend pt-legend">
        <span className="rt-md">
          <i className="rt-key-full" />
          {PAST_LEGEND.before}
        </span>
        <span className="rt-md">
          <i className="rt-key-now" />
          {PAST_LEGEND.after}
        </span>
        <span>
          <b>#</b>
          {PAST_LEGEND.rank}
        </span>
      </p>
      <table className="tb ratings-table past-table">
        <caption className="sr-only">
          Past teams, and today&apos;s highest- and lowest-rated, from the highest rating to the lowest. Each rating is followed by the team&apos;s rank among that
          season&apos;s 30.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="rt-md">
              Season
            </th>
            <th scope="col">Team</th>
            <th scope="col" className="nm rt-xl">
              Record
            </th>
            <th scope="col" className="nm">
              Rating
            </th>
            <th scope="col" className="rt-strip rt-md">
              <span className="sr-only">Rating at the end of the regular season and after the playoffs, on one scale</span>
              <RatingAxis axis={axis} />
            </th>
            <th scope="col" className="nm rt-lg">
              After playoffs
            </th>
            <th scope="col" className="rt-xl">
              How it ended
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const today = row.season === null;
            const record = formatRecord(row.wins, row.losses);
            return (
              <tr key={row.key} className={today ? "pt-today" : undefined}>
                <td className="num pt-season rt-md">{row.season ?? "Today"}</td>
                <th scope="row" className="rt-team">
                  <TeamLink teamId={row.teamId} form={{ base: "short", md: "full" }} logo={24} link={today} className="font-bold" />
                  <span className="num pt-when">{row.season ?? "today"}</span>
                  <span className="num rt-detail pt-detail">
                    {record} · <Ending text={row.ending} />
                  </span>
                </th>
                <td className="nm rt-xl">{record}</td>
                <td className="nm">
                  <span className="rt-pair rt-rating">
                    <span>{row.elo}</span>
                    <span className="rt-detail">#{row.rank}</span>
                  </span>
                </td>
                <td className="rt-strip rt-md">
                  <RatingStrip elo={row.elo} band={null} eloNow={row.after} axis={axis} color={teamColor(row.teamId)} label={stripLabel(row)} />
                </td>
                <td className="nm rt-lg">{row.after ?? "–"}</td>
                <td className="pt-ending rt-xl">
                  <Ending text={row.ending} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-6 grid gap-x-10 gap-y-5 lg:grid-cols-3">
        {pastNotes(view).map(({ lead, text }) => (
          <p key={lead} className="max-w-3xl text-14 leading-[1.5] text-ink-2 text-pretty">
            <b className="text-ink">{lead}</b> <SeasonText text={text} />
          </p>
        ))}
      </div>
    </>
  );
}
