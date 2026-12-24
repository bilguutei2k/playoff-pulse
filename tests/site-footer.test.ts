import { describe, expect, it } from "vitest";
import { NAV_ITEMS } from "@/components/layout/NavLinks";
import { ARCHIVE_LINKS, FORECAST_LINKS, METHOD_HREF } from "@/components/layout/SiteFooter";

/**
 * The footer keeps its own literal copy of the page list (NavLinks.tsx is a client file, so a
 * server component cannot read an array from it). This holds the two together.
 */
describe("the footer's links", () => {
  it("lists the masthead's pages first, in the masthead's order and words", () => {
    expect(FORECAST_LINKS.slice(0, NAV_ITEMS.length)).toEqual(NAV_ITEMS.map(({ href, label }) => ({ href, label })));
  });

  it("leads ratings first", () => {
    expect(NAV_ITEMS.map(({ label }) => label)).toEqual([
      "Rankings",
      "Games",
      "Odds",
      "Standings",
      "Players",
      "Injuries",
      "Record",
      "How it works",
    ]);
  });

  it("keeps the 2026 archive, the Top 20, the about page and the full method in reach", () => {
    expect(ARCHIVE_LINKS.map(({ href }) => href)).toEqual(["/retrospective", "/snapshot", "/evidence", "/methodology", "/lab"]);
    expect(FORECAST_LINKS.map(({ href }) => href)).toEqual(expect.arrayContaining(["/top-20", "/about", METHOD_HREF]));
    expect(METHOD_HREF).toBe("/how-it-works/method");
  });
});
