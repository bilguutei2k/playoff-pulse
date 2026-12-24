import { PlayerLink } from "@/components/live/PlayerLink";
import type { PublishedAbsence } from "@/lib/season/types";
import { listPoints, type InjuryBlock } from "@/lib/view/injury-report";
import { statusSourceLabel } from "@/lib/view/players";
import type { AbsenceGapPart } from "@/lib/view/team-page";

/** A team's list for its next game: who, the status and where it is from, the reason, and what the model counts. */
export function NextGameInjuries({ block }: { block: InjuryBlock }) {
  return (
    <>
      <div aria-hidden className="te-injury te-injury-head">
        <span>Player</span>
        <span>Status</span>
        <span>Reason</span>
        <span>Points</span>
      </div>
      <ul>
        {block.rows.map((row) => (
          <li key={row.key} className="te-injury">
            <PlayerLink athleteId={row.athleteId} name={row.name} className="te-name" />
            <span>{row.source === "report" ? row.statusView.label : row.statusView.label.replace(" (earlier report)", "")}</span>
            <span className="v-gray">
              {[row.notExpectedBack, row.source === "report" ? null : statusSourceLabel(row), row.reason].filter(Boolean).join(", ") || "No reason given"}
            </span>
            <b className="v-num">
              {row.pointsText}
              <span className="sr-only"> points of margin</span>
            </b>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Who the season simulation counts as out, what each costs a game and how long he is expected to miss. */
export function SeasonAbsences({ rows }: { rows: readonly PublishedAbsence[] }) {
  return (
    <>
      <div aria-hidden className="te-out te-out-head">
        <span>Player</span>
        <span>Expected out</span>
        <span>Points</span>
      </div>
      <ul>
        {rows.map((row) => {
          const games = Math.round(row.expectedGames);
          return (
            <li key={row.athleteId} className="te-out">
              <span>
                <PlayerLink athleteId={row.athleteId} name={row.name} className="te-name" />
                {row.notExpectedBack ? <span className="te-line-note">{row.notExpectedBack.label}</span> : null}
              </span>
              <span className="v-gray">
                {row.notExpectedBack ? "Rest of season" : games < 1 ? "Under a game" : `About ${games} ${games === 1 ? "game" : "games"}`}
              </span>
              <b className="v-num">
                {listPoints(row.points)}
                <span className="sr-only"> points of margin a game</span>
              </b>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const GAP_TEXT: Record<AbsenceGapPart["kind"], [string, string]> = {
  "not-on-report": ["is counted out now but not listed on it", "are counted out now but not listed on it"],
  weighted: ["is weighted by his status on it", "are weighted by their status on it"],
  "only-on-report": ["is listed on it but not counted out now", "are listed on it but not counted out now"],
};
const NAMES_SHOWN = 3;

/** "A, B and C", each a player link; past four, "A, B, C and 3 others". */
function PlayerNames({ players }: { players: AbsenceGapPart["players"] }) {
  const shown = players.length > NAMES_SHOWN + 1 ? players.slice(0, NAMES_SHOWN) : players;
  const others = players.length - shown.length;
  return (
    <>
      {shown.map((player, index) => (
        <span key={player.athleteId}>
          {index === 0 ? "" : index === shown.length - 1 && others === 0 ? " and " : ", "}
          <PlayerLink athleteId={player.athleteId} name={player.name} />
        </span>
      ))}
      {others > 0 ? ` and ${others} others` : null}
    </>
  );
}

/** Why the season odds' total and the next game's differ, player by player. */
export function AbsenceGap({ parts, notListed, teamName }: { parts: readonly AbsenceGapPart[]; notListed: boolean; teamName: string }) {
  if (notListed) {
    return (
      <>{`This total differs from the next game's because the NBA report filed for that game does not list the ${teamName}, which means nobody listed.`}</>
    );
  }
  return (
    <>
      This total differs from the next game&apos;s because that game counts the NBA report filed for it
      {parts.map((part, index) => (
        <span key={part.kind}>
          {index > 0 ? "; " : ": "}
          <PlayerNames players={part.players} /> {GAP_TEXT[part.kind][part.players.length === 1 ? 0 : 1]}
        </span>
      ))}
      .
    </>
  );
}
