import { PlayerLink } from "@/components/live/PlayerLink";
import { formatAverage } from "@/lib/view/players";
import { attendanceText, type Attendance, type RosterMark } from "@/lib/view/team-season";

const MARK: Record<Attendance, string> = { played: "<i></i>", out: "<i class=o></i>", unlisted: "<i class=x></i>" };

/**
 * A row a player, a mark a game: solid he played, hollow he did not, a dot he was not listed.
 * On a phone the marks take a line of their own and the averages stay in the table of season
 * figures. The marks are one string of our own characters: a season is 82 a player, and as
 * elements each would travel twice.
 */
export function WhoHasPlayed({ rows, games }: { rows: readonly RosterMark[]; games: string }) {
  return (
    <div className="te-roster">
      <div aria-hidden className="te-player te-player-head">
        <span>Player</span>
        <span>Status</span>
        <span>{games}</span>
        <span>Min</span>
        <span>Pts</span>
        <span>Reb</span>
        <span>Ast</span>
        <span>Points lost</span>
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.key} className="te-player">
            <span className="te-player-name">
              <PlayerLink athleteId={row.athleteId} name={row.name} className="te-name" />
              {row.position ? <span className="te-position">{row.position}</span> : null}
            </span>
            <span className="te-player-status" data-strong={row.strong ? "" : undefined}>
              {row.status}
              {row.earlier ? <small> (earlier)</small> : null}
            </span>
            <span
              className="te-marks"
              role="img"
              aria-label={attendanceText(row.marks)}
              style={{ "--n": Math.max(1, row.marks.length) } as React.CSSProperties}
              dangerouslySetInnerHTML={{ __html: row.marks.map((mark) => MARK[mark]).join("") }}
            />
            {(["minutes", "points", "rebounds", "assists"] as const).map((key) => (
              <span key={key} className="te-average v-num">
                {row.averages ? (
                  <>
                    {formatAverage(row.averages[key])}
                    <span className="sr-only">{` ${key} a game`}</span>
                  </>
                ) : null}
              </span>
            ))}
            <b className="te-player-points v-num">
              {row.points >= 0.05 ? (
                <>
                  {`−${row.points.toFixed(1)}`}
                  <span className="sr-only"> points of margin lost</span>
                </>
              ) : null}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}
