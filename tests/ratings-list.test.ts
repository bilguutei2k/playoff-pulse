// What the ratings list prints on a phone, and where it puts a team's ring and dot.
import { describe, expect, it } from "vitest";
import type { RatingsSortKey } from "@/app/rankings/query";
import { dotPlace, dotScale, listFigure } from "@/lib/view/ratings-list";

describe("the scale under a team's marks", () => {
  it("holds every mark, and is never narrower than the usual one", () => {
    expect(dotScale([{ elo: 1662, eloNow: 1483, band: 41 }, { elo: 1300, eloNow: 1165, band: 43 }])).toEqual({ low: 1140, high: 1690 });
    expect(dotScale([])).toEqual({ low: 1140, high: 1690 });
    expect(dotScale([{ elo: 1703, eloNow: 1099, band: null }])).toEqual({ low: 1090, high: 1710 });
    expect(dotScale([{ elo: 1748, eloNow: null, band: null }], { low: 1250, high: 1700 })).toEqual({ low: 1250, high: 1750 });
  });

  it("lets a likely range run at most 15 points past its ends", () => {
    expect(dotScale([{ elo: 1664, eloNow: 1631, band: 59 }, { elo: 1150, eloNow: 1150, band: 59 }])).toEqual({ low: 1100, high: 1710 });
  });

  it("places a rating in percent", () => {
    const scale = { low: 1100, high: 1700 };
    expect([1100, 1500, 1700].map((elo) => dotPlace(elo, scale))).toEqual([0, 66.67, 100]);
  });
});

describe("the figure beside a team", () => {
  const row = { elo: 1662, points: 7.36, eloNow: 1483, cost: -179, change7: 12, classic: { elo: 1711, rank: 1 }, champion: 0.208, wins: 25, losses: 6 };
  const figure = (key: RatingsSortKey) => {
    const { main, detail } = listFigure(row, key, false);
    return `${main} / ${detail}`;
  };

  it("is the number the list is in order of, over the one it goes with", () => {
    expect(figure("rating")).toBe("1662 / +7.4");
    expect(figure("team")).toBe("1662 / +7.4");
    expect(figure("now")).toBe("1483 / −179");
    expect(figure("lost")).toBe("−179 / 1483");
    expect(figure("record")).toBe("25–6 / 1662");
    expect(figure("change7")).toBe("+12 / 1662");
    expect(figure("classic")).toBe("1711 / #1");
    expect(figure("champion")).toBe("21% / 1662");
  });

  it("prints a dash for a number that is missing today", () => {
    const missing = { ...row, eloNow: null, cost: null, change7: null, classic: null };
    for (const key of ["now", "lost", "change7", "classic"] as const) expect(listFigure(missing, key, false).main, key).toBe("–");
    expect(listFigure(missing, "now", false).detail).toBeNull();
  });
});
