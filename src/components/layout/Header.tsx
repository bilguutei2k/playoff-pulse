import { SiteLink } from "@/components/layout/SiteLink";
import { Mark548 } from "@/components/brand/Mark548";
import { FreshnessChip } from "@/components/layout/FreshnessChip";
import { NavLinks } from "@/components/layout/NavLinks";
import { SiteSearch } from "@/components/layout/SiteSearch";
import { getDelivery, getLiveState } from "@/lib/live-data/published";

/** When this response was made, for the age the chip shows before its own clock runs. */
const renderTime = () => new Date().toISOString();

/**
 * The masthead: the mark (home), the pages, how old the published state is (or that the page
 * shows the bundled copy), and Search. White, a hairline under it, and it scrolls away with the
 * page. Below 1024px the pages and Search share one "Menu" sheet (SiteSearch.tsx), and below
 * 640px the age shows in the masthead only when it is a warning; the sheet always has it.
 * Styles: chrome.css (.mast-*).
 */
export async function Header() {
  const [liveState, { delivery }] = await Promise.all([getLiveState(), getDelivery()]);
  const renderedAt = renderTime();
  return (
    <header className="mast">
      <div className="pp-container mast-in">
        <SiteLink href="/" className="mast-mark" aria-label="548, home">
          <Mark548 height={36} />
        </SiteLink>
        <NavLinks place="mast" />
        <div className="mast-end">
          <FreshnessChip iso={liveState.generatedAt} delivery={delivery} renderedAt={renderedAt} />
          <SiteSearch stamp={liveState.generatedAt} delivery={delivery} />
        </div>
      </div>
    </header>
  );
}
