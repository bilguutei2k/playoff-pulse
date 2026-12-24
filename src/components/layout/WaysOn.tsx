import { SiteLink } from "@/components/layout/SiteLink";

const WAYS = [
  { href: "/rankings", label: "Rankings", note: "All 30 teams by their 548 rating" },
  { href: "/games", label: "Games", note: "Today's games with 548's chances, and every other day" },
  { href: "/odds", label: "Odds", note: "Playoff and title odds for every team" },
  { href: "/teams", label: "Standings", note: "Both conferences, and every team's page" },
  { href: "/players", label: "Players", note: "Season stats for every player" },
  { href: "/injuries", label: "Injuries", note: "Who is out, and what it costs his team" },
];

/** Where to go from a page that is not there (the 404) or could not be shown (the error page). */
export function WaysOn() {
  return (
    <nav aria-label="Other pages" className="misc-ways">
      {WAYS.map(({ href, label, note }) => (
        <SiteLink key={href} href={href} className="v-go misc-way">
          <b>{label}</b>
          <span className="v-gray">{note}</span>
        </SiteLink>
      ))}
    </nav>
  );
}
