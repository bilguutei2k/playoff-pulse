import { Empty } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { TeamStrip } from "@/components/ui/TeamStrip";
import { TextLink } from "@/components/ui/TextLink";
import { teamPlayersHref } from "@/app/players/query";

// A 404 takes its title from here, not from the page's generateMetadata.
export const metadata = { title: "Player not found", robots: { index: false } };

/** A player ID that no published file knows. */
export default function PlayerNotFound() {
  return (
    <>
      <TeamStrip label="Players by team" hrefFor={teamPlayersHref} />
      <main className="pp-container">
        <PageTitle title="No player with that ID" />
        <div className="ply-empty">
          <Empty
            title="548 knows a player once a stored box score or an NBA injury report lists him this season."
            action={
              <span className="ply-links">
                <TextLink href="/players">All players</TextLink>
                <TextLink href="/injuries">Injuries</TextLink>
                <TextLink href="/teams">Standings</TextLink>
              </span>
            }
          >
            The link may be mistyped, or he has not appeared yet.
          </Empty>
        </div>
      </main>
    </>
  );
}
