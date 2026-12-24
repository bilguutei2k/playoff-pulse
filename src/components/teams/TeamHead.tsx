import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { TEAM_NAME_EM } from "@/lib/view/team-name-widths";
import { formatRecord, ordinal, type TeamDisplay } from "@/lib/view/teams";

/**
 * The page's title: logo and full name, and at the right the record and the rating, each with
 * its place. The name takes the largest size that keeps it on one line, by its own printed
 * width; on a phone it breaks before the nickname, never inside it.
 */
export function TeamHead({
  team,
  wins,
  losses,
  place,
  rating,
  rank,
}: {
  team: TeamDisplay;
  wins: number;
  losses: number;
  place: number;
  /** As printed: "1549". */
  rating: string;
  rank: number;
}) {
  const [full, short] = TEAM_NAME_EM[team.id];
  const first = team.name.slice(0, -team.shortName.length).trim();
  return (
    <div className="te-title">
      <div className="te-title-in">
        <div className="te-name-row" style={{ "--em": full, "--em-short": short } as React.CSSProperties}>
          <span className="te-logo">
            <TeamLogo teamId={team.id} size={56} />
          </span>
          <h1>
            {`${first} `}
            <span>{team.shortName}</span>
          </h1>
        </div>
        <p className="te-place">
          <span>
            <b>{formatRecord(wins, losses)}</b>{" "}
            <SiteLink href="/teams">{wins + losses > 0 ? `${ordinal(place)} in the ${team.conference}` : `in the ${team.conference}`}</SiteLink>
          </span>
          <span>
            <b>{rating}</b> <SiteLink href="/rankings">{`rating, ${ordinal(rank)} of 30`}</SiteLink>
          </span>
        </p>
      </div>
    </div>
  );
}
