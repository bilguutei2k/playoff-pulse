import { TeamLogo } from "@/components/live/TeamLogo";
import { teamDisplay } from "@/lib/view/teams";
import { SEASON_TEAMS } from "@/lib/season/teams";

/**
 * TeamPicker: a team's logo and name with a chevron; a press opens the browser's own list of
 * the 30 teams. Made for a Matchup's arm (its `team`), in a client component that holds the
 * choice.
 *
 *   <Matchup away={{ …, team: <TeamPicker label="Visitors" value={awayId} onPick={setAway} /> }} … />
 */
const TEAMS = SEASON_TEAMS.map(({ id }) => teamDisplay(id)).sort((a, b) => a.shortName.localeCompare(b.shortName));

export function TeamPicker({ label, value, onPick }: { label: string; value: string; onPick: (teamId: string) => void }) {
  return (
    <label className="v-arm-team v-pick">
      <span className="v-arm-logo">
        <TeamLogo teamId={value} size={56} />
      </span>
      <b aria-hidden>{teamDisplay(value).shortName}</b>
      <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
        <path d="M2 2L11 11L20 2" fill="none" stroke="currentColor" strokeWidth="4" />
      </svg>
      <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)}>
        {TEAMS.map((team) => (
          <option key={team.id} value={team.id}>
            {team.shortName}
          </option>
        ))}
      </select>
    </label>
  );
}
