import { SiteLink } from "@/components/layout/SiteLink";
import { Mark548 } from "@/components/brand/Mark548";
import { FreshnessChip } from "@/components/layout/FreshnessChip";
import { MobileMenu, NavLinks } from "@/components/layout/NavLinks";
import { SiteSearch } from "@/components/layout/SiteSearch";
import { getDelivery, getLiveState } from "@/lib/live-data/published";

/**
 * The black masthead on every page: the mark (home), the nav, how old the published state is
 * (or that the page shows the bundled copy), and the search trigger. Below 1024 px the
 * nav folds into a Menu button. The freshness chip stays visible at every width: on one
 * line beside the nav, where Search drops its word and the gaps tighten to leave it room,
 * and on two on the narrowest phones, rather than crowding the buttons.
 */
export async function Header() {
  const [liveState, { delivery }] = await Promise.all([getLiveState(), getDelivery()]);
  return (
    <header data-masthead className="sticky top-0 z-40 bg-masthead text-white">
      <div className="pp-container flex h-14 items-center gap-3 sm:gap-6 lg:h-[68px] min-[70rem]:gap-8 min-[85rem]:gap-14">
        <SiteLink href="/" className="flex min-h-11 shrink-0 items-center" aria-label="548, home">
          <span className="lg:hidden">
            <Mark548 height={26} tone="light" />
          </span>
          <span className="hidden lg:block">
            <Mark548 height={34} tone="light" />
          </span>
        </SiteLink>
        {/* Never narrower than its links: a longer freshness line (the stored copy's) wraps instead of running into them. */}
        <div className="hidden flex-1 lg:block">
          <NavLinks />
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-4 lg:gap-3 min-[70rem]:gap-5">
          <div className="min-w-0">
            <FreshnessChip iso={liveState.generatedAt} delivery={delivery} />
          </div>
          <SiteSearch />
          <div className="lg:hidden">
            <MobileMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
