import { SiteLink } from "@/components/layout/SiteLink";

const VIEWS = [
  { key: "standings", href: "/teams", label: "Standings" },
  { key: "ratings", href: "/ratings", label: "Ratings" },
] as const;

/**
 * The Teams section's two pages, in one strip under the ticker, at the same place on both,
 * so switching moves nothing. Both sit under "Teams" in the masthead.
 */
export function TeamsTabs({ current }: { current: (typeof VIEWS)[number]["key"] }) {
  return (
    <nav aria-label="Teams" className="border-b border-line">
      <ul className="pp-container flex h-12 gap-[26px] text-[15px]">
        {VIEWS.map(({ key, href, label }) => {
          const active = key === current;
          return (
            <li key={key} className="flex">
              <SiteLink
                href={href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px inline-flex items-center border-b-2 ${
                  active ? "border-ink font-bold text-ink" : "border-transparent text-ink-2 hover:text-ink"
                }`}
              >
                {label}
              </SiteLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
