import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";

export const metadata = { title: "Page not found", robots: { index: false } };

const DESTINATIONS = [
  { href: "/rankings", label: "Rankings", note: "All 30 teams by their 548 rating" },
  { href: "/games", label: "Today's games", note: "Every game with 548's win probability" },
  { href: "/odds", label: "Odds", note: "Playoff and title odds for all 30 teams" },
  { href: "/teams", label: "Standings", note: "Each conference by record, and every team's page" },
  { href: "/players", label: "Players", note: "Season stats for every player" },
  { href: "/injuries", label: "Injuries", note: "Every team's list for its next game" },
];

export default function NotFound() {
  return (
    <main className="pp-container pb-8 pt-12 sm:pt-20">
      <PageStamp generatedAt={null} />
      <div className="max-w-2xl">
        <p className="text-15 text-ink-2">404</p>
        <h1 className="headline mt-2 text-32 sm:text-46">Nothing here</h1>
        <p className="mt-3 text-[15px] text-ink-2">
          That page does not exist. The date may be outside the season, or the game, team or player may be written
          differently. These are good places to start:
        </p>
      </div>
      <ul className="mt-8 grid max-w-3xl border-t-2 border-ink sm:grid-cols-2 sm:gap-x-8">
        {DESTINATIONS.map(({ href, label, note }) => (
          <li key={href} className="border-b border-line">
            <SiteLink href={href} className="group flex min-h-11 flex-col justify-center py-3">
              <span className="text-17 font-semibold group-hover:underline group-hover:underline-offset-4">
                {label} <span aria-hidden>→</span>
              </span>
              <span className="text-[13px] text-ink-2">{note}</span>
            </SiteLink>
          </li>
        ))}
      </ul>
    </main>
  );
}
