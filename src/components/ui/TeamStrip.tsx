import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { StripScroller } from "@/components/ui/StripScroller";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { teamDisplay, teamHref } from "@/lib/view/teams";

/**
 * TeamStrip: the 30 logos under the masthead, by code, the current team marked. On the team
 * page each leads to its team; elsewhere give the address each leads to:
 *
 *   <TeamStrip current={team.id} />
 *   <TeamStrip label="Players by team" current={teamId} hrefFor={(id) => `/players?team=${id}`} />
 *
 * In a client component, `onSelect` chooses in place, as Tabs does: it gets the team ID and
 * the link does not navigate. It scrolls sideways below 1024px, the current team in the middle.
 */
const TEAMS = SEASON_TEAMS.map(({ id }) => teamDisplay(id)).sort((a, b) => a.code.localeCompare(b.code));

export function TeamStrip({
  current = null,
  label = "Teams",
  hrefFor = teamHref,
  onSelect,
}: {
  current?: string | null;
  label?: string;
  hrefFor?: (teamId: string) => string;
  onSelect?: (teamId: string) => void;
}) {
  return (
    <nav aria-label={label} className="strip">
      <div className="strip-in">
        <StripScroller className="strip-teams">
          {TEAMS.map((team) => (
            <li key={team.id}>
              <SiteLink
                href={hrefFor(team.id)}
                className="strip-team"
                title={team.name}
                aria-label={team.name}
                aria-current={team.id === current ? "page" : undefined}
                onClick={
                  onSelect
                    ? (event) => {
                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        onSelect(team.id);
                      }
                    : undefined
                }
              >
                <TeamLogo teamId={team.id} size={30} />
                {team.code}
              </SiteLink>
            </li>
          ))}
        </StripScroller>
      </div>
    </nav>
  );
}
