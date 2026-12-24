import { AbsenceRows } from "@/components/live/AbsenceList";
import { TeamLink } from "@/components/live/TeamLink";
import { Empty, Note } from "@/components/ui/Note";
import { OpenRow } from "@/components/ui/OpenRow";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { formatReportTime } from "@/lib/utils/dates";
import type { TeamAbsences } from "@/lib/view/odds";
import { teamColor, teamDisplay, teamHref } from "@/lib/view/teams";

/** Eight in each of the two columns; the rest open below them. */
const SHOWN = 16;

const points = (value: number) => (value >= 0.05 ? `−${value.toFixed(1)}` : "0.0");

function TeamRow({ team, max }: { team: TeamAbsences; max: number }) {
  const { shortName } = teamDisplay(team.teamId);
  return (
    <li>
      <OpenRow
        summary={
          <span className="od-out">
            <TeamLink teamId={team.teamId} logo={26} strong link={false} />
            <span aria-hidden>
              <i style={{ width: `${team.points >= 0.05 ? Math.max(0.5, (100 * team.points) / max) : 0}%`, background: teamColor(team.teamId) }} />
            </span>
            <b className="v-fig">
              {points(team.points)}
              <span className="sr-only"> points</span>
            </b>
          </span>
        }
      >
        {team.players.length > 0 ? <AbsenceRows rows={team.players} /> : <p className="v-gray">{`The model counts no ${shortName} player as out.`}</p>}
        <p className="od-out-more">
          <TextLink href={teamHref(team.teamId)}>{`${shortName} page`}</TextLink>
        </p>
      </OpenRow>
    </li>
  );
}

/** Down the first column, then down the second: two lists, so a row that opens moves only its own column. */
function Columns({ teams, max, label }: { teams: TeamAbsences[]; max: number; label: string }) {
  const half = Math.ceil(teams.length / 2);
  return (
    <div className="od-out-cols">
      {[teams.slice(0, half), teams.slice(half)].map((list, i) =>
        list.length > 0 ? (
          <ul key={i} aria-label={i === 0 ? label : `${label}, continued`}>
            {list.map((team) => (
              <TeamRow key={team.teamId} team={team} max={max} />
            ))}
          </ul>
        ) : null,
      )}
    </div>
  );
}

/**
 * Who the season simulation counts as out: the points taken off each team now, the most
 * first, as bars in team colors on one scale. Each row opens to its players.
 */
export function WhoIsOut({
  teams,
  reportAt,
  slateEtDate,
}: {
  teams: TeamAbsences[];
  reportAt: string | null;
  /** The published slate, so a report from another day shows its date. */
  slateEtDate?: string;
}) {
  const max = Math.max(0.1, ...teams.map((team) => team.points));
  const rest = teams.slice(SHOWN);
  return (
    // "absences-title" is the anchor other pages and older links use; the heading keeps "who-is-out", so both land here (NAV-19).
    <section id="absences-title" aria-labelledby="who-is-out" className="v-sec">
      <SectionHead
        id="who-is-out"
        title="Who the odds count as out"
        note={`Points off each rating now${reportAt ? `, report of ${formatReportTime(reportAt, slateEtDate)}` : ""}`}
      />
      {teams.every((team) => team.players.length === 0) ? (
        <Empty title="No current absence counts in the model." />
      ) : (
        <>
          <Columns teams={teams.slice(0, SHOWN)} max={max} label="Points the season odds take off each team now for players currently out" />
          {rest.length > 0 ? (
            <details className="od-more">
              <summary>
                <span>{`${rest.length} more ${rest.length === 1 ? "team" : "teams"}`}</span>
                <span>Fewer teams</span>
              </summary>
              <Columns teams={rest} max={max} label="The other teams" />
            </details>
          ) : null}
        </>
      )}
      <Note>
        Select a team to see its players. Points are the model&apos;s own estimate, not validated player by player. The model counts players listed out or doubtful on the NBA injury report, or who
        missed their team&apos;s last game and are not listed as probable or available; a team that has not filed yet keeps
        only the players who missed its last game. Expected games out come from a return table fitted on past seasons, never
        from reported return dates. A game&apos;s sealed number counts the report in use at its seal instead, weighted by
        status (or, for a team that has not filed yet, these current absences); its game page lists those players.
      </Note>
    </section>
  );
}
