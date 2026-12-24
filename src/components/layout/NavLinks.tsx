"use client";

import { SiteLink } from "@/components/layout/SiteLink";
import { usePathname } from "next/navigation";

/**
 * The masthead's pages, ratings first, as on the front page; the mark leads to that one. The
 * footer and the menu list the same pages in the same order. The watchdog's page probe covers
 * each (tests/live-watchdog.test.ts). `matches` are the addresses whose page this is.
 */
export const NAV_ITEMS = [
  { href: "/rankings", label: "Rankings", matches: ["/rankings", "/top-20"] },
  { href: "/games", label: "Games", matches: ["/games", "/game"] },
  { href: "/odds", label: "Odds", matches: ["/odds"] },
  { href: "/teams", label: "Standings", matches: ["/teams"] },
  { href: "/players", label: "Players", matches: ["/players"] },
  { href: "/injuries", label: "Injuries", matches: ["/injuries"] },
  { href: "/record", label: "Record", matches: ["/record"] },
  { href: "/how-it-works", label: "How it works", matches: ["/how-it-works"] },
];

function isActive(pathname: string, matches: string[]): boolean {
  return matches.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * The pages as links, the current one marked. `mast` is the row in the masthead (from 1024px):
 * a 4px bar under the current page, a gray one under the pointer. `menu` is the list in the
 * phone's sheet (SiteSearch.tsx), where `onSelect` closes the sheet.
 */
export function NavLinks({ place, onSelect }: { place: "mast" | "menu"; onSelect?: React.MouseEventHandler<HTMLAnchorElement> }) {
  const pathname = usePathname() ?? "/";
  return (
    <nav aria-label="Main" className={place === "mast" ? "mast-nav" : "ss-menu"}>
      <ul>
        {NAV_ITEMS.map(({ href, label, matches }) => (
          <li key={href}>
            <SiteLink href={href} aria-current={isActive(pathname, matches) ? "page" : undefined} onClick={onSelect}>
              {label}
            </SiteLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
