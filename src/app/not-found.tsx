import { WaysOn } from "@/components/layout/WaysOn";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { PageTitle } from "@/components/ui/PageTitle";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="pp-container">
      <PageStamp generatedAt={null} />
      <PageTitle
        title="Nothing here"
        note="That page does not exist. The date may be outside the season, or the game, team or player may be written differently."
      />
      <WaysOn />
    </main>
  );
}
